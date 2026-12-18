import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { renderPos } from '../sim/world.js';

// Chinese ink-wash palette: rice paper, ink from black to pale wash, vermilion seal red.
export const COL = {
  ink: 0x15130f, white: 0xf6f0e2, top: 0xf1e9d6, side: 0x8f8a80, under: 0x2a2724,
  fog: 0xe9e1cc, red: 0xb3261e, gold: 0xc9a45c, teal: 0x5d6b66, spire: 0x4a4744, wash: 0xb9b2a4,
  paper: 0xe9e1cc, shade: 0x8f8a80, dark: 0x2a2724,
};
const BOIL_FPS = 12, VARIANTS = 3;
export const BEAT = 2; // bounces per second — everything alive moves on this beat

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.redraw = () => { c.getContext('2d').clearRect(0, 0, w, h); draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  return t;
}
const hex = c => `#${c.toString(16).padStart(6, '0')}`;

const scribbleTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = hex(COL.top); g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(21,19,15,.7)'; g.lineWidth = 6;
  let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let k = 0; k < 22; k++) {
    g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
    for (let i = 0; i < 8; i++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
});

const GLSL_NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** Platform shader: brushy painted stone lit in three toon bands, ink dripping off every top edge, fog. */
function inkBlockMaterial(scribbleMap) {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(COL.top) }, side: { value: new THREE.Color(COL.side) },
      under: { value: new THREE.Color(COL.under) }, ink: { value: new THREE.Color(COL.ink) },
      fogColor: { value: new THREE.Color(COL.fog) }, fogNear: { value: 60 }, fogFar: { value: 250 },
      sunDir: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
      map: { value: scribbleMap }, useMap: { value: scribbleMap ? 1 : 0 },
    },
    vertexShader: `attribute float aTop; varying vec3 vW; varying vec3 vN; varying float vTop;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vTop = aTop;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 top, side, under, ink, fogColor, sunDir; uniform float fogNear, fogFar, useMap; uniform sampler2D map;
      varying vec3 vW; varying vec3 vN; varying float vTop;
      ${GLSL_NOISE}
      void main(){
        vec3 n = normalize(vN), c;
        float lam = max(dot(n, sunDir), 0.0);
        float band = lam > 0.55 ? 1.0 : lam > 0.2 ? 0.93 : 0.86;
        if (n.y > 0.5) {
          vec2 uv = vW.xz;
          c = useMap > 0.5 ? texture2D(map, uv * 0.12).rgb : top;
          float fib = noise(uv * vec2(9.0, 1.3)) * 0.5 + noise(uv * 3.1) * 0.5;      // rice-paper fibres
          float wash = smoothstep(0.55, 0.95, noise(uv * 0.18 + 3.7));               // faint ink-wash blooms
          c = mix(c * (0.94 + 0.08 * fib), side, wash * 0.25);
        } else if (n.y < -0.5) {
          c = under;
        } else {
          float along = vW.x + vW.z, depth = vTop - vW.y;
          // ink loaded at the top of the stroke, bleeding into pale wash further down
          float bleed = smoothstep(0.0, 2.2 + 1.6 * noise(vec2(along * 0.4, 1.0)), depth);
          c = mix(ink, side, bleed);
          c = mix(c, top * 0.92, smoothstep(2.0, 7.0, depth) * 0.55);
          // dry-brush streaks: paper shows through where the brush ran out
          float dry = noise(vec2(along * 0.35, vW.y * 7.0));
          c = mix(c, top, smoothstep(0.68, 0.82, dry) * 0.75 * bleed);
          float dl = 0.1 + 0.8 * pow(noise(vec2(along * 2.2, 3.1)), 3.0) + 1.1 * pow(hash(vec2(floor(along * 2.5), 7.0)), 10.0);
          float drip = 1.0 - smoothstep(dl - 0.05, dl, depth);
          c = mix(c, ink, drip);
        }
        c *= band;
        float d = length(cameraPosition - vW);
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, d));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Sketchy box edges: each edge overshoots the corners a little and every variant is jittered differently. */
function sketchEdges(min, max, seed) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  let s = seed * 7919 + 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const variants = [];
  for (let v = 0; v < VARIANTS; v++) {
    const pos = [];
    for (const [a, b] of E) {
      const A = c[a], B = c[b];
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d) || 1;
      const over = Math.min(0.2, L * 0.04), j = 0.05;
      for (const [P, sgn] of [[A, -1], [B, 1]]) {
        pos.push(P[0] + d[0] / L * over * sgn + r() * j, P[1] + d[1] / L * over * sgn + r() * j, P[2] + d[2] / L * over * sgn + r() * j);
      }
    }
    const g = new LineSegmentsGeometry(); g.setPositions(pos);
    variants.push(g);
  }
  return variants;
}

/** A shape with a black ink outline (inverted hull). */
function outlined(geo, mat, inkM, t = 0.06) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  const hull = new THREE.Mesh(geo, inkM.hull);
  hull.scale.setScalar(1 + t);
  g.add(hull);
  return g;
}

/** Classic pie-cut eyes: white ovals with black pupils missing a wedge. */
function pieEyes(M, r, y, z, gap = 0.36, angry = false) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const eye = outlined(new THREE.SphereGeometry(r, 16, 12), M.white, M, 0.12);
    eye.scale.set(0.8, 1.25, 0.45);
    eye.position.set(sx * r * gap * 2.2, y, z);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(r * 0.55, 20, 0.5, Math.PI * 2 - 0.9), M.ink);
    pupil.position.set(0, -r * 0.15, r * 1.02);
    pupil.rotation.z = sx * 0.2;
    eye.add(pupil);
    if (angry) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, r * 0.28, r * 0.3), M.ink);
      brow.position.set(0, r * 1.05, r * 0.6); brow.rotation.z = sx * 0.45;
      eye.add(brow);
    }
    g.add(eye);
  }
  return g;
}

/** A white cartoon glove: puffy palm, three back lines, a cuff. */
export function makeGlove(M, size = 1) {
  const g = new THREE.Group();
  const palm = outlined(new THREE.SphereGeometry(0.12 * size, 16, 12), M.white, M, 0.1);
  palm.scale.set(1, 0.85, 1.1); g.add(palm);
  for (let i = -1; i <= 1; i++) {
    const f = outlined(new THREE.CapsuleGeometry(0.035 * size, 0.07 * size, 4, 8), M.white, M, 0.18);
    f.rotation.x = Math.PI / 2; f.position.set(i * 0.065 * size, 0.01, 0.13 * size); g.add(f);
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.008 * size, 0.004 * size, 0.08 * size), M.ink);
    line.position.set(i * 0.04 * size, 0.1 * size, 0.0); g.add(line);
  }
  const thumb = outlined(new THREE.CapsuleGeometry(0.035 * size, 0.06 * size, 4, 8), M.white, M, 0.18);
  thumb.rotation.set(Math.PI / 2, 0, 0.9); thumb.position.set(-0.12 * size, -0.02, 0.05 * size); g.add(thumb);
  const cuff = outlined(new THREE.TorusGeometry(0.1 * size, 0.04 * size, 8, 20), M.white, M, 0.12);
  cuff.position.z = -0.11 * size; g.add(cuff);
  return g;
}

function makeEnemy(type, M) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; g.add(body);
  if (type === 'blot' || type === 'floater') {
    const r = type === 'blot' ? 0.62 : 0.58;
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), M.ink);
    if (type === 'floater') b.scale.set(1, 1.2, 1);
    body.add(b);
    body.add(pieEyes(M, 0.2, 0.18, r * 0.62));
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 18, Math.PI), M.white);
    grin.rotation.z = Math.PI; grin.position.set(0, -0.12, r * 0.9); body.add(grin);
    if (type === 'blot') {
      for (const sx of [-1, 1]) {
        const hand = makeGlove(M, 1.1); hand.name = sx < 0 ? 'handL' : 'handR';
        hand.position.set(sx * 0.8, 0.05, 0.1); hand.rotation.set(-Math.PI / 2, 0, sx * 0.4);
        body.add(hand);
      }
      for (const sx of [-1, 1]) {
        const shoe = outlined(new THREE.SphereGeometry(0.17, 12, 8), M.white, M, 0.12);
        shoe.scale.set(1, 0.6, 1.5); shoe.position.set(sx * 0.25, -0.75, 0.08); g.add(shoe);
      }
    } else {
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2), M.ink); str.position.y = -1.25; g.add(str);
      const knot = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 8), M.ink); knot.position.y = -0.72; knot.rotation.x = Math.PI; g.add(knot);
    }
  } else if (type === 'scribbler') {
    // a cartoon cannon on wheels, with a face
    const barrel = new THREE.Group(); barrel.name = 'aim'; barrel.position.y = 0.2;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 1.5, 18), M.ink);
    tube.rotation.x = Math.PI / 2 - 0.25; barrel.add(tube);
    const rim = outlined(new THREE.TorusGeometry(0.36, 0.07, 8, 20), M.red, M, 0.12);
    rim.position.set(0, 0.18, 0.74); rim.rotation.x = -0.25; barrel.add(rim);
    barrel.add(pieEyes(M, 0.17, 0.28, 0.1, 0.42, true));
    body.add(barrel);
    for (const sx of [-1, 1]) {
      const wheel = outlined(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 18), M.white, M, 0.08);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 0.55, -0.45, -0.1); g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10), M.red);
      hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); g.add(hub);
    }
  } else if (type === 'shield') {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 6, 14), M.ink); body.add(b);
    body.add(pieEyes(M, 0.15, 0.45, 0.28, 0.4, true));
    const sh = new THREE.Group(); sh.position.set(0.05, 0.0, 0.62);
    sh.add(outlined(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 28).rotateX(Math.PI / 2), M.red, M, 0.07));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.07, 6, 28), M.ink); ring.position.z = 0.07; sh.add(ring);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.18 : 0.42; i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    const st = new THREE.Mesh(new THREE.ShapeGeometry(star), M.white); st.position.z = 0.075; sh.add(st);
    body.add(sh);
    const hand = makeGlove(M, 1); hand.position.set(-0.55, 0.0, 0.55); hand.rotation.set(-0.3, 0.6, 0); body.add(hand);
  }
  return g;
}

/** A puffy cartoon cloud on a canvas, used as a billboard. */
/** A long soft wisp of mist with an ink-grey underside, like a wash stroke. */
const cloudTex = seed => canvasTex(512, 128, (g, w, h) => {
  let s = seed * 97 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 14; k++) {
    const x = 60 + r() * 390, y = 50 + r() * 40, rx = 60 + r() * 110, ry = 10 + r() * 16;
    const gr = g.createRadialGradient(x, y, 0, x, y, rx);
    gr.addColorStop(0, 'rgba(250,246,236,.85)'); gr.addColorStop(0.6, 'rgba(235,228,212,.45)'); gr.addColorStop(1, 'rgba(235,228,212,0)');
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, 40, 0, 110); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(60,56,50,.35)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
});

/** A 360° band of ink-wash mountains: dark ridgelines fading down into mist. Seamless around the circle. */
function mountainTex(seed, tone, roughness) {
  return canvasTex(2048, 512, (g, w, h) => {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const waves = Array.from({ length: 7 }, (_, k) => ({ f: [2, 3, 5, 8, 13, 21, 34][k], a: (0.5 / (k + 1)) * (k < 2 ? 1 : roughness), p: r() * 6.28 }));
    const ridge = x => { let y = 0; for (const W of waves) y += Math.sin(x / w * Math.PI * 2 * W.f + W.p) * W.a; return y; };
    // steep karst peaks on a low rolling ridge
    const peaks = Array.from({ length: 26 }, () => ({ x: r() * w, wdt: 10 + r() * 34, ht: 0.18 + r() * 0.5 }));
    const top = x => {
      let y = 0.72 - ridge(x) * 0.18;
      let lift = 0;
      for (const P of peaks) { const d = Math.min(Math.abs(x - P.x), w - Math.abs(x - P.x)); lift = Math.max(lift, P.ht * Math.exp(-Math.pow(d / P.wdt, 1.6))); }
      y -= lift;
      return Math.max(0.05, y) * h;
    };
    // one wash for the whole range: darkest on the high peaks, fading down into the mist
    const gr = g.createLinearGradient(0, h * 0.1, 0, h);
    gr.addColorStop(0, `rgba(${tone},${tone - 2},${tone - 6},0.95)`);
    gr.addColorStop(0.45, `rgba(${tone + 45},${tone + 43},${tone + 37},0.6)`);
    gr.addColorStop(0.85, 'rgba(233,225,204,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 1) g.lineTo(x, top(x));
    g.lineTo(w, h); g.closePath(); g.fill();
    // brushy texture strokes down the slopes
    g.strokeStyle = `rgba(${Math.max(0, tone - 30)},${Math.max(0, tone - 32)},${Math.max(0, tone - 36)},0.35)`;
    for (let k = 0; k < 260; k++) {
      const x = r() * w, y0 = top(x); g.lineWidth = 1 + r() * 2.5;
      g.beginPath(); g.moveTo(x, y0 + 2); g.lineTo(x + (r() - 0.5) * 30, y0 + 20 + r() * 80); g.stroke();
    }
  });
}

const bannerTex = (glyph, text) => canvasTex(512, 160, (g, w, h) => {
  g.fillStyle = hex(COL.red); g.fillRect(0, 0, w, h);
  g.strokeStyle = hex(COL.gold); g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = hex(COL.gold); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '110px "Ma Shan Zheng", "STKaiti", "KaiTi", serif'; g.fillText(glyph, 120, h / 2 + 6);
  g.font = '64px "Kaushan Script", serif'; g.fillText(text, 340, h / 2 + 4);
});

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.fog);
  scene.fog = new THREE.Fog(COL.fog, 60, 250);
  const camera = new THREE.PerspectiveCamera(88, 1, 0.05, 900);
  camera.rotation.order = 'YXZ';

  const inkM = new THREE.MeshBasicMaterial({ color: COL.ink });
  const M = {
    ink: inkM, white: new THREE.MeshBasicMaterial({ color: COL.white }),
    hull: new THREE.MeshBasicMaterial({ color: COL.ink, side: THREE.BackSide }),
    block: inkBlockMaterial(null), scribble: inkBlockMaterial(scribbleTex()),
    line: new LineMaterial({ color: COL.ink, linewidth: 3.6 }),
    red: new THREE.MeshBasicMaterial({ color: COL.red }), gold: new THREE.MeshBasicMaterial({ color: COL.gold }),
    spire: new THREE.MeshBasicMaterial({ color: COL.spire }), glow: new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }),
    shadow: new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0.3, depthWrite: false }),
  };

  // sky: warm rice paper, a vermilion sun, ink-wash mountain ranges all round, drifting mist
  const skyTex = canvasTex(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    [[0, '#d9cfb6'], [0.3, '#e6dcc4'], [0.5, '#efe8d6'], [0.56, '#e9e1cc'], [1, '#d8d0bb']].forEach(([k, c]) => gr.addColorStop(k, c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const skyRoot = new THREE.Group(); scene.add(skyRoot);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; skyRoot.add(sky);
  const sunTex = canvasTex(256, 256, (g, w) => {
    g.fillStyle = hex(COL.red); g.globalAlpha = 0.92; g.beginPath(); g.arc(w / 2, w / 2, w * 0.44, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.25; g.beginPath(); g.arc(w / 2 + 6, w / 2 - 4, w * 0.47, 0, Math.PI * 2); g.fill();
  });
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, depthWrite: false, transparent: true }));
  sun.position.set(-160, 120, -650); sun.scale.set(120, 120, 1); sun.renderOrder = -9; skyRoot.add(sun);
  // three ranges, far to near: paler, then darker, like layered washes
  [[560, 150, 168, 0.55, 3], [470, 120, 120, 0.8, 7], [380, 95, 78, 1, 13]].forEach(([rad, ht, tone, rough, seedM], k) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, ht, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: mountainTex(seedM * 7919, tone, rough), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.position.y = ht / 2 - 70 + k * 6; m.rotation.y = k * 1.3; m.renderOrder = -8 + k; skyRoot.add(m);
  });
  const clouds = [];
  const cloudMats = [0, 1, 2].map(i => new THREE.SpriteMaterial({ map: cloudTex(i + 1), fog: false, transparent: true, depthWrite: false }));
  for (let i = 0; i < 30; i++) {
    const s = new THREE.Sprite(cloudMats[i % 3]);
    const side = i % 2 ? 1 : -1;
    s.position.set(side * (60 + (i * 37) % 170), -12 + (i * 23) % 55, 40 - i * 20);
    const k = 60 + (i * 13) % 60; s.scale.set(k, k / 4, 1);
    s.userData = { base: s.position.clone(), ph: i * 1.7 };
    scene.add(s); clouds.push(s);
  }
  // karst pillars rising out of the mist, ink dark at the top and fading down, with pines on top
  const pillarMat = new THREE.ShaderMaterial({
    uniforms: { ink: { value: new THREE.Color(COL.spire) }, paper: { value: new THREE.Color(COL.fog) }, fogNear: { value: 120 }, fogFar: { value: 600 } },
    vertexShader: `varying vec3 vW; varying float vH; attribute float aH;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vH = aH; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 ink, paper; uniform float fogNear, fogFar; varying vec3 vW; varying float vH;
      ${GLSL_NOISE}
      void main(){
        float streak = noise(vec2(atan(vW.x, vW.z) * 40.0 + vW.x * 0.3, vW.y * 0.08));
        vec3 c = mix(ink, paper, clamp(smoothstep(0.05, 0.95, 1.0 - vH) * 0.85 + (streak - 0.5) * 0.25, 0.0, 1.0));
        c = mix(c, paper, smoothstep(fogNear, fogFar, length(cameraPosition - vW)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const pineMat = new THREE.MeshBasicMaterial({ color: COL.ink });
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 36; i++) {
    const side = i % 2 ? 1 : -1, ht = 50 + rnd() * 70, rad = 5 + rnd() * 7;
    const geo = new THREE.CylinderGeometry(rad * 0.8, rad * 1.15, ht, 10, 6);
    const pos = geo.attributes.position, hs = new Float32Array(pos.count);
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k); hs[k] = y / ht + 0.5;
      const wob = 1 + 0.18 * Math.sin(y * 0.3 + i) + 0.1 * Math.sin(Math.atan2(pos.getZ(k), pos.getX(k)) * 3 + i);
      pos.setX(k, pos.getX(k) * wob); pos.setZ(k, pos.getZ(k) * wob);
    }
    geo.setAttribute('aH', new THREE.BufferAttribute(hs, 1));
    const pil = new THREE.Mesh(geo, pillarMat);
    pil.position.set(side * (100 + rnd() * 160), -45 + ht / 2 - 10, 60 - i * 18 - rnd() * 10);
    pil.rotation.z = (rnd() - 0.5) * 0.1;
    scene.add(pil);
    for (let k = 0; k < 2 + rnd() * 3; k++) { // little pines: a trunk and flat brushy tiers
      const tree = new THREE.Group();
      tree.position.set(pil.position.x + (rnd() - 0.5) * rad, pil.position.y + ht / 2 - 0.5, pil.position.z + (rnd() - 0.5) * rad);
      const th = 3 + rnd() * 4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, th, 5), pineMat); trunk.position.y = th / 2; trunk.rotation.z = (rnd() - 0.5) * 0.5; tree.add(trunk);
      for (let t = 0; t < 3; t++) {
        const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.6 - t * 0.35, 0.5, 7), pineMat);
        tier.position.set((rnd() - 0.5) * 0.8, th * (0.55 + t * 0.2), (rnd() - 0.5) * 0.8); tier.scale.x = 1.4; tree.add(tier);
      }
      scene.add(tree);
    }
  }
  // the bottomless pit is a sea of mist with slow ink swirls in it
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, fogColor: { value: new THREE.Color(COL.fog) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time; uniform vec3 fogColor; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        vec2 p = vW.xz * 0.03;
        float n = noise(p + vec2(time * 0.02, 0.0)) + 0.5 * noise(p * 2.7 - vec2(0.0, time * 0.04));
        float swirl = sin(n * 9.0 + time * 0.4);
        vec3 c = mix(vec3(0.93, 0.91, 0.85), vec3(0.72, 0.7, 0.66), smoothstep(0.3, 1.1, n * 0.8));
        c = mix(c, vec3(0.25, 0.24, 0.22), smoothstep(0.9, 0.99, swirl) * 0.45);
        float d = length(cameraPosition.xz - vW.xz);
        c = mix(c, fogColor, smoothstep(100.0, 600.0, d));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -45; scene.add(sea);

  // the gate plaque uses web fonts: redraw it once they have loaded
  const fontsLoaded = Promise.all([
    document.fonts?.load('110px "Ma Shan Zheng"', '终止'), document.fonts?.load('64px "Kaushan Script"', 'THE END NOT YET'),
  ]).catch(() => {});
  fontsLoaded.then(() => { bannerOpen?.map.userData.redraw(); bannerShut?.map.userData.redraw(); });

  let level = null;
  const dyn = new THREE.Group(); scene.add(dyn);
  const blockViews = [], enemyViews = new Map(), anchorViews = new Map(), projPool = [];
  let gate = null, shadow = null, bannerOpen = null, bannerShut = null;

  function clear() {
    for (const o of [...dyn.children]) { dyn.remove(o); o.traverse(x => x.geometry && x.geometry.dispose()); }
    for (const v of blockViews) for (const g of v.variants) g.dispose();
    blockViews.length = 0; enemyViews.clear(); anchorViews.clear(); projPool.length = 0;
  }

  function build(world) {
    clear(); level = world.level;
    world.blocks.forEach((b, i) => {
      if (b.kind === 'kill') return;
      const sz = [0, 1, 2].map(k => b.max[k] - b.min[k]);
      const geo = new THREE.BoxGeometry(...sz);
      geo.setAttribute('aTop', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count).fill(b.max[1]), 1));
      const mesh = new THREE.Mesh(geo, b.kind === 'scribble' ? M.scribble : M.block);
      mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      const variants = sketchEdges(b.min, b.max, i + 1);
      const lines = new LineSegments2(variants[0], M.line);
      dyn.add(mesh, lines);
      blockViews.push({ b, mesh, lines, variants });
    });
    world.enemies.forEach(e => { const g = makeEnemy(e.type, M); dyn.add(g); enemyViews.set(e.id, g); });
    world.anchors.forEach(a => {
      // a life ring: white with four black bands
      const g = new THREE.Group(); g.position.set(a.pos.x, a.pos.y, a.pos.z);
      g.add(outlined(new THREE.TorusGeometry(0.95, 0.22, 12, 36), M.white, M, 0.06));
      for (let k = 0; k < 4; k++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.235, 12, 6, 0.32), M.red);
        band.rotation.z = k * Math.PI / 2; g.add(band);
      }
      dyn.add(g); anchorViews.set(a.id, g);
    });
    const G = level.gate, gw = G.max[0] - G.min[0], gh = G.max[1] - G.min[1];
    gate = new THREE.Group(); gate.position.set((G.min[0] + G.max[0]) / 2, G.min[1], (G.min[2] + G.max[2]) / 2);
    for (const sx of [-1, 1]) {
      const post = outlined(new THREE.CylinderGeometry(0.3, 0.34, gh + 1.6, 12), M.red, M, 0.1);
      post.position.set(sx * gw / 2, (gh + 1.6) / 2, 0); gate.add(post);
      const eave = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 1.4), M.ink);
      eave.position.set(sx * (gw / 2 + 0.9), gh + 2.0, 0); eave.rotation.z = sx * 0.28; gate.add(eave);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.6, 0.45, 1.5), M.ink); roof.position.y = gh + 1.75; gate.add(roof);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.3, 0.6), M.red); beam.position.y = gh + 0.05; gate.add(beam);
    bannerOpen = bannerOpen || new THREE.MeshBasicMaterial({ map: bannerTex('终', 'THE END'), side: THREE.DoubleSide });
    bannerShut = bannerShut || new THREE.MeshBasicMaterial({ map: bannerTex('止', 'NOT YET'), side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(gw * 0.6, gw * 0.19), bannerShut);
    banner.name = 'banner'; banner.position.y = gh + 0.95; banner.position.z = 0.8; gate.add(banner);
    dyn.add(gate);
    shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2), M.shadow);
    dyn.add(shadow);
  }

  function groundBelow(pos, blocks) {
    let best = null;
    for (const b of blocks) {
      if (b.broken || b.kind === 'kill') continue;
      if (pos.x < b.min[0] || pos.x > b.max[0] || pos.z < b.min[2] || pos.z > b.max[2]) continue;
      const top = b.max[1];
      if (top <= pos.y - 0.85 && (best === null || top > best)) best = top;
    }
    return best;
  }

  function projMesh(i) {
    while (projPool.length <= i) {
      // a cartoon bomb with a sparking fuse
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), M.ink));
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M.white); shine.position.set(-0.1, 0.12, 0.17); g.add(shine);
      const spark = outlined(new THREE.OctahedronGeometry(0.13), M.white, M, 0.2); spark.position.y = 0.38; spark.name = 'spark'; g.add(spark);
      dyn.add(g); projPool.push(g);
    }
    return projPool[i];
  }

  function sync(world, t) {
    const frame = Math.floor(t * BOIL_FPS) % VARIANTS;
    const beat = t * BEAT * Math.PI * 2;
    for (const v of blockViews) {
      const vis = !v.b.broken; v.mesh.visible = vis; v.lines.visible = vis;
      if (v.lines.geometry !== v.variants[frame]) v.lines.geometry = v.variants[frame];
    }
    const pp = renderPos(world);
    for (const e of world.enemies) {
      const g = enemyViews.get(e.id); if (!g) continue;
      if (!e.alive) { g.visible = false; continue; }
      g.visible = true;
      g.position.set(e.pos.x, e.pos.y, e.pos.z);
      g.rotation.y = e.type === 'shield' ? e.facing : Math.atan2(pp.x - e.pos.x, pp.z - e.pos.z);
      // rubber-hose bounce: squash on the downbeat, stretch on the up
      const b = Math.sin(beat + e.pos.z * 0.3), body = g.getObjectByName('body');
      body.scale.set(1 + b * 0.07, 1 - b * 0.09, 1 + b * 0.07);
      body.position.y = Math.max(0, -b) * 0.12;
      const hl = body.getObjectByName('handL'), hr = body.getObjectByName('handR');
      if (hl) { hl.position.y = 0.05 + Math.sin(beat * 2) * 0.12; hr.position.y = 0.05 - Math.sin(beat * 2) * 0.12; }
    }
    const tgt = world.player.anchor;
    for (const a of world.anchors) {
      const g = anchorViews.get(a.id); g.rotation.y = Math.sin(t * 1.3) * 0.6; g.rotation.z = t * 0.8;
      const s = tgt && tgt.id === a.id ? 1.25 + Math.sin(t * 12) * 0.07 : 1 + Math.sin(beat) * 0.04; g.scale.setScalar(s);
    }
    world.projectiles.forEach((p, i) => {
      const m = projMesh(i); m.visible = true; m.position.set(p.pos.x, p.pos.y, p.pos.z);
      const sp = m.getObjectByName('spark'); sp.rotation.set(t * 20, t * 17, 0); sp.scale.setScalar(0.8 + Math.random() * 0.6);
    });
    for (let i = world.projectiles.length; i < projPool.length; i++) projPool[i].visible = false;
    if (gate) {
      const banner = gate.getObjectByName('banner');
      banner.material = world.gateOpen ? bannerOpen : bannerShut;
      banner.rotation.z = world.gateOpen ? Math.sin(beat) * 0.05 : 0;
      banner.scale.setScalar(world.gateOpen ? 1 + Math.max(0, Math.sin(beat)) * 0.06 : 1);
    }
    for (const c of clouds) {
      const u = c.userData;
      if (u.rock) { c.position.y = u.base.y + Math.sin(t * 0.4 + u.ph) * 2; c.rotation.y = t * 0.05 + u.ph; continue; }
      c.position.set(u.base.x + Math.sin(t * 0.05 + u.ph) * 6, u.base.y + Math.sin(beat + u.ph) * 0.6, u.base.z);
    }
    skyRoot.position.set(pp.x, 0, pp.z);
    sea.material.uniforms.time.value = t;
    const gy = groundBelow(pp, world.blocks);
    if (gy === null) shadow.visible = false;
    else {
      shadow.visible = true; shadow.position.set(pp.x, gy + 0.02, pp.z);
      shadow.scale.setScalar(Math.max(0.35, 1 - (pp.y - 0.9 - gy) * 0.06));
    }
  }

  let quality = 'high';
  function setQuality(q) {
    if (q === quality) return;
    quality = q;
    renderer.setPixelRatio(q === 'low' ? 0.6 : q === 'medium' ? 1 : Math.min(devicePixelRatio, 2));
    resize();
  }
  /** draws the world, then (if given) the first-person arms on top */
  function render(overlay) {
    renderer.clear(); renderer.render(scene, camera);
    if (overlay) { renderer.clearDepth(); renderer.render(overlay.scene, overlay.camera); }
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    M.line.resolution.set(w, h);
  }
  resize();
  addEventListener('resize', resize);

  return { renderer, scene, camera, M, build, sync, resize, setQuality, render };
}
