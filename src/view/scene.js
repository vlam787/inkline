import * as THREE from 'three';
import { createCity } from './city.js';
import { createForest } from './forest.js';
import { createPost } from './post.js';
import { crackTexture, createRubble } from './rubble.js';
import { gateFrame } from './gateframe.js';
import { addGateStyle } from './gatestyles.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { renderPos } from '../sim/world.js';
import { TUNE } from '../sim/config.js';
import { HAZARD } from '../sim/enemies.js';
import { makeInkMaterial, makeGlow, tickInk } from './inkmat.js';
import { accent, onAccent } from '../accent.js';
import { LOOK } from '../theme.js';

// Modern ink: a cool off-white world of concrete slabs and monoliths, black liquid ink, and one accent
// colour (red) for eyes, cores and the exit.
// (the theme picked in Customisation repaints all of it: see theme.js)
export const COL = {
  ...LOOK.col, get red() { return accent.num; },
  // kept for older callers
  get gold() { return accent.num; }, paper: LOOK.col.fog, shade: LOOK.col.side, dark: LOOK.col.under,
};
const rgbOf = c => `${(c >> 16) & 255},${(c >> 8) & 255},${c & 255}`;
export const BEAT = 2;
const FOG_NEAR = 60, FOG_FAR = 260;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.redraw = () => { c.getContext('2d').clearRect(0, 0, w, h); draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  onAccent(t.userData.redraw);   // the accent may be in it (skyline neon, the gate's EXIT)
  return t;
}
const hex = c => `#${c.toString(16).padStart(6, '0')}`;


