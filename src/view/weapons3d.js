import * as THREE from 'three';
import { makeInkMaterial } from './inkmat.js';
import { accent } from '../accent.js';

// The seven things a hand can hold, as meshes. Each is built in the hand's frame: the wrist at the origin, the
// business end along -z, the cutting edge toward +y; so every one swings with the same cuts. Each carries a small
// part in the accent colour (the Light Blade's whole blade is the accent). `tip` and `base` mark the two ends of
// the smear the swing leaves behind.

export const BLADE_LEN = 0.78;

/** the shared materials: the accent ones are plain colours, so the accent repaint (by matching colour) finds them */
export function weaponMaterials() {
  return {
    ink: makeInkMaterial({ rim: 0.35 }),
    steel: makeInkMaterial({ rim: 0.55, tint: 0x141312 }),
    pale: new THREE.MeshBasicMaterial({ color: 0xf3efe6, side: THREE.DoubleSide }),
    accent: new THREE.MeshBasicMaterial({ color: accent.num }),
    glow: new THREE.MeshBasicMaterial({ color: accent.num, toneMapped: false }),
    haze: new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  };
}

// extrude a flat XY outline (x along the weapon, y toward the edge) thin, then turn it so x runs along -z
function slab(shape, depth = 0.01, curve = 10) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1, curveSegments: curve });
  return g.translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
}
// a thin pale strip along a curve of the outline (the honed edge), on both faces
function edgeStrip(points, w = 0.011, x = 0.0095) {
  const s = new THREE.Shape();
  s.moveTo(points[0].x, points[0].y); for (const p of points) s.lineTo(p.x, p.y);
  for (let i = points.length - 1; i >= 0; i--) s.lineTo(points[i].x - 0.004, points[i].y - w * Math.min(1, i / 3 + 0.2));
  const g = new THREE.ShapeGeometry(s).rotateY(Math.PI / 2);
  return [x, -x].map(px => { const m = new THREE.Mesh(g, null); m.position.x = px; return m; });
}
const V2 = (x, y) => new THREE.Vector2(x, y);
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
// the angular ink guard at the wrist that most of them grow out of
const guard = M => { const g = mesh(new THREE.OctahedronGeometry(0.05, 0), M.ink, 0, 0, 0.03); g.scale.set(0.9, 1.1, 1.6); return g; };

