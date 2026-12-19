import * as THREE from 'three';
import { COL } from './scene.js';
import { cityLayout, wrapZ, CITY_SPAN } from './citylayout.js';
import { accent, onAccent } from '../accent.js';
import { LOOK } from '../theme.js';

// The city around the course: ink towers fading into the haze, lit window grids, red neon edges and floor
// bands, sign panels, streams of flying traffic, blinking roof beacons, and a giant wireframe hologram.
// It all wraps along z around the player, so the city never ends however long the stage.
const GOLD = LOOK.col.gold;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  const hx = c => `#${c.toString(16).padStart(6, '0')}`, paper = hx(LOOK.col.white), ink = hx(LOOK.col.cityInk);
  let red = accent.hex;
  const draw = () => {
  const cell = (i, draw) => { g.save(); g.translate((i % 2) * 512, (i >> 1) * 512); g.fillStyle = ink; g.fillRect(0, 0, 512, 512); draw(); g.restore(); };
  const word = (t, x, y, size, col) => { g.fillStyle = col; g.font = `700 ${size}px "Oxanium","Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  cell(0, () => { word('INK', 256, 150, 190, red); word('LINE', 256, 330, 150, paper); g.fillStyle = red; g.fillRect(60, 440, 392, 14); });
  cell(1, () => { g.strokeStyle = red; g.lineWidth = 26; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(90, 70 + k * 110); g.lineTo(256, 150 + k * 110); g.lineTo(422, 70 + k * 110); g.stroke(); } });
  cell(2, () => { g.fillStyle = paper; g.beginPath(); g.arc(256, 210, 150, 0, Math.PI * 2); g.fill(); g.fillStyle = ink; g.fillRect(96, 195, 320, 34); g.fillStyle = red; g.fillRect(200, 196, 112, 32); word('07', 256, 440, 90, red); });
  cell(3, () => { for (let k = 0; k < 9; k++) { g.fillStyle = k % 3 === 0 ? red : paper; g.fillRect(70, 50 + k * 46, 80 + ((k * 137) % 290), 26); } word('SPEED', 256, 470, 64, red); });
  };
  draw();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  onAccent(now => { red = now; g.clearRect(0, 0, 1024, 1024); draw(); t.needsUpdate = true; });
  document.fonts?.ready.then(() => { cell(0, () => { word('INK', 256, 150, 190, red); word('LINE', 256, 330, 150, paper); g.fillStyle = red; g.fillRect(60, 440, 392, 14); }); t.needsUpdate = true; }).catch(() => {});
  return t;
}

const FOG = `uniform vec3 fogC; uniform float fogNear, fogFar;`;

export function createCity(scene, { fogNear = 60, fogFar = 520, dense = false } = {}) {
  const towers = cityLayout(7, dense ? 230 : 150);
  const root = new THREE.Group(); scene.add(root);
  const col = c => new THREE.Color(c);
  const common = { fogC: { value: col(COL.fog) }, fogNear: { value: fogNear }, fogFar: { value: fogFar }, time: { value: 0 } };

  // ---------- towers ----------
  const tGeo = new THREE.BoxGeometry(1, 1, 1);
  const aSize = new Float32Array(towers.length * 3), aSeed = new Float32Array(towers.length * 2);
  towers.forEach((t, i) => { aSize.set([t.w, t.h, t.d], i * 3); aSeed.set([t.seed, t.neon ? 1 : 0], i * 2); });
  const ig = new THREE.InstancedBufferGeometry().copy(tGeo);
  ig.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 3));
  ig.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 2));
  const towerMat = new THREE.ShaderMaterial({
    uniforms: { ...common, inkC: { value: col(COL.cityInk) }, paperC: { value: col(COL.fog) }, redC: { value: col(COL.red) }, goldC: { value: col(GOLD) }, whiteC: { value: col(COL.white) } },
    vertexShader: `attribute vec3 aSize; attribute vec2 aSeed;
      varying vec3 vW; varying vec2 vFace; varying float vH, vNy, vWidth, vSeed, vNeon;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
        vH = position.y + 0.5; vNy = normal.y; vSeed = aSeed.x; vNeon = aSeed.y;
        bool sideX = abs(normal.x) > 0.5;
        float across = sideX ? position.z * aSize.z : position.x * aSize.x;
        float width = sideX ? aSize.z : aSize.x;
        vFace = vec2(across, vH * aSize.y);
        vWidth = width;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${FOG} uniform vec3 inkC, paperC, redC, goldC, whiteC; uniform float time;
      varying vec3 vW; varying vec2 vFace; varying float vH, vNy, vWidth, vSeed, vNeon;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float fg = smoothstep(fogNear, fogFar, length(cameraPosition - vW));
        vec3 c = mix(inkC, paperC, clamp((1.0 - vH) * 0.8, 0.0, 1.0) * 0.8);
        c = mix(c, fogC, fg);
        if (vNy < 0.5) {
          vec2 g = vFace / vec2(2.6, 3.4), cell = floor(g), f = fract(g);
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.72);
          float h = hash(cell + vSeed * 97.0);
          float off = step(0.996, hash(cell + floor(time * 2.0 + vSeed * 50.0)));
          vec3 wc = h > 0.95 ? redC : (h > 0.8 ? whiteC : goldC);
          float lit = step(0.62, h) * win * (1.0 - off) * smoothstep(0.03, 0.25, vH);
          c = mix(c, wc, lit * 0.85 * (1.0 - fg * 0.75));
          if (vNeon > 0.5) {
            float edgeM = vWidth * 0.5 - abs(vFace.x);   // metres from the nearest vertical edge
            float edge = 1.0 - smoothstep(0.12, 0.45, edgeM);
            float band = 1.0 - smoothstep(0.08, 0.3, abs(fract(vFace.y / 36.0 + vSeed) - 0.5) * 36.0);
            float pulse = 0.85 + 0.15 * sin(time * 3.0 + vSeed * 40.0);
            c = mix(c, redC, max(edge, band * 0.9) * pulse * (1.0 - fg * 0.45));
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const towerMesh = new THREE.InstancedMesh(ig, towerMat, towers.length); towerMesh.frustumCulled = false; root.add(towerMesh);

  // ---------- sign panels on the faces looking at the course ----------
  const signs = towers.filter(t => t.sign);
  const sGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const aTile = new Float32Array(signs.length * 2);
  signs.forEach((t, i) => aTile.set([Math.floor(t.seed * 4), t.seed], i * 2));
  sGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(aTile, 2));
  const signMat = new THREE.ShaderMaterial({
    uniforms: { ...common, map: { value: signAtlas() } },
    vertexShader: `attribute vec2 aTile; varying vec2 vUv; varying vec3 vW; varying float vSeed;
      void main(){ float k = aTile.x; vUv = (uv + vec2(mod(k, 2.0), 1.0 - floor(k / 2.0))) * 0.5; vSeed = aTile.y;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${FOG} uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec3 vW; varying float vSeed;
      void main(){
        vec3 c = texture2D(map, vUv).rgb;
        float scan = 0.82 + 0.18 * step(0.5, fract(vUv.y * 160.0 - time * 2.0));
        float flick = 0.75 + 0.25 * step(0.08, fract(sin(floor(time * 9.0) + vSeed * 91.0) * 43758.5));
        c *= scan * flick;
        float fg = smoothstep(fogNear, fogFar, length(cameraPosition - vW));
        gl_FragColor = vec4(mix(c, fogC, fg * 0.6), 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  });
  const signMesh = new THREE.InstancedMesh(sGeo, signMat, signs.length); signMesh.frustumCulled = false; root.add(signMesh);

  // ---------- traffic and beacons: one cloud of glowing points ----------
  const LANES = [];
  let s = 4242; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 16; i++) LANES.push({ x: (i % 2 ? 1 : -1) * (55 + r() * 200), y: 25 + r() * 90, v: (r() < 0.5 ? -1 : 1) * (25 + r() * 45), cars: 8 + (r() * 8 | 0), ph: r() * CITY_SPAN });
  const carCount = LANES.reduce((n, l) => n + l.cars, 0), beaconCount = towers.length;
  const N = carCount + beaconCount;
  const pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 3), pKind = new Float32Array(N * 2);
  const red = col(COL.red), white = col(COL.white), gold = col(GOLD);
  let k = 0;
  for (const l of LANES) for (let j = 0; j < l.cars; j++, k++) { const c = l.v > 0 ? red : (r() < 0.7 ? white : gold); pCol.set([c.r, c.g, c.b], k * 3); pKind.set([0, r()], k * 2); }
  for (let j = 0; j < beaconCount; j++, k++) { pCol.set([red.r, red.g, red.b], k * 3); pKind.set([1, r()], k * 2); }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aCol', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('aKind', new THREE.BufferAttribute(pKind, 2));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { ...common, scale: { value: 600 } },
    vertexShader: `attribute vec3 aCol; attribute vec2 aKind; uniform float time, scale; varying vec3 vCol; varying float vA; varying vec3 vW;
      void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz;
        float blink = aKind.x > 0.5 ? step(0.55, fract(time * 0.8 + aKind.y)) : 1.0;
        vA = blink; gl_PointSize = (aKind.x > 0.5 ? 1.6 : 1.1) * scale / max(1.0, -mv.z) * blink; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${FOG} varying vec3 vCol; varying float vA; varying vec3 vW;
      void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p); if (d > 0.5 || vA < 0.5) discard;
        float fg = smoothstep(fogNear, fogFar * 1.4, length(cameraPosition - vW));
        gl_FragColor = vec4(mix(vCol, fogC, fg * 0.6), 1.0 - smoothstep(0.25, 0.5, d));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; root.add(points);

  // ---------- the hologram: a giant slowly turning wireframe in the sky ----------
  const holo = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: COL.red, transparent: true, opacity: 0.5, fog: false, depthWrite: false });
  holo.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(60, 1)), lineMat));
  const ring = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.TorusGeometry(95, 1.2, 3, 64)), lineMat); ring.rotation.x = 1.2; holo.add(ring);
  const ring2 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.TorusGeometry(115, 0.8, 3, 64)), lineMat); ring2.rotation.x = 1.9; holo.add(ring2);
  holo.renderOrder = -7; scene.add(holo);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), yRot = new THREE.Quaternion();
  // the course's footprint, in 10 m cells (with a margin): a tower that would stand on it is left out, so a long or
  // winding course (Cadence's roads, the race) passes between the towers instead of through them
  const CELL = 10, MARGIN = 8;
  let course = null;
  const onCourse = (x, z, w, d) => {
    if (!course) return false;
    for (let cx = Math.floor((x - w / 2) / CELL); cx <= Math.floor((x + w / 2) / CELL); cx++)
      for (let cz = Math.floor((z - d / 2) / CELL); cz <= Math.floor((z + d / 2) / CELL); cz++) if (course.has(cx * 100003 + cz)) return true;
    return false;
  };
  const gone = new Uint8Array(towers.length);
  return {
    /** keep towers off this course (its blocks) */
    clearFor(blocks) {
      course = new Set();
      for (const b of blocks || []) {
        if (b.kind === 'kill' || b.kind === 'barrier' || b.min[1] < -400) continue;
        for (let cx = Math.floor((b.min[0] - MARGIN) / CELL); cx <= Math.floor((b.max[0] + MARGIN) / CELL); cx++)
          for (let cz = Math.floor((b.min[2] - MARGIN) / CELL); cz <= Math.floor((b.max[2] + MARGIN) / CELL); cz++) course.add(cx * 100003 + cz);
      }
    },
    update(cam, t) {
      common.time.value = reduced ? 0 : t;
      towers.forEach((tw, i) => {
        const z = wrapZ(tw.z, cam.z); gone[i] = onCourse(tw.x, z, tw.w, tw.d) ? 1 : 0;
        m4.compose(v.set(tw.x, -50 + tw.h / 2, z), q.identity(), gone[i] ? sc.set(0, 0, 0) : sc.set(tw.w, tw.h, tw.d));
        towerMesh.setMatrixAt(i, m4);
      });
      towerMesh.instanceMatrix.needsUpdate = true;
      signs.forEach((tw, i) => {
        const side = Math.sign(tw.x), hgt = 14 + tw.seed * 16;
        yRot.setFromAxisAngle(v.set(0, 1, 0), -side * Math.PI / 2);
        const z = wrapZ(tw.z, cam.z), off = onCourse(tw.x, z, tw.w, tw.d);
        m4.compose(v.set(tw.x - side * (tw.w / 2 + 0.4), -50 + tw.h * (0.45 + tw.seed * 0.35), z), yRot, off ? sc.set(0, 0, 0) : sc.set(Math.min(tw.d * 0.7, hgt * 0.8), hgt, 1));
        signMesh.setMatrixAt(i, m4);
      });
      signMesh.instanceMatrix.needsUpdate = true;
      let k = 0;
      for (const l of LANES) for (let j = 0; j < l.cars; j++, k++) {
        const z = wrapZ(l.ph + j * (CITY_SPAN / l.cars) + l.v * (reduced ? 0 : t), cam.z);
        pPos.set([l.x + Math.sin(j * 7.1) * 3, l.y + Math.sin(j * 3.3) * 2, z], k * 3);
      }
      towers.forEach((tw, i) => { pPos.set([tw.x, gone[i] ? -9999 : -50 + tw.h + 1.5, wrapZ(tw.z, cam.z)], k * 3); k++; });
      pGeo.attributes.position.needsUpdate = true;
      holo.position.set(cam.x - 320, 230, cam.z - 620);
      holo.rotation.set(t * 0.05, t * 0.08, 0);
      ring.rotation.z = t * 0.2; ring2.rotation.z = -t * 0.13;
      lineMat.opacity = 0.42 + 0.08 * Math.sin(t * 4.0);
    },
    resize(h) { pMat.uniforms.scale.value = h * 0.9; },
  };
}