const GLSL_NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** Platforms: pale concrete tops cut into panels (the seams stream past at speed), ink bleeding down the sides. */
function inkBlockMaterial(scribbleMap, wallMode = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(COL.top) }, side: { value: new THREE.Color(COL.side) },
      under: { value: new THREE.Color(COL.under) }, ink: { value: new THREE.Color(COL.ink) },
      fogColor: { value: new THREE.Color(COL.fog) }, fogNear: { value: FOG_NEAR }, fogFar: { value: FOG_FAR },
      sunDir: { value: new THREE.Vector3(-0.45, 0.8, 0.4).normalize() },
      map: { value: scribbleMap }, useMap: { value: scribbleMap ? 1 : 0 }, wallMode: { value: wallMode },
    },
    vertexShader: `attribute float aTop; varying vec3 vW; varying vec3 vN; varying float vTop;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vTop = aTop;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 top, side, under, ink, fogColor, sunDir; uniform float fogNear, fogFar, useMap, wallMode; uniform sampler2D map;
      varying vec3 vW; varying vec3 vN; varying float vTop;
      ${GLSL_NOISE}
      void main(){
        vec3 n = normalize(vN), c;
        float lam = max(dot(n, sunDir), 0.0);
        float band = lam > 0.55 ? 1.0 : lam > 0.2 ? 0.94 : 0.88;
        if (n.y > 0.5) {
          vec2 uv = vW.xz;
          c = useMap > 0.5 ? texture2D(map, uv * 0.12).rgb : top;
          // concrete: fine grain and the odd faint stain of ink
          float grain = noise(uv * 6.0) * 0.5 + noise(uv * 1.3) * 0.5;
          c *= 0.95 + 0.06 * grain;
          c = mix(c, side, smoothstep(0.62, 0.95, noise(uv * 0.15 + 3.7)) * 0.22);
          // panel seams: across every 2 m, along every 4 m
          float across = 1.0 - smoothstep(0.0, 0.035, abs(fract(uv.y * 0.5) - 0.5) * 2.0 - 0.965);
          float seamZ = smoothstep(0.985, 1.0, abs(fract(uv.y * 0.5) - 0.5) * 2.0);
          float seamX = smoothstep(0.988, 1.0, abs(fract(uv.x * 0.25) - 0.5) * 2.0);
          c = mix(c, ink, max(seamZ, seamX) * 0.28 * (1.0 - useMap));
          // every other panel a shade darker: a strong cue for speed
          c *= 1.0 - 0.035 * step(0.5, fract(uv.y * 0.25));
        } else if (n.y < -0.5) {
          c = under;
        } else if (wallMode > 0.5) {
          // a cracked wall: the same split slab as a scribbled floor, stood on end, its deep cracks glowing red
          float along = vW.x + vW.z;
          c = texture2D(map, vec2(along, vW.y) * 0.16).rgb * 0.92;
        } else {
          float along = vW.x + vW.z, depth = vTop - vW.y;
          float bleed = smoothstep(0.0, 1.6 + 1.4 * noise(vec2(along * 0.4, 1.0)), depth);
          c = mix(ink, side, bleed);
          c = mix(c, top * 0.9, smoothstep(2.0, 7.0, depth) * 0.5);
          float dry = noise(vec2(along * 0.35, vW.y * 7.0));
          c = mix(c, top, smoothstep(0.7, 0.84, dry) * 0.5 * bleed);
          float dl = 0.1 + 0.8 * pow(noise(vec2(along * 2.2, 3.1)), 3.0) + 1.1 * pow(hash(vec2(floor(along * 2.5), 7.0)), 10.0);
          c = mix(c, ink, 1.0 - smoothstep(dl - 0.05, dl, depth));
        }
        c *= band;
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, length(cameraPosition - vW)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Crisp box edges with a tiny overshoot at the corners. */
function inkEdges(min, max) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max;
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const pos = [];
  for (const [a, b] of E) {
    const A = c[a], B = c[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d) || 1, o = Math.min(0.08, L * 0.02);
    pos.push(A[0] - d[0] / L * o, A[1] - d[1] / L * o, A[2] - d[2] / L * o, B[0] + d[0] / L * o, B[1] + d[1] / L * o, B[2] + d[2] / L * o);
  }
  const g = new LineSegmentsGeometry(); g.setPositions(pos); return g;
}

/** a ramp as one solid wedge: a smooth slope from its low edge (y0) to its high edge (y1), 1 m thick below,
 *  with ink outlines like every other block. corners: [low-left, low-right, high-right, high-left] as [x, z]. */
function rampMesh(r, M) {
  const [a, b, c, d] = r.corners, lo = Math.min(r.y0, r.y1) - 1, ys = [r.y0, r.y0, r.y1, r.y1];
  const T = [a, b, c, d].map((q, i) => [q[0], ys[i], q[1]]), B = [a, b, c, d].map(q => [q[0], lo, q[1]]);
  const pos = [], quad = (p, q, r2, s2) => pos.push(...p, ...q, ...r2, ...p, ...r2, ...s2);
  quad(T[0], T[3], T[2], T[1]); quad(B[0], B[1], B[2], B[3]);                    // slope, underside
  quad(B[0], T[0], T[1], B[1]); quad(B[2], T[2], T[3], B[3]);                    // low end, high end
  quad(B[1], T[1], T[2], B[2]); quad(B[3], T[3], T[0], B[0]);                    // the two sides
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  // faces wound either way round depending on which way the ramp runs: make every normal point outward
  const P = geo.attributes.position, N = geo.attributes.normal, cx = (a[0] + c[0]) / 2, cz = (a[1] + c[1]) / 2, cy = (lo + Math.max(r.y0, r.y1)) / 2;
  for (let f = 0; f < P.count; f += 3) {
    const mx = (P.getX(f) + P.getX(f + 1) + P.getX(f + 2)) / 3 - cx, my = (P.getY(f) + P.getY(f + 1) + P.getY(f + 2)) / 3 - cy, mz = (P.getZ(f) + P.getZ(f + 1) + P.getZ(f + 2)) / 3 - cz;
    if (N.getX(f) * mx + N.getY(f) * my + N.getZ(f) * mz < 0) {
      for (let k = 0; k < 3; k++) N.setXYZ(f + k, -N.getX(f + k), -N.getY(f + k), -N.getZ(f + k));
      const x1 = P.getX(f + 1), y1 = P.getY(f + 1), z1 = P.getZ(f + 1);
      P.setXYZ(f + 1, P.getX(f + 2), P.getY(f + 2), P.getZ(f + 2)); P.setXYZ(f + 2, x1, y1, z1);
    }
  }
  geo.setAttribute('aTop', new THREE.Float32BufferAttribute(new Array(P.count).fill(Math.max(r.y0, r.y1)), 1));
  const mesh = new THREE.Mesh(geo, M.block);
  const E = [[T[0], T[1]], [T[1], T[2]], [T[2], T[3]], [T[3], T[0]], [B[0], B[1]], [B[1], B[2]], [B[2], B[3]], [B[3], B[0]], [T[0], B[0]], [T[1], B[1]], [T[2], B[2]], [T[3], B[3]]];
  const lp = [];
  for (const [A, Bq] of E) { const dd = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], L = Math.hypot(...dd) || 1, o = Math.min(0.08, L * 0.02); lp.push(A[0] - dd[0] / L * o, A[1] - dd[1] / L * o, A[2] - dd[2] / L * o, Bq[0] + dd[0] / L * o, Bq[1] + dd[1] / L * o, Bq[2] + dd[2] / L * o); }
  const lg = new LineSegmentsGeometry(); lg.setPositions(lp);
  return { mesh, lines: new LineSegments2(lg, M.line) };
}

/** the outline of a shield plate (an open cone slice, top radius rt, bottom rb, height h), as fat-line segments */
function plateRim(rt, rb, h, t0, tl) {
  const pt = (r, y, t) => [r * Math.sin(t), y, r * Math.cos(t)], pos = [], n = 16;
  const seg = (a, b) => pos.push(...a, ...b);
  for (let i = 0; i < n; i++) {
    const a = t0 + tl * i / n, b = t0 + tl * (i + 1) / n;
    seg(pt(rt, h, a), pt(rt, h, b)); seg(pt(rb, -h, a), pt(rb, -h, b));
  }
  seg(pt(rt, h, t0), pt(rb, -h, t0)); seg(pt(rt, h, t0 + tl), pt(rb, -h, t0 + tl));
  const g = new LineSegmentsGeometry(); g.setPositions(pos); return g;
}
/** the edges of an octahedron of radius r, stretched sy tall and sz deep */
function octaEdges(r, sy, sz) {
  const V = [[r, 0, 0], [-r, 0, 0], [0, r * sy, 0], [0, -r * sy, 0], [0, 0, r * sz], [0, 0, -r * sz]], pos = [];
  for (const a of [0, 1]) for (const b of [2, 3, 4, 5]) pos.push(...V[a], ...V[b]);
  for (const a of [2, 3]) for (const b of [4, 5]) pos.push(...V[a], ...V[b]);
  const g = new LineSegmentsGeometry(); g.setPositions(pos); return g;
}

// ---------- enemies: ink given shape, one red eye ----------
// GRASSLINE: every enemy grows from the forest floor: a crown of leaves and a sprig on top, and moss
// creatures stay ink-dark green (the palette does that), so they still read against the grass and sky
const LEAF = { mat: null, geo: null, stem: null };
function sprout(body, type) {
  LEAF.mat ??= [0x5f9438, 0x7fb446, 0x3f6a28].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  LEAF.geo ??= new THREE.SphereGeometry(1, 8, 6).scale(0.16, 0.035, 0.07).translate(0.15, 0, 0);
  LEAF.stem ??= new THREE.MeshBasicMaterial({ color: 0x5a3f26 });
  const box = new THREE.Box3().setFromObject(body), top = Number.isFinite(box.max.y) ? box.max.y : 0.6;
  const big = type === 'warden' || type === 'brute' || type === 'mirror' ? 1.8 : type === 'mite' ? 0.7 : 1;
  const crown = new THREE.Group(); crown.name = 'leaves'; crown.position.y = top - 0.04; crown.scale.setScalar(big);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.16, 5), LEAF.stem); stem.position.y = 0.08; crown.add(stem);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(LEAF.geo, LEAF.mat[i % 3]);
    leaf.position.y = i < 2 ? 0.16 : 0.02; leaf.rotation.set(0, i * 2.4 + 0.3, i < 2 ? -0.7 : -0.25 - (i % 2) * 0.2);
    crown.add(leaf);
  }
  body.add(crown);
}

function makeEnemy(type, M) {
  const g = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; g.add(body);
  const orbit = new THREE.Group(); orbit.name = 'orbit'; body.add(orbit);
  const slit = (w, y, z) => { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, w, 4, 8).rotateZ(Math.PI / 2), M.glow); s.position.set(0, y, z); return s; };
  if (type === 'blot' || type === 'floater') {
    const r = type === 'blot' ? 0.55 : 0.45;
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 5), M.liquid));
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.1, 3), M.outline));
    body.add(slit(r * 0.55, 0.06, r * 0.93));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, 0.014, 6, 64), M.solid); halo.rotation.x = Math.PI / 2 + 0.35; orbit.add(halo);
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.09), M.solid);
      const a = i / 3 * Math.PI * 2; sh.position.set(Math.cos(a) * r * 1.6, 0, Math.sin(a) * r * 1.6); halo.add(sh);
    }
    // ink hanging off the bottom
    for (const [x, l] of [[-0.12, 0.35], [0.1, 0.5], [0.02, 0.25]]) {
      const d = new THREE.Mesh(new THREE.ConeGeometry(0.06, l, 8).rotateX(Math.PI), M.liquid); d.position.set(x, -r - l / 2 + 0.08, 0.05); body.add(d);
    }
    if (type === 'floater') { const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.4, 10).rotateX(Math.PI), M.liquid); tail.position.y = -r - 0.6; body.add(tail); }
  } else if (type === 'grub') {
    // Inkstorm horde: a squat ink slug that hops at you
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.5, 6, 14).rotateX(Math.PI / 2), M.liquid); m.scale.set(1, 0.75, 1); body.add(m);
    const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.37, 0.52, 4, 10).rotateX(Math.PI / 2), M.outline); o.scale.set(1, 0.75, 1); body.add(o);
    body.add(slit(0.2, 0.1, 0.6));
  } else if (type === 'brute') {
    // Inkstorm mini-boss: a hulking blot with two horns and a wide red eye
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 4), M.liquid));
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 2), M.outline));
    body.add(slit(0.9, 0.25, 1.24));
    for (const s of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 8), M.solid); horn.position.set(s * 0.75, 1.15, 0.2); horn.rotation.z = -s * 0.45; body.add(horn); }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.03, 6, 72), M.glow); halo.rotation.x = Math.PI / 2; orbit.add(halo);
  } else if (type === 'mite') {
    // survival swarm: a small faceted ink burr, spines out, one red eye. It cannot be killed, only stood on
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), M.liquid));
    body.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), M.outline));
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399, y = 1 - (i + 0.5) / 5, r = Math.sqrt(Math.max(0, 1 - y * y));
      const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 5), M.solid);
      sp.position.copy(d).multiplyScalar(0.5); sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); body.add(sp);
    }
    body.add(slit(0.22, 0.05, 0.42));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.012, 6, 48), M.glow); halo.rotation.x = Math.PI / 2; orbit.add(halo);
  } else if (type === 'charger') {
    // survival: a horned ink wedge on stubby legs. It stops, shakes and its core flares before it charges
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 1), M.liquid); hull.scale.set(1, 0.7, 1.5); body.add(hull);
    const hullO = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 1), M.outline); hullO.scale.copy(hull.scale); body.add(hullO);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.8, 8).rotateX(Math.PI / 2), M.solid); horn.position.set(s * 0.32, 0.18, 0.85); horn.rotation.y = -s * 0.35; body.add(horn);
      for (const z of [-0.45, 0.35]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.55, 6), M.solid); leg.position.set(s * 0.38, -0.5, z); leg.name = 'leg'; body.add(leg); }
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), M.glow); core.name = 'core'; core.position.set(0, 0.12, 0.78); body.add(core);
    body.add(slit(0.36, 0.22, 0.86));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.014, 6, 48), M.glow); halo.rotation.x = Math.PI / 2; orbit.add(halo);
  } else if (type === 'splitter') {
    // survival: a big two-lobed blot with a glowing seam round its middle; cut it and it bursts into two mites
    for (const s of [-1, 1]) {
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 2), M.liquid); lobe.position.x = s * 0.3; lobe.name = 'lobe'; body.add(lobe);
      const lo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 2), M.outline); lo.position.x = s * 0.3; body.add(lo);
      const eye = slit(0.16, 0.12, 0.52); eye.position.x = s * 0.3; body.add(eye);
    }
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 40), M.glow); seam.name = 'seam'; seam.rotation.y = Math.PI / 2; body.add(seam);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.012, 6, 48), M.glow); halo.rotation.x = Math.PI / 2; orbit.add(halo);
  } else if (type === 'hunter') {
    // survival: a sleek ink dart with swept fins that flare when it dives at you
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 10).rotateX(Math.PI / 2), M.liquid); body.add(nose);
    const noseO = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.58, 10).rotateX(Math.PI / 2), M.outline); body.add(noseO);
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.name = s < 0 ? 'finL' : 'finR'; pivot.position.set(s * 0.15, 0, -0.3); body.add(pivot);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.42), M.solid); fin.position.x = s * 0.38; fin.rotation.y = s * 0.4; pivot.add(fin);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.04), M.glow); edge.position.set(s * 0.38, 0, -0.2); edge.rotation.y = s * 0.4; pivot.add(edge);
    }
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), M.glow); tail.name = 'tail'; tail.position.z = -0.78; body.add(tail);
    body.add(slit(0.2, 0.06, 0.62));
  } else if (type === 'scribbler' || type === 'spitter') {
    // a sentry: a stepped plinth, a tall ink column, and a head whose red core charges before each shot
    if (type === 'scribbler') { const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.3, 6), M.solid); base.position.y = -0.75; g.add(base); }   // a spitter hovers: no plinth
    const col = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), M.solid); col.scale.set(1, 1.7, 1); col.position.y = -0.1; body.add(col);
    const aim = new THREE.Group(); aim.name = 'aim'; aim.position.y = 0.55; body.add(aim);
    aim.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 4), M.liquid));
    aim.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 3), M.outline));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 32), M.glow); ring.position.z = 0.3; aim.add(ring);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), M.glow); core.name = 'core'; core.position.z = 0.26; aim.add(core);
  } else if (type === 'shield') {
    body.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 8, 20), M.liquid));
    body.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.92, 6, 14), M.outline));
    body.add(slit(0.2, 0.62, 0.3));
    // a curved pale plate held in front, with a red stripe down it
    // a curved pale blade-shaped plate held in front, with a red stripe down it
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 1.4, 32, 1, true, -0.6, 1.2), M.plate);
    plate.position.z = -0.15; plate.position.y = 0; body.add(plate);
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.73, 1.44, 32, 1, true, -0.63, 1.26), M.hull); edge.position.copy(plate.position); body.add(edge);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.02), M.glow); stripe.position.set(0, 0, 0.72); stripe.rotation.x = -0.14; body.add(stripe);
    // a bold outline round the plate (ink outside, red inside) so it reads against pale floors and sky
    for (const [grow, mat] of [[1.06, M.rimInk], [1.0, M.rimRed]]) {
      const rim = new LineSegments2(plateRim(0.9 * grow, 0.7 * grow, 0.7 * grow, -0.6, 1.2), mat);
      rim.position.copy(plate.position); body.add(rim);
    }
  } else if (type === 'carapace') {
    // an armoured beetle-dome: overlapping ink plates, a red visor slit, stubby legs, and on top a glowing
    // crown ring with a spike in it: the one place to hit it (land on it)
    const shell = new THREE.Group(); shell.position.y = -0.35; body.add(shell);
    shell.add(new THREE.Mesh(new THREE.SphereGeometry(0.85, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.solid));
    shell.add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.hull));
    for (let k = 0; k < 3; k++) {   // plate seams
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.86 * Math.cos(0.35 + k * 0.38), 0.03, 6, 48), M.plate);
      seam.rotation.x = Math.PI / 2; seam.position.y = 0.86 * Math.sin(0.35 + k * 0.38); shell.add(seam);
    }
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 0.16, 32, 1, true), M.solid); skirt.position.y = 0.02; shell.add(skirt);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.PI / 6, leg = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 6).rotateX(Math.PI), M.solid);
      leg.position.set(Math.cos(a) * 0.8, -0.15, Math.sin(a) * 0.8); leg.rotation.z = Math.cos(a) * 0.4; leg.rotation.x = -Math.sin(a) * 0.4; shell.add(leg);
    }
    const visor = slit(0.5, 0.3, 0.78); visor.position.y = -0.05; body.add(visor);
    const crown = new THREE.Group(); crown.name = 'crown'; crown.position.y = 0.52; body.add(crown);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 10, 40), M.glow); ring.rotation.x = Math.PI / 2; crown.add(ring);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 8), M.glow); spike.position.y = 0.12; crown.add(spike);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 6, 48), M.glow); halo.name = 'crownHalo'; halo.rotation.x = Math.PI / 2; crown.add(halo);
  } else if (type === 'mirror') {
    // a mirror turret: a pale faceted lens in a black frame, on a plinth, ringed by orbiting shards, with a red
    // eye that charges before each shot. Only its own shot sent back breaks it, so it looks hard and glassy
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.35, 8), M.solid); base.position.y = -0.8; g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.7, 8), M.solid); stem.position.y = -0.35; g.add(stem);
    const aim = new THREE.Group(); aim.name = 'aim'; aim.position.y = 0.35; body.add(aim);
    const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), M.plate); lens.scale.set(1, 1.25, 0.45); aim.add(lens);
    const frame = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), M.hull); frame.scale.set(1, 1.25, 0.5); aim.add(frame);
    const facets = new LineSegments2(octaEdges(0.63, 1.25, 0.46), M.rimInk); aim.add(facets);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 32), M.glow); ring.position.z = 0.3; aim.add(ring);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), M.glow); core.name = 'core'; core.position.z = 0.29; aim.add(core);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.02, 6, 64), M.solid); halo.rotation.x = Math.PI / 2; orbit.add(halo);
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), M.plate); const a = i / 4 * Math.PI * 2;
      sh.scale.set(0.6, 1.4, 0.3); sh.position.set(Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05); halo.add(sh);
      const so = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), M.hull); so.scale.copy(sh.scale); so.position.copy(sh.position); halo.add(so);
    }
  } else if (type === 'watcher') {
    // a watcher: one big eye on a tall thin post. A red ring closes in round its pupil as it locks on
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 1.6, 8), M.solid); post.position.y = -0.4; g.add(post);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.2, 8), M.solid); foot.position.y = -0.8; g.add(foot);
    const aim = new THREE.Group(); aim.name = 'aim'; aim.position.y = 0.55; body.add(aim);
    aim.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), M.plate));                         // the white of it
    aim.add(new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 16), M.hull));                          // ink outline
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.26, 32), M.solid); iris.position.z = 0.5; aim.add(iris);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.glow); core.name = 'core'; core.position.z = 0.52; aim.add(core);
    const lock = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 48), M.glow); lock.name = 'lock'; lock.position.z = 0.56; aim.add(lock);
    // its aim: a red line from the eye to you while it locks on, thickening as the shot comes
    const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), M.glow);   // thin at your end
    sight.name = 'sight'; sight.visible = false; aim.add(sight);
    for (const s of [-1, 1]) {   // heavy lids
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 8, 0, Math.PI * 2, 0, 0.55), M.solid);
      lid.rotation.x = s > 0 ? 0 : Math.PI; lid.name = s > 0 ? 'lidT' : 'lidB'; aim.add(lid);
    }
  } else if (type === 'drummer') {
    // a drummer: a squat ink drum with a pale skin and a red band, beating it with two mallets
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.9, 32), M.solid); drum.position.y = -0.45; body.add(drum);
    const out = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.75, 0.94, 24), M.hull); out.position.y = -0.45; body.add(out);
    const skin = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32).rotateX(-Math.PI / 2), M.plate); skin.name = 'skin'; skin.position.y = 0.01; body.add(skin);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.05, 8, 48), M.glow); band.rotation.x = Math.PI / 2; band.position.y = -0.45; body.add(band);
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.name = s < 0 ? 'malletL' : 'malletR'; arm.position.set(s * 0.45, 0.55, -0.2); body.add(arm);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), M.solid); stick.position.set(0, 0, 0.3); stick.rotation.x = Math.PI / 2; arm.add(stick);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), M.glow); head.position.z = 0.65; arm.add(head);
    }
    // its rings: flat red circles on its floor, grown to each wave's radius
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 96).rotateX(-Math.PI / 2), M.glow);
      ring.name = 'wave' + i; ring.position.y = -TUNE.bodyHalf.y + 0.04; ring.visible = false; g.add(ring);
    }
  }
  if (LOOK.world === 'forest') sprout(body, type);
  return g;
}

/** A long soft wisp of mist. */
const mistTex = seed => canvasTex(512, 128, (g, w, h) => {
  let s = seed * 97 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 14; k++) {
    const x = 60 + r() * 390, y = 50 + r() * 40, rx = 60 + r() * 110, ry = 10 + r() * 16;
    const gr = g.createRadialGradient(x, y, 0, x, y, rx);
    gr.addColorStop(0, `rgba(${LOOK.mist},.8)`); gr.addColorStop(0.6, `rgba(${LOOK.mist},.4)`); gr.addColorStop(1, `rgba(${LOOK.mist},0)`);
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
});

/** Ink dropped in water: a dark billow with soft edges and tendrils curling off it. */
const bloomTex = seed => canvasTex(512, 512, (g, w) => {
  let s = seed * 7919 + 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cx = w / 2, cy = w / 2;
  for (let k = 0; k < 110; k++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 1.2) * w * 0.32, rad = w * (0.04 + r() * 0.12);
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const al = 0.05 + r() * 0.1;
    gr.addColorStop(0, `rgba(${LOOK.bloom},${al})`); gr.addColorStop(1, `rgba(${LOOK.bloom},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
});

