import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { renderPos } from '../sim/world.js';

// 1930s rubber-hose palette: sepia paper, ink black, two shades between.
export const COL = { paper: 0xefe4c8, ink: 0x16110c, shade: 0xd6c8a4, dark: 0xa8977a, white: 0xfbf5e4, sky: 0xd9caa3 };
const BOIL_FPS = 12, VARIANTS = 3;
export const BEAT = 2; // bounces per second — everything alive moves on this beat

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const hex = c => `#${c.toString(16).padStart(6, '0')}`;

const scribbleTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = hex(COL.white); g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(22,17,12,.6)'; g.lineWidth = 3;
  let s = 7; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let k = 0; k < 22; k++) {
    g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
    for (let i = 0; i < 8; i++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
    g.stroke();
  }
});

/** Platform shader: cream tops, cross-hatched sides in world space, fog to the sky colour. */
function inkBlockMaterial(scribbleMap) {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(COL.white) }, side: { value: new THREE.Color(COL.shade) },
      under: { value: new THREE.Color(COL.dark) }, ink: { value: new THREE.Color(COL.ink) },
      fogColor: { value: new THREE.Color(COL.paper) }, fogNear: { value: 70 }, fogFar: { value: 260 },
      map: { value: scribbleMap }, useMap: { value: scribbleMap ? 1 : 0 },
    },
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 top, side, under, ink, fogColor; uniform float fogNear, fogFar, useMap; uniform sampler2D map;
      varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 c;
        if (vN.y > 0.5) {
          c = top;
          if (useMap > 0.5) c = texture2D(map, vW.xz * 0.12).rgb;
          // faint paper rule lines on top
          float r = abs(fract(vW.z * 0.5) - 0.5); c = mix(c, side, (1.0 - smoothstep(0.0, 0.03, r)) * 0.35);
        } else if (vN.y < -0.5) {
          c = under;
        } else {
          c = side;
          float k = vW.y * 2.2 + (vW.x + vW.z) * 1.6;
          float l = abs(fract(k) - 0.5);
          c = mix(c, ink, (1.0 - smoothstep(0.06, 0.12, l)) * 0.55);
          // darker towards the bottom, like a shaded cel
          c = mix(c, under, clamp(-vW.y * 0.0, 0.0, 1.0));
        }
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
    const rim = outlined(new THREE.TorusGeometry(0.36, 0.07, 8, 20), M.white, M, 0.12);
    rim.position.set(0, 0.18, 0.74); rim.rotation.x = -0.25; barrel.add(rim);
    barrel.add(pieEyes(M, 0.17, 0.28, 0.1, 0.42, true));
    body.add(barrel);
    for (const sx of [-1, 1]) {
      const wheel = outlined(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 18), M.white, M, 0.08);
      wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 0.55, -0.45, -0.1); g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10), M.ink);
      hub.rotation.z = Math.PI / 2; hub.position.copy(wheel.position); g.add(hub);
    }
  } else if (type === 'shield') {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 6, 14), M.ink); body.add(b);
    body.add(pieEyes(M, 0.15, 0.45, 0.28, 0.4, true));
    const sh = new THREE.Group(); sh.position.set(0.05, 0.0, 0.62);
    sh.add(outlined(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 28).rotateX(Math.PI / 2), M.white, M, 0.07));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 28), M.ink); ring.position.z = 0.07; sh.add(ring);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.18 : 0.42; i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    const st = new THREE.Mesh(new THREE.ShapeGeometry(star), M.ink); st.position.z = 0.075; sh.add(st);
    body.add(sh);
    const hand = makeGlove(M, 1); hand.position.set(-0.55, 0.0, 0.55); hand.rotation.set(-0.3, 0.6, 0); body.add(hand);
  }
  return g;
}

/** A puffy cartoon cloud on a canvas, used as a billboard. */
const cloudTex = seed => canvasTex(512, 256, (g, w, h) => {
  let s = seed * 97 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const puffs = []; for (let i = 0; i < 7; i++) puffs.push([115 + i * 47 + r() * 10, 150 - Math.sin(i / 6 * Math.PI) * 45 - r() * 15, 40 + r() * 25]);
  g.lineWidth = 12; g.strokeStyle = hex(COL.ink);
  for (const [x, y, rr] of puffs) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = hex(COL.white);
  for (const [x, y, rr] of puffs) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
  g.fillRect(110, 150, 300, 40);
  g.strokeStyle = hex(COL.ink); g.beginPath(); g.moveTo(80, 192); g.lineTo(440, 192); g.stroke();
});