const BUILD = {
  blade(G, M) {
    const L = BLADE_LEN, s = new THREE.Shape();
    s.moveTo(0, -0.022); s.lineTo(L * 0.78, -0.02);
    s.quadraticCurveTo(L * 0.94, -0.012, L, 0.03);
    s.quadraticCurveTo(L * 0.8, 0.07, L * 0.45, 0.055);
    s.lineTo(0, 0.04); s.closePath();
    G.add(new THREE.Mesh(slab(s), M.steel));
    const edge = new THREE.QuadraticBezierCurve(V2(L, 0.03), V2(L * 0.8, 0.07), V2(L * 0.45, 0.055)).getPoints(12);
    for (const m of edgeStrip([...edge, V2(0.05, 0.041)])) { m.material = M.pale; G.add(m); }
    G.add(mesh(new THREE.BoxGeometry(0.012, 0.006, L * 0.6), M.accent, 0, 0.008, -L * 0.33));   // the accent fuller
    G.add(guard(M));
    return { tip: L, base: 0.12 };
  },
  claws(G, M) {
    // three long talons fanned slightly, off a knuckle plate in the accent
    const L = 0.46, s = new THREE.Shape();
    s.moveTo(0, -0.012); s.quadraticCurveTo(L * 0.6, -0.016, L, 0.05);   // the back curls up into the point
    s.quadraticCurveTo(L * 0.7, 0.03, 0, 0.014); s.closePath();
    const geo = slab(s, 0.006, 12), edge = new THREE.QuadraticBezierCurve(V2(L, 0.05), V2(L * 0.7, 0.03), V2(0.04, 0.015)).getPoints(10);
    for (const [x, yaw] of [[-0.038, 0.07], [0, 0], [0.038, -0.07]]) {
      const t = new THREE.Group(); t.position.set(x, 0, -0.04); t.rotation.y = yaw;
      t.add(new THREE.Mesh(geo, M.steel));
      for (const m of edgeStrip(edge, 0.008, 0.0065)) { m.material = M.pale; t.add(m); }
      G.add(t);
    }
    G.add(mesh(new THREE.BoxGeometry(0.12, 0.045, 0.035), M.accent, 0, 0.004, -0.035));
    G.add(mesh(new THREE.BoxGeometry(0.1, 0.06, 0.07), M.ink, 0, 0, 0.01));
    return { tip: L + 0.04, base: 0.1 };
  },
  scythe(G, M) {
    // a short haft, then a crescent hooking up and back toward you, edge on the inside of the curve
    const H = 0.44;
    G.add(mesh(new THREE.CylinderGeometry(0.014, 0.017, H + 0.06, 10).rotateX(Math.PI / 2), M.ink, 0, 0, -H / 2 + 0.03));
    const s = new THREE.Shape();
    s.moveTo(H - 0.02, -0.02); s.lineTo(H + 0.04, -0.01);
    s.quadraticCurveTo(H + 0.06, 0.2, H - 0.26, 0.3);       // the back of the crescent
    s.quadraticCurveTo(H - 0.02, 0.17, H - 0.02, 0.03);     // the inner, honed curve
    s.closePath();
    const blade = new THREE.Mesh(slab(s, 0.01, 16), M.steel); G.add(blade);
    const edge = new THREE.QuadraticBezierCurve(V2(H - 0.26, 0.3), V2(H - 0.02, 0.17), V2(H - 0.02, 0.03)).getPoints(12);
    for (const m of edgeStrip(edge, 0.012)) { m.material = M.pale; G.add(m); }
    G.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 12).rotateX(Math.PI / 2), M.accent, 0, 0, -H + 0.02));   // the collar
    G.add(guard(M));
    return { tip: H + 0.03, base: 0.18, tipY: 0.12 };
  },
  karambit(G, M) {
    // a short grip and a blade that hooks hard up toward the edge side, an accent ring at the pommel
    G.add(mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.13, 10).rotateX(Math.PI / 2), M.ink, 0, 0, -0.02));
    const s = new THREE.Shape();
    s.moveTo(0.05, -0.02); s.quadraticCurveTo(0.28, -0.03, 0.33, 0.13);   // the spine curls up
    s.quadraticCurveTo(0.24, 0.04, 0.05, 0.022); s.closePath();             // the inside is the edge
    G.add(new THREE.Mesh(slab(s, 0.009, 16), M.steel));
    const edge = new THREE.QuadraticBezierCurve(V2(0.33, 0.13), V2(0.24, 0.04), V2(0.07, 0.022)).getPoints(12);
    for (const m of edgeStrip(edge, 0.009)) { m.material = M.pale; G.add(m); }
    const ring = mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 24), M.accent, 0, -0.01, 0.075); ring.rotation.y = Math.PI / 2; G.add(ring);
    return { tip: 0.33, base: 0.08, tipY: 0.12 };
  },
  lightblade(G, M) {
    // a ribbed hilt, and a blade that is nothing but light in the accent colour, with a soft haze round it
    const HILT = 0.17, L = 0.86;
    G.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, HILT, 14).rotateX(Math.PI / 2), M.steel, 0, 0, -HILT / 2 + 0.05));
    for (let i = 0; i < 4; i++) G.add(mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 18), M.ink, 0, 0, 0.02 - i * 0.03));
    G.add(mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.03, 14).rotateX(Math.PI / 2), M.ink, 0, 0, -HILT + 0.05));   // the emitter
    const core = mesh(new THREE.CapsuleGeometry(0.018, L, 6, 12).rotateX(Math.PI / 2), M.glow, 0, 0, -HILT + 0.04 - L / 2); G.add(core);
    const haze = mesh(new THREE.CapsuleGeometry(0.042, L + 0.02, 6, 14).rotateX(Math.PI / 2), M.haze, 0, 0, core.position.z); haze.renderOrder = 2; G.add(haze);
    return { tip: HILT - 0.04 + L, base: 0.2, glow: true };
  },
  kunai(G, M) {
    // a wrapped grip with a ring at the end and a leaf blade, honed both sides
    G.add(mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.12, 10).rotateX(Math.PI / 2), M.ink, 0, 0, 0.01));
    for (let i = 0; i < 3; i++) G.add(mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 16), M.accent, 0, 0, 0.045 - i * 0.032));
    const ring = mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 22), M.ink, 0, 0, 0.095); ring.rotation.y = Math.PI / 2; G.add(ring);
    const L = 0.4, s = new THREE.Shape();
    s.moveTo(0.05, 0); s.quadraticCurveTo(0.14, -0.05, L, 0); s.quadraticCurveTo(0.14, 0.05, 0.05, 0); s.closePath();
    G.add(new THREE.Mesh(slab(s, 0.008, 12), M.steel));
    G.add(mesh(new THREE.BoxGeometry(0.004, 0.004, L - 0.1), M.pale, 0.006, 0, -(L + 0.05) / 2));   // the ridge
    G.add(mesh(new THREE.BoxGeometry(0.004, 0.004, L - 0.1), M.pale, -0.006, 0, -(L + 0.05) / 2));
    return { tip: L, base: 0.08 };
  },
  fists(G, M) {
    // a closed ink fist, knuckles forward, wrapped across them in the accent
    G.add(mesh(new THREE.BoxGeometry(0.085, 0.075, 0.09), M.ink, 0, 0, -0.02));
    for (let i = 0; i < 4; i++) G.add(mesh(new THREE.SphereGeometry(0.019, 10, 8), M.ink, -0.03 + i * 0.02, 0.012, -0.066));
    G.add(mesh(new THREE.BoxGeometry(0.092, 0.03, 0.05), M.accent, 0, -0.012, -0.03));
    const thumb = mesh(new THREE.CapsuleGeometry(0.014, 0.04, 4, 8).rotateZ(Math.PI / 2), M.ink, 0.01, -0.035, -0.05); G.add(thumb);
    return { tip: 0.09, base: 0.0 };
  },
};

/**
 * Build weapon `id` into a fresh group. Returns { group, tip, base, glow }: tip and base are Object3Ds inside the
 * group at the two ends of the swing's smear; glow is true for a weapon whose smear is the accent colour.
 */
export function buildWeapon(id, M) {
  const group = new THREE.Group(), f = BUILD[id] || BUILD.blade, o = f(group, M);
  const tip = new THREE.Object3D(); tip.position.set(0, o.tipY ?? 0, -o.tip); group.add(tip);
  const base = new THREE.Object3D(); base.position.set(0, 0.02, -o.base); group.add(base);
  return { group, tip, base, glow: !!o.glow };
}