/** A 360° band of modern skyline in ink wash: towers, slabs, the odd mast, fading into mist below. Seamless. */
function skylineTex(seed, tone, density) {
  return canvasTex(2048, 512, (g, w, h) => {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const gr = g.createLinearGradient(0, h * 0.05, 0, h);
    // the skyline's own shade of the theme: the far towers (or hills) a step lighter than the near ones
    const k = (tone - 140) / 60, mix = (a, b, f) => rgbOf(a).split(',').map((v, i) => Math.round(+v + (rgbOf(b).split(',')[i] - v) * f)).join(',');
    gr.addColorStop(0, `rgba(${mix(COL.spire, COL.wash, 0.5 + k * 0.5)},0.95)`);
    gr.addColorStop(0.5, `rgba(${mix(COL.wash, COL.fog, 0.4)},0.55)`);
    gr.addColorStop(0.88, `rgba(${rgbOf(COL.fog)},0)`);
    g.fillStyle = gr;
    let x = 0;
    if (LOOK.skyline === 'trees') {   // a forest edge: rounded canopies on short trunks, the odd tall pine
      while (x < w) {
        const cw = 30 + r() * 70, ch = h * (0.25 + Math.pow(r(), 1.4) * 0.5), top = h - ch;
        g.fillRect(x + cw * 0.45, top + ch * 0.35, cw * 0.1, ch * 0.65);
        if (r() < 0.3) { g.beginPath(); g.moveTo(x, h * 0.92); g.lineTo(x + cw / 2, top - 30); g.lineTo(x + cw, h * 0.92); g.fill(); }
        else for (let b = 0; b < 5; b++) { g.beginPath(); g.arc(x + cw * (0.2 + r() * 0.6), top + ch * (0.1 + r() * 0.35), cw * (0.22 + r() * 0.18), 0, Math.PI * 2); g.fill(); }
        x += cw * (0.55 + r() * 0.4);
      }
      return;
    }
    while (x < w) {
      const bw = 14 + r() * 60 * (1.4 - density), bh = h * (0.18 + Math.pow(r(), 1.6) * 0.7), gap = r() < 0.3 ? r() * 30 : 0;
      const top = h - bh;
      g.beginPath();
      if (r() < 0.25) { g.moveTo(x, h); g.lineTo(x, top + 20); g.lineTo(x + bw, top); g.lineTo(x + bw, h); }   // slanted roof
      else { g.rect(x, top, bw, bh); }
      g.fill();
      if (r() < 0.15) g.fillRect(x + bw / 2 - 1, top - 40 * r() - 10, 2, 50);   // mast
      const fill = g.fillStyle;
      if (r() < 0.55) for (let wy = top + 6; wy < h * 0.8; wy += 7) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < LOOK.windows) { g.fillStyle = r() < 0.08 ? `rgba(${accent.rgb},.85)` : 'rgba(201,164,92,.7)'; g.fillRect(wx, wy, 2, 3); }
      if (r() < 0.25) { g.fillStyle = `rgba(${accent.rgb},.8)`; g.fillRect(r() < 0.5 ? x : x + bw - 2, top, 2, bh * 0.7); }
      g.fillStyle = fill;
      x += bw + gap;
    }
  });
}