const bannerTex = text => canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = hex(COL.white); g.fillRect(0, 0, w, h);
  g.strokeStyle = hex(COL.ink); g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
  g.lineWidth = 3; g.strokeRect(22, 22, w - 44, h - 44);
  g.fillStyle = hex(COL.ink); g.font = '64px Rye, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4);
});

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.paper);
  scene.fog = new THREE.Fog(COL.paper, 70, 260);
  const camera = new THREE.PerspectiveCamera(88, 1, 0.05, 900);
  camera.rotation.order = 'YXZ';

  const inkM = new THREE.MeshBasicMaterial({ color: COL.ink });
  const M = {
    ink: inkM, white: new THREE.MeshBasicMaterial({ color: COL.white }),
    hull: new THREE.MeshBasicMaterial({ color: COL.ink, side: THREE.BackSide }),
    block: inkBlockMaterial(null), scribble: inkBlockMaterial(scribbleTex()),
    line: new LineMaterial({ color: COL.ink, linewidth: 3.4 }),
    gateGrey: new THREE.MeshBasicMaterial({ color: COL.dark }),
    shadow: new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0.3, depthWrite: false }),
  };

  // sky: a big dome with a vertical sepia gradient, and cartoon clouds drifting on it
  const skyTex = canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#cdbb8f'); gr.addColorStop(0.5, hex(COL.paper)); gr.addColorStop(1, '#e6d8b4');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  scene.add(sky);
  const clouds = [];
  const cloudMats = [0, 1, 2].map(i => new THREE.SpriteMaterial({ map: cloudTex(i + 1), fog: false, transparent: true }));
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(cloudMats[i % 3]);
    const side = i % 2 ? 1 : -1;
    s.position.set(side * (110 + (i * 37) % 160), 40 + (i * 23) % 70, 40 - i * 22);
    const k = 30 + (i * 13) % 30; s.scale.set(k, k / 2, 1);
    s.userData = { base: s.position.clone(), ph: i * 1.7 };
    scene.add(s); clouds.push(s);
  }
  // the bottomless pit: hatched ground far below
  const pitTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = hex(COL.dark); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(22,17,12,.45)'; g.lineWidth = 4;
    for (let i = -h; i < w; i += 22) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
  });
  pitTex.repeat.set(80, 80);
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: pitTex }));
  pit.rotation.x = -Math.PI / 2; pit.position.y = -50; scene.add(pit);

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
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...sz), b.kind === 'scribble' ? M.scribble : M.block);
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
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.235, 12, 6, 0.32), M.ink);
        band.rotation.z = k * Math.PI / 2; g.add(band);
      }
      dyn.add(g); anchorViews.set(a.id, g);
    });
    const G = level.gate, gw = G.max[0] - G.min[0], gh = G.max[1] - G.min[1];
    gate = new THREE.Group(); gate.position.set((G.min[0] + G.max[0]) / 2, G.min[1], (G.min[2] + G.max[2]) / 2);
    for (const sx of [-1, 1]) {
      const post = outlined(new THREE.CylinderGeometry(0.22, 0.28, gh + 1.2, 12), M.white, M, 0.12);
      post.position.set(sx * gw / 2, (gh + 1.2) / 2, 0); gate.add(post);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), M.ink); ball.position.set(sx * gw / 2, gh + 1.35, 0); gate.add(ball);
    }
    bannerOpen = bannerOpen || new THREE.MeshBasicMaterial({ map: bannerTex('THE END'), side: THREE.DoubleSide });
    bannerShut = bannerShut || new THREE.MeshBasicMaterial({ map: bannerTex('NOT YET!'), side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(gw * 0.8, gw * 0.2), bannerShut);
    banner.name = 'banner'; banner.position.y = gh + 0.7; gate.add(banner);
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
    for (const c of clouds) { const u = c.userData; c.position.set(u.base.x + Math.sin(t * 0.05 + u.ph) * 6, u.base.y + Math.sin(beat + u.ph) * 0.6, u.base.z); }
    sky.position.set(pp.x, 0, pp.z);
    const gy = groundBelow(pp, world.blocks);
    if (gy === null) shadow.visible = false;
    else {
      shadow.visible = true; shadow.position.set(pp.x, gy + 0.02, pp.z);
      shadow.scale.setScalar(Math.max(0.35, 1 - (pp.y - 0.9 - gy) * 0.06));
    }
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    M.line.resolution.set(w, h);
  }
  resize();
  addEventListener('resize', resize);

  return { renderer, scene, camera, M, build, sync, resize };
}