const gateTex = (text, open) => canvasTex(512, 384, (g, w, h) => {
  g.fillStyle = open ? `rgba(${accent.rgb},.55)` : 'rgba(13,12,11,.38)'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
  for (let y = 8; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#f3efe6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 64px "Oxanium", "Segoe UI", sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText(text, w / 2 + 7, h / 2);
});

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.fog);
  scene.fog = new THREE.Fog(COL.fog, FOG_NEAR, FOG_FAR);
  const camera = new THREE.PerspectiveCamera(88, 1, 0.05, 1200);
  const post = createPost(renderer);
  camera.rotation.order = 'YXZ';

  const inkFog = { fog: true, fogColor: COL.fog, fogNear: FOG_NEAR, fogFar: FOG_FAR };
  const M = {
    ink: new THREE.MeshBasicMaterial({ color: COL.ink }), white: new THREE.MeshBasicMaterial({ color: COL.white }),
    hull: new THREE.MeshBasicMaterial({ color: COL.ink, side: THREE.BackSide }),
    block: inkBlockMaterial(null), scribble: inkBlockMaterial(crackTexture()),
    crackWall: null,   // made below from the scribble floor's own texture
    line: new LineMaterial({ color: COL.ink, linewidth: 2.6 }),
    red: makeGlow(COL.red), glow: makeGlow(COL.red),
    liquid: makeInkMaterial({ wobble: 0.06, freq: 2.2 }), solid: makeInkMaterial({ rim: 0.6 }),
    inkSlash: makeInkMaterial({ wobble: 0.06, freq: 2.2, tint: '#d9342b', rimColor: '#ffd9cf' }), inkDeflect: makeInkMaterial({ wobble: 0.06, freq: 2.2, tint: '#2f7be0', rimColor: '#d6e8ff' }),
    outline: new THREE.MeshBasicMaterial({ color: COL.red, side: THREE.BackSide, fog: false }),
    bonus: new THREE.MeshBasicMaterial({ color: COL.bonus, fog: false }),
    plate: new THREE.MeshBasicMaterial({ color: COL.white, side: THREE.DoubleSide }),
    shadow: new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0.28, depthWrite: false }),
    rimInk: new LineMaterial({ color: COL.ink, linewidth: 5 }), rimRed: new LineMaterial({ color: COL.red, linewidth: 2.5 }),
  };
  M.crackWall = inkBlockMaterial(M.scribble.uniforms.map.value, 1);

  // ---------- the world around the course ----------
  const skyRoot = new THREE.Group(); scene.add(skyRoot);
  const skyTex = canvasTex(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    [0, 0.3, 0.5, 0.56, 1].forEach((k, i) => gr.addColorStop(k, LOOK.sky[i]));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; skyRoot.add(sky);
  // ink blooms spreading slowly across the sky
  const blooms = [];
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bloomTex(i + 1), fog: false, depthWrite: false, transparent: true, opacity: 0.28 }));
    const a = i / 9 * Math.PI * 2 + 0.3, d = 700;
    sp.position.set(Math.sin(a) * d, 150 + (i * 53) % 180, Math.cos(a) * d);
    const k = 260 + (i * 71) % 200; sp.scale.set(k, k, 1); sp.renderOrder = -9;
    sp.userData = { k, ph: i * 1.3 };
    skyRoot.add(sp); blooms.push(sp);
  }
  [[620, 170, 200, 0.6, 3], [500, 140, 175, 1, 7]].forEach(([rad, ht, tone, dens, seedM], k) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, ht, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: skylineTex(seedM * 7919, tone, dens), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.position.y = ht / 2 - 75 + k * 4; m.rotation.y = k * 1.7; m.renderOrder = -8 + k; skyRoot.add(m);
  });
  const mists = [];
  const mistMats = [0, 1, 2].map(i => new THREE.SpriteMaterial({ map: mistTex(i + 1), fog: false, transparent: true, depthWrite: false }));
  for (let i = 0; i < 30; i++) {
    const s = new THREE.Sprite(mistMats[i % 3]);
    const side = i % 2 ? 1 : -1;
    s.position.set(side * (60 + (i * 37) % 170), -14 + (i * 23) % 50, 40 - i * 20);
    const k = 60 + (i * 13) % 60; s.scale.set(k, k / 4, 1);
    s.userData = { base: s.position.clone(), ph: i * 1.7 };
    scene.add(s); mists.push(s);
  }
  // the city around the course (towers, neon, traffic, hologram): see city.js
  // (GRASSLINE grows a forest there instead; Concrete Jungle packs the towers in tighter)
  const city = LOOK.world === 'forest' ? createForest(scene, { fogNear: 70, fogFar: 560 }) : createCity(scene, { fogNear: 70, fogFar: 560, dense: LOOK.world === 'concrete' });

  // the bottomless pit: a sea of mist with slow ink swirls
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, fogColor: { value: new THREE.Color(COL.fog) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time; uniform vec3 fogColor; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        vec2 p = vW.xz * 0.03;
        float n = noise(p + vec2(time * 0.02, 0.0)) + 0.5 * noise(p * 2.7 - vec2(0.0, time * 0.04));
        float swirl = sin(n * 9.0 + time * 0.4);
        vec3 c = mix(vec3(${LOOK.sea[0].join(', ')}), vec3(${LOOK.sea[1].join(', ')}), smoothstep(0.3, 1.1, n * 0.8));
        c = mix(c, vec3(${LOOK.sea[2].join(', ')}), smoothstep(0.92, 0.995, swirl) * 0.5);
        c = mix(c, fogColor, smoothstep(100.0, 600.0, length(cameraPosition.xz - vW.xz)));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -45; scene.add(sea);

  // the exit label uses a web font: redraw once it has loaded
  let gateOpenMat = null, gateShutMat = null;
  document.fonts?.load('600 64px "Oxanium"', 'EXIT LOCKED').then(() => { gateOpenMat?.map.userData.redraw(); gateShutMat?.map.userData.redraw(); }).catch(() => {});

  // ---------- the level ----------
  const rubble = createRubble(scene, M.scribble.uniforms.map.value, { side: COL.side, dark: COL.under, ink: COL.ink });
  let lastSync = null;
  let level = null;
  const dyn = new THREE.Group(); scene.add(dyn);
  const blockViews = [], enemyViews = new Map(), anchorViews = new Map(), projPool = [];
  let gate = null, shadow = null, gateStyle = null, gateFx = null, gateDims = null, lastState = null, gateOn = false;

  function clear() {
    for (const o of [...dyn.children]) { dyn.remove(o); o.traverse(x => x.geometry && x.geometry.dispose()); }
    for (const v of blockViews) v.lines.geometry.dispose();
    rubble.clear();
    blockViews.length = 0; enemyViews.clear(); anchorViews.clear(); projPool.length = 0;
  }

  function build(world) {
    clear(); level = world.level;
    world.blocks.forEach(b => {
      if (b.kind === 'kill' || b.kind === 'barrier' || b.ramp) return;   // a ramp's slices are drawn as one slope, below
      const sz = [0, 1, 2].map(k => b.max[k] - b.min[k]);
      const geo = new THREE.BoxGeometry(...sz);
      geo.setAttribute('aTop', new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count).fill(b.max[1]), 1));
      const mesh = new THREE.Mesh(geo, b.kind === 'scribble' ? M.scribble : b.kind === 'crack' ? M.crackWall : M.block);
      mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      const lines = new LineSegments2(inkEdges(b.min, b.max), M.line);
      dyn.add(mesh, lines);
      blockViews.push({ b, mesh, lines, c0: mesh.position.clone() });
    });
    for (const r of level.ramps || []) { const { mesh, lines } = rampMesh(r, M); dyn.add(mesh, lines); }
    city.clearFor?.(world.blocks);
    world.enemies.forEach(e => {
      const g = makeEnemy(e.type, M); dyn.add(g); enemyViews.set(e.id, g);
      // Cadence: the whole body says which button: red to slash, blue to deflect
      if (world.level.cadence) { const tinted = e.type === 'floater' ? M.inkDeflect : M.inkSlash; g.traverse(o => { if (o.material === M.liquid) o.material = tinted; }); }
      if (e.bonus) {   // optional bonus target: a pale gold double ring you can read from far away
        const body = g.getObjectByName('body');
        for (const [r, tilt] of [[1.25, 0.2], [1.5, -0.5]]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 72), M.bonus); ring.rotation.x = Math.PI / 2 + tilt; ring.name = 'bonusRing'; body.add(ring);
        }
      }
    });
    world.anchors.forEach(a => {
      // a grapple point: a black ring with a red core ring inside
      const g = new THREE.Group(); g.position.set(a.pos.x, a.pos.y, a.pos.z);
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 12, 48), M.solid));
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.03, 8, 48), M.glow); inner.name = 'inner'; g.add(inner);
      dyn.add(g); anchorViews.set(a.id, g);
    });
    // every gate the same: as wide as its box is across your way in, and turned so EXIT faces you
    const GF = gateFrame(level.gate), gw = GF.width, gh = GF.height;
    gate = new THREE.Group(); gate.position.set(...GF.centre); gate.rotation.y = GF.angle;
    for (const sx of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.6, gh + 1.6, 1.0), M.solid);
      slab.position.set(sx * (gw / 2 + 0.3), (gh + 1.6) / 2, 0); gate.add(slab);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(gw + 1.8, 0.6, 1.0), M.solid); lintel.position.y = gh + 1.9; gate.add(lintel);
    gateOpenMat = gateOpenMat || new THREE.MeshBasicMaterial({ map: gateTex('EXIT', true), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    gateShutMat = gateShutMat || new THREE.MeshBasicMaterial({ map: gateTex('LOCKED', false), transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh + 1.6), gateShutMat);
    field.name = 'field'; field.position.y = (gh + 1.6) / 2; gate.add(field);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.06, 0.2), M.glow); sill.name = 'sill'; sill.position.y = 0.03; gate.add(sill);
    dyn.add(gate); gateDims = [gw, gh]; applyGateStyle();
    gateOn = gate.visible = !level.survival && !level.inkstorm;   // survival is endless: no exit to reach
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
      // a thrown glob of ink, not a bolt: a wobbling blob with a red rim, and drops trailing off behind it
      const g = new THREE.Group();
      const glob = new THREE.Group(); glob.name = 'glob'; g.add(glob);
      glob.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 3), M.liquid));
      glob.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 2), M.outline));
      for (const [z, r, x, y] of [[-0.45, 0.13, 0.05, 0.04], [-0.75, 0.09, -0.06, -0.03], [-1.0, 0.06, 0.03, 0.06]]) {
        const d = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), M.liquid); d.position.set(x, y, z); g.add(d);
      }
      // a watcher's bolt: a bright red spear head and a long glowing streak behind it (hidden for ink globs)
      const spear = new THREE.Group(); spear.name = 'spear'; spear.visible = false; g.add(spear);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 10).rotateX(Math.PI / 2), M.glow); head.position.z = 0.3; spear.add(head);
      const headO = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.3, 10).rotateX(Math.PI / 2), M.outline); headO.position.z = 0.3; spear.add(headO);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), M.glow); spear.add(core);
      const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.01, 7, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, -3.5), M.glow); streak.name = 'streak'; spear.add(streak);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 32), M.glow); halo.name = 'boltHalo'; spear.add(halo);
      dyn.add(g); projPool.push(g);
    }
    return projPool[i];
  }

  const look = new THREE.Vector3();
  function sync(world, t) {
    tickInk(t);
    const pp = renderPos(world);
    const sdt = lastSync === null ? 0 : Math.max(0, Math.min(0.05, t - lastSync)); lastSync = t;
    for (const v of blockViews) {
      const vis = !v.b.broken; v.mesh.visible = vis; v.lines.visible = vis;
      if (v.b.crack > 0 && !v.b.broken) {
        if (!v.home0) v.home0 = v.mesh.position.clone();
        const k = 1 - v.b.crack / 2.5, j = 0.03 + k * 0.09;
        v.mesh.position.set(v.home0.x + Math.sin(t * 61) * j, v.home0.y - k * 0.25 + Math.sin(t * 47) * j * 0.5, v.home0.z + Math.cos(t * 57) * j);
        v.lines.position.copy(v.mesh.position).sub(v.c0);
      } else if (v.home0 && !v.b.move) { v.mesh.position.copy(v.home0); v.lines.position.copy(v.mesh.position).sub(v.c0); v.home0 = null; }
      if (v.b.move) {   // a moving platform: follow it
        v.mesh.position.set((v.b.min[0] + v.b.max[0]) / 2, (v.b.min[1] + v.b.max[1]) / 2, (v.b.min[2] + v.b.max[2]) / 2);
        v.lines.position.copy(v.mesh.position).sub(v.c0);
      }
      if (v.b.broken && !v.wasBroken) {   // break apart, don't just vanish
        const floorAt = (x, y, z) => groundBelow({ x, y: y + 0.85, z }, world.blocks);
        if (v.b.kind === 'crack') {
          const pv = world.player.body.vel, hl = Math.hypot(pv.x, pv.z) || 1;
          rubble.smash(v.b, { x: pp.x, y: pp.y, z: pp.z }, { x: pv.x / hl, z: pv.z / hl }, floorAt, hl);
        } else rubble.shatter(v.b, { x: pp.x, z: pp.z }, floorAt);
      }
      if (!v.b.broken && v.wasBroken) rubble.clear();                             // restart: floors are whole again
      v.wasBroken = !!v.b.broken;
    }
    rubble.update(sdt);
    for (const e of world.enemies) {
      const g = enemyViews.get(e.id); if (!g) continue;
      if (!e.alive) { g.visible = false; continue; }
      g.visible = true;
      g.position.set(e.pos.x, e.pos.y, e.pos.z);
      g.rotation.y = e.type === 'shield' ? e.facing : Math.atan2(pp.x - e.pos.x, pp.z - e.pos.z);
      const body = g.getObjectByName('body'), orbit = g.getObjectByName('orbit');
      // a slow breathing pulse, and a hover
      const br = Math.sin(t * 2.4 + e.pos.z * 0.3);
      body.scale.setScalar(1 + br * 0.025);
      if (e.type === 'blot') body.position.y = br * 0.06;
      orbit.rotation.y = t * 1.6 + e.pos.z;
      if (e.bonus) body.children.forEach(c => { if (c.name === 'bonusRing') c.rotation.z = t * (c.geometry.parameters.radius > 1.3 ? -1.1 : 0.8); });
      if (e.type === 'carapace') {
        g.rotation.y = 0;   // it doesn't turn to watch you
        const halo = body.getObjectByName('crownHalo'), k = (t * 1.2 + e.pos.x * 0.1) % 1;
        halo.scale.setScalar(0.7 + k * 1.1); halo.visible = k < 0.85;
      }
      if (e.type === 'mite') { body.rotation.x = t * 3 + e.pos.x; body.rotation.z = t * 2.2; if (e.stun > 0) body.rotation.x = Math.PI; }
      g.scale.setScalar(e.small ? 0.65 : 1);
      if (e.type === 'charger') {
        const core = body.getObjectByName('core');
        body.position.set(0, 0, 0); body.rotation.set(e.stun > 0 ? Math.PI : 0, 0, 0); body.scale.set(1, 1, 1);
        if (e.cs === 'wind') { body.position.x = Math.sin(t * 70) * 0.07; body.position.y = Math.sin(t * 53) * 0.04; core.scale.setScalar(1 + (1 - Math.max(0, e.ct) / 0.8) * 1.8); }
        else core.scale.setScalar(e.cs === 'charge' ? 2.4 : 1);
        if (e.cs === 'charge' && e.dir) { g.rotation.y = Math.atan2(e.dir.x, e.dir.z); body.scale.set(0.85, 0.85, 1.35); }
        if (e.cs === 'tired') { body.rotation.x = 0.35; body.position.y = -0.15; }
        if (e.cs === 'walk' || !e.cs) for (const c of body.children) if (c.name === 'leg') c.rotation.x = Math.sin(t * 12 + c.position.z * 6 + c.position.x * 3) * 0.6;
      }
      if (e.type === 'splitter') {
        const k = Math.sin(t * 3 + e.pos.x);
        body.getObjectByName('seam').rotation.x = t * 2; body.scale.set(1 + k * 0.06, 1 - k * 0.05, 1);
        for (const c of body.children) if (c.name === 'lobe') c.position.y = Math.sin(t * 4 + c.position.x * 5) * 0.06;
        if (e.stun > 0) body.rotation.x = Math.PI; else body.rotation.x = 0;
      }
      if (e.type === 'hunter') {
        const d = Math.hypot(pp.x - e.pos.x, pp.y - e.pos.y, pp.z - e.pos.z), flare = d < 8 ? 1 : 0;
        body.lookAt(look.set(pp.x, pp.y, pp.z)); body.rotation.z = Math.sin(t * 5) * 0.3;
        body.getObjectByName('finL').rotation.z = -0.2 - flare * 0.6; body.getObjectByName('finR').rotation.z = 0.2 + flare * 0.6;
        body.getObjectByName('tail').scale.setScalar(1 + flare * 0.8 + Math.sin(t * 30) * 0.15);
      }
      if (e.type === 'watcher') {
        // it watches you always; as it locks on, the red ring closes on the pupil and the lids narrow
        const aim = body.getObjectByName('aim'), k = Math.max(0, e.charge) / HAZARD.watchCharge;
        look.set(pp.x, pp.y, pp.z); aim.lookAt(look);
        aim.getObjectByName('lock').scale.setScalar(k > 0 ? 1.6 - k * 1.1 : 0.001);
        aim.getObjectByName('core').scale.setScalar(e.charge < 0 ? 0.6 : 1 + k * 1.8);
        aim.getObjectByName('lidT').rotation.x = -0.15 - k * 0.5; aim.getObjectByName('lidB').rotation.x = Math.PI + 0.15 + k * 0.5;
        body.position.x = k > 0.6 ? Math.sin(t * 90) * 0.02 : 0;
        const sight = aim.getObjectByName('sight'), dist = Math.hypot(pp.x - e.pos.x, pp.y - e.pos.y - 0.55, pp.z - e.pos.z);
        sight.visible = k > 0;
        if (k > 0) { const th = 0.02 + k * k * 0.05 + (k > 0.75 ? Math.abs(Math.sin(t * 40)) * 0.02 : 0); sight.scale.set(th, th, Math.max(0.1, dist - 3.5)); sight.position.z = 0.5; }   // it stops short of you
      }
      if (e.type === 'drummer') {
        g.rotation.y = 0;
        const hit = Math.max(0, 1 - e.beat / 0.18), wind = Math.max(0, (e.beat - (HAZARD.drumPeriod - 0.35)) / 0.35);
        body.getObjectByName('malletL').rotation.x = -wind * 1.1 + hit * 0.5; body.getObjectByName('malletR').rotation.x = -wind * 1.1 + hit * 0.5;
        body.getObjectByName('skin').scale.setScalar(1 - hit * 0.12);
        for (let i = 0; i < 3; i++) {
          const ring = g.getObjectByName('wave' + i), w = e.waves[i];
          ring.visible = !!w && w.r > 0.3; if (w) ring.scale.setScalar(Math.max(0.3, w.r));
        }
      }
      if (e.type === 'scribbler' || e.type === 'mirror' || e.type === 'spitter') {
        const aim = body.getObjectByName('aim');
        look.set(pp.x, pp.y + 0.4, pp.z); aim.lookAt(look);
        const charge = e.type === 'mirror' ? (e.doomed ? 0 : e.burstLeft > 0 ? 1 : Math.min(1, e.fireT / (e.fired ? TUNE.mirrorRest : TUNE.mirrorFirst)))
          : Math.min(1, e.fireT / (e.type === 'spitter' ? 2.4 : TUNE.scribblerPeriod));
        aim.getObjectByName('core').scale.setScalar(0.4 + charge * charge * 1.3);
      }
    }
    const tgt = world.player.anchor;
    for (const a of world.anchors) {
      const g = anchorViews.get(a.id); g.rotation.y = Math.sin(t * 0.9) * 0.5;
      g.getObjectByName('inner').rotation.z = t * 2;
      g.scale.setScalar(tgt && tgt.id === a.id ? 1.2 + Math.sin(t * 12) * 0.05 : 1);
    }
    world.projectiles.forEach((p, i) => {
      const m = projMesh(i); m.visible = true; m.position.set(p.pos.x, p.pos.y, p.pos.z);
      // the drops trail behind along its flight; a returned shot is a bigger glob heading back at its shooter
      m.lookAt(m.position.x + p.vel.x, m.position.y + p.vel.y, m.position.z + p.vel.z);
      const spear = m.getObjectByName('spear'); spear.visible = !!p.heavy;
      for (const c of m.children) if (c !== spear) c.visible = !p.heavy;
      m.scale.setScalar(p.heavy ? 1 : p.reflected ? 1.35 : 1);
      if (p.heavy) { const hl = m.getObjectByName('boltHalo'); hl.rotation.z = t * 9; hl.scale.setScalar(1 + Math.sin(t * 30) * 0.25); }
      const glob = m.getObjectByName('glob'), wob = Math.sin(t * 22 + i);
      glob.rotation.set(t * 5 + i, t * 3, 0); glob.scale.set(1 + wob * 0.12, 1 - wob * 0.1, 1 + wob * 0.06);
    });
    for (let i = world.projectiles.length; i < projPool.length; i++) projPool[i].visible = false;
    if (gate) {
      gate.getObjectByName('field').material = world.gateOpen ? gateOpenMat : gateShutMat;
      gate.getObjectByName('sill').visible = world.gateOpen;
      if (gateFx) {   // the gate style plays as you cross, and resets on a restart
        if (world.state === 'finished' && lastState !== 'finished') gateFx.finish(world);
        if (world.state === 'ready' && lastState !== 'ready') gateFx.reset();
        gateFx.update(sdt);
      }
      if (world.state === 'ready' && lastState !== 'ready') gate.visible = gateOn;   // back after a finisher hid it
      lastState = world.state;
    }
    for (const c of mists) { const u = c.userData; c.position.set(u.base.x + Math.sin(t * 0.05 + u.ph) * 6, u.base.y + Math.sin(t * 0.3 + u.ph) * 0.6, u.base.z); }
    for (const b of blooms) { const u = b.userData; b.material.rotation = t * 0.01 + u.ph; b.scale.setScalar(u.k * (1 + 0.04 * Math.sin(t * 0.1 + u.ph))); }
    skyRoot.position.set(pp.x, 0, pp.z);
    city.update(camera.position, t);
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
  /** draws the world, then (if given) the first-person hands on top */
  function render(overlay) {
    post.render(scene, camera);
    if (overlay) { renderer.clearDepth(); renderer.render(overlay.scene, overlay.camera); }
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    M.line.resolution.set(w, h); M.rimInk.resolution.set(w, h); M.rimRed.resolution.set(w, h);
    city.resize(h);
  }
  resize();
  addEventListener('resize', resize);

  /** the gate style (cosmetics.js gate slot, or null); applies to the gate now and every gate built after */
  function setGateStyle(id) {
    if (id === gateStyle) return; gateStyle = id;
    applyGateStyle();
  }
  function applyGateStyle() {
    if (!gate || !gateDims) return;
    for (const c of [...gate.children]) if (c.userData.style) gate.remove(c);
    const before = new Set(gate.children); gateFx = addGateStyle(gate, gateStyle, ...gateDims);
    for (const c of gate.children) if (!before.has(c)) c.userData.style = true;
    lastState = null;
  }
  /** play (or reset) the gate style without finishing a run: for the items preview */
  /** a Mythic finisher plays ahead of you while you stand in the gate: the gate (frame and curtain) clears out of its way until the next run */
  function hideGate(on) { if (gate) gate.visible = gateOn && !on; }
  function previewGate(play, time = 0) { if (!gateFx) return; if (play) gateFx.finish({ result: { time } }); else gateFx.reset(); }
  return { renderer, scene, camera, M, build, sync, resize, setQuality, render, post, setGateStyle, previewGate, hideGate, get gateStamp() { return gateFx?.stampText || null; } };
}
