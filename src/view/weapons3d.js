import { LOOK } from '../theme.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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
    // the hands keep the theme's ink even where the enemies take a brighter colour to stand out
    ink: makeInkMaterial({ rim: 0.35, tint: (LOOK.hand ?? LOOK.enemy).tint, rimColor: (LOOK.hand ?? LOOK.enemy).rim }),
    steel: makeInkMaterial({ rim: 0.55, tint: 0x141312, rimColor: (LOOK.hand ?? LOOK.enemy).rim }),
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
const rbox = (w, h, d, r = 0.01) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));

/**
 * A closed ink fist, knuckles forward (-z), back of the hand up (+y), the wrist behind (+z). sx: 1 right, -1 left
 * (the thumb goes on the inside). Used bare (fists) and under the claws.
 */
export function buildFist(M, sx = 1) {
  const g = new THREE.Group(), add = (geo, x, y, z, mat = M.ink) => { const m = mesh(geo, mat, x, y, z); g.add(m); return m; };
  add(rbox(0.084, 0.034, 0.07, 0.012), 0, 0.012, 0.012);                       // back of the hand
  add(rbox(0.08, 0.036, 0.056, 0.014), 0, -0.02, 0.016);                        // palm
  for (let i = 0; i < 4; i++) {
    const x = sx * (-0.03 + i * 0.02), k = i === 3 ? 0.86 : 1;                 // index on the thumb side, little finger smallest
    add(new THREE.SphereGeometry(0.0135 * k, 10, 8), x, 0.015, -0.024);        // knuckle
    add(rbox(0.018 * k, 0.024, 0.03, 0.007), x, 0.004, -0.036);                // first joint, forward
    add(rbox(0.018 * k, 0.03, 0.02, 0.007), x, -0.019, -0.045);                // folded down: the flat front of the fist
  }
  add(new THREE.SphereGeometry(0.017, 10, 8), -sx * 0.042, -0.02, -0.006);    // the thumb's root
  add(new THREE.CapsuleGeometry(0.0115, 0.034, 4, 8).rotateZ(Math.PI / 2), -sx * 0.014, -0.034, -0.05);   // thumb across the front
  add(new THREE.CylinderGeometry(0.028, 0.031, 0.06, 12).rotateX(Math.PI / 2), 0, -0.006, 0.065);         // wrist
  return g;
}

/**
 * An ink hand closed round a grip that runs along z through the origin: fingers wrapped round it, knuckles toward
 * the edge (+y, a hammer grip, so a cut lands like a punch), the back of the hand on +x, the wrist below (-y).
 * Built as a right hand; mirror it (scale.x = -1) for the left.
 */
export function buildGripHand(M, r = GRIP_R) {
  const g = new THREE.Group(), add = (geo, x, y, z) => { const m = mesh(geo, M.ink, x, y, z); g.add(m); return m; };
  const d = r - GRIP_R, s = (r + 0.011) / 0.027, hinges = [];   // a thicker grip opens the fingers and moves the palm out with it
  for (let i = 0; i < 4; i++) {
    const z = -0.03 + i * 0.02, k = i === 3 ? 0.92 : 1;
    // finger, knuckle round the front to the palm: the inside of the curl sits just on the grip, never in it
    const R = r + 0.0005 + 0.0105 * k, f = add(new THREE.TorusGeometry(R, 0.0105 * k, 8, 18, Math.PI * 1.3), 0, 0, z); f.rotation.z = 0.55;
    hinges.push({ m: f, k: [R * Math.cos(0.55), R * Math.sin(0.55)], a0: 0.55, open: -1.35 });   // opens about its knuckle
    add(new THREE.SphereGeometry(0.0125 * k, 10, 8), 0.024 * s, 0.022 * s, z);   // knuckle
  }
  add(rbox(0.022, 0.064, 0.082, 0.009), 0.031 + d, -0.006, 0.002);             // back of the hand
  add(rbox(0.032, 0.03, 0.074, 0.012), 0.006, -0.032 - d, 0.006);              // heel of the palm
  const th = add(new THREE.TorusGeometry(r + 0.0105, 0.011, 8, 16, Math.PI * 0.7), 0, 0, -0.049); th.rotation.z = Math.PI * 1.05;   // thumb over the front
  hinges.push({ m: th, k: [(r + 0.0105) * Math.cos(Math.PI * 1.75), (r + 0.0105) * Math.sin(Math.PI * 1.75)], a0: Math.PI * 1.05, open: 0.9 });
  g.userData.hinges = hinges;
  add(new THREE.CylinderGeometry(0.026, 0.03, 0.05, 12), 0.012, -0.058 - d, 0.008);   // wrist
  return g;
}
/** loosen a gripping hand: 0 closed round the grip, 1 fingers and thumb swung open (to let a weapon twirl) */
export function openGrip(hand, a) {
  for (const h of hand.userData.hinges || []) {
    const t = h.open * a, c = Math.cos(t), s = Math.sin(t), x = -h.k[0], y = -h.k[1];
    h.m.position.x = h.k[0] + x * c - y * s; h.m.position.y = h.k[1] + x * s + y * c; h.m.rotation.z = h.a0 + t;
  }
}
/** the grip radius the hand is modelled round; each weapon says its own (gripR) and the hand opens to fit */
export const GRIP_R = 0.016;
// The hand covers its grip from z = -FIST_FRONT (the thumb over the front) to z = FIST_BACK (the heel of the palm),
// in the hand's frame: nothing but the grip itself may be inside that stretch, or it shows through the fingers.
export const FIST_FRONT = 0.062, FIST_BACK = 0.045;

// the angular ink guard at the wrist that most of them grow out of
// (z: where it sits along the weapon; it is kept short so it stays clear of the fingers behind it)
const guard = (M, z) => { const g = mesh(new THREE.OctahedronGeometry(0.05, 0), M.ink, 0, 0, z); g.scale.set(0.9, 1.1, 0.62); return g; };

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
    G.add(guard(M, -0.012));
    G.add(mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.14, 10).rotateX(Math.PI / 2), M.ink, 0, 0, 0.085));   // the handle the fist closes on
    G.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), M.accent, 0, 0, 0.175));   // pommel
    return { tip: L, base: 0.12, offset: -0.09, gripR: 0.016 };
  },
  claws(G, M, sx) {
    // three long talons fanned slightly, off a knuckle plate in the accent
    const L = 0.46, s = new THREE.Shape();
    s.moveTo(0, -0.012); s.quadraticCurveTo(L * 0.6, -0.016, L, 0.05);   // the back curls up into the point
    s.quadraticCurveTo(L * 0.7, 0.03, 0, 0.014); s.closePath();
    const geo = slab(s, 0.006, 12), edge = new THREE.QuadraticBezierCurve(V2(L, 0.05), V2(L * 0.7, 0.03), V2(0.04, 0.015)).getPoints(10);
    const talons = [];
    for (const [x, yaw] of [[-0.022, 0.05], [0, 0], [0.022, -0.05]]) {
      const t = new THREE.Group(); t.position.set(x, 0.012, -0.03); t.rotation.y = yaw; talons.push(t);
      t.add(new THREE.Mesh(geo, M.steel));
      for (const m of edgeStrip(edge, 0.008, 0.0065)) { m.material = M.pale; t.add(m); }
      G.add(t);
    }
    G.add(mesh(rbox(0.09, 0.012, 0.05, 0.005), M.accent, 0, 0.032, -0.004));   // the plate over the back of the hand
    G.add(buildFist(M, sx));
    return { tip: L + 0.04, base: 0.1, talons, fist: true };
  },
  scythe(G, M) {
    // a short haft, then a crescent hooking up and back toward you, edge on the inside of the curve
    const H = 0.44;
    G.add(mesh(new THREE.CylinderGeometry(0.014, 0.017, H + 0.085, 10).rotateX(Math.PI / 2), M.ink, 0, 0, -H / 2 + 0.0425));
    G.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), M.ink, 0, 0, 0.085));   // the end of the haft, behind the hand
    const s = new THREE.Shape();
    s.moveTo(H - 0.02, -0.02); s.lineTo(H + 0.04, -0.01);
    s.quadraticCurveTo(H + 0.06, 0.2, H - 0.26, 0.3);       // the back of the crescent
    s.quadraticCurveTo(H - 0.02, 0.17, H - 0.02, 0.03);     // the inner, honed curve
    s.closePath();
    const blade = new THREE.Mesh(slab(s, 0.01, 16), M.steel); G.add(blade);
    const edge = new THREE.QuadraticBezierCurve(V2(H - 0.26, 0.3), V2(H - 0.02, 0.17), V2(H - 0.02, 0.03)).getPoints(12);
    for (const m of edgeStrip(edge, 0.012)) { m.material = M.pale; G.add(m); }
    G.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 12).rotateX(Math.PI / 2), M.accent, 0, 0, -H + 0.02));   // the collar
    G.add(guard(M, -0.09));
    return { tip: H + 0.03, base: 0.18, tipY: 0.12, gripR: 0.0165 };
  },
  karambit(G, M) {
    // a small hooked claw: a short curved handle with a finger ring at its end, and a blade that bends like a
    // talon toward the edge side, honed along the inside of the curve
    const hs = new THREE.Shape();
    hs.moveTo(-0.09, -0.014); hs.quadraticCurveTo(-0.02, -0.02, 0.03, -0.012); hs.lineTo(0.03, 0.013);
    hs.quadraticCurveTo(-0.02, 0.006, -0.09, 0.011); hs.closePath();
    G.add(new THREE.Mesh(slab(hs, 0.018, 10), M.ink));                                         // the handle
    const ring = mesh(new THREE.TorusGeometry(0.019, 0.0055, 8, 24), M.accent, 0, -0.002, 0.113); ring.rotation.y = Math.PI / 2; G.add(ring);
    const s = new THREE.Shape();
    s.moveTo(0.028, -0.013); s.quadraticCurveTo(0.12, -0.022, 0.16, 0.06);   // the spine sweeps round into the point
    s.quadraticCurveTo(0.1, 0.008, 0.03, 0.013); s.closePath();               // the edge on the inside of the hook
    G.add(new THREE.Mesh(slab(s, 0.006, 16), M.steel));
    const edge = new THREE.QuadraticBezierCurve(V2(0.16, 0.06), V2(0.1, 0.008), V2(0.035, 0.012)).getPoints(12);
    for (const m of edgeStrip(edge, 0.007, 0.0045)) { m.material = M.pale; G.add(m); }
    return { tip: 0.16, base: 0.05, tipY: 0.06, pivot: [0, -0.002, 0.113], offset: -0.035, gripR: 0.022 };
  },
  lightblade(G, M) {
    // a ribbed hilt, and a blade that is nothing but light in the accent colour, with a soft haze round it
    const L = 0.86, E = -0.135;   // E: the emitter, just ahead of the fingers
    G.add(mesh(new THREE.CylinderGeometry(0.019, 0.02, 0.2, 14).rotateX(Math.PI / 2), M.steel, 0, 0, -0.035));
    for (const z of [-0.08, -0.105, 0.06]) G.add(mesh(new THREE.TorusGeometry(0.02, 0.004, 6, 18), M.ink, 0, 0, z));   // ribs either side of the hand
    G.add(mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.03, 14).rotateX(Math.PI / 2), M.ink, 0, 0, E));   // the emitter
    const core = mesh(new THREE.CapsuleGeometry(0.018, L, 6, 12).rotateX(Math.PI / 2), M.glow, 0, 0, E - 0.01 - L / 2); G.add(core);
    const haze = mesh(new THREE.CapsuleGeometry(0.042, L + 0.02, 6, 14).rotateX(Math.PI / 2), M.haze, 0, 0, core.position.z); haze.renderOrder = 2; G.add(haze);
    return { tip: -E + 0.01 + L, base: 0.2, glow: true, pivot: [0, 0, -0.02], gripR: 0.0205 };
  },
  kunai(G, M) {
    // a wrapped grip with a ring at the end and a leaf blade, honed both sides
    G.add(mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.12, 10).rotateX(Math.PI / 2), M.ink, 0, 0, 0.01));
    for (let i = 0; i < 3; i++) G.add(mesh(new THREE.TorusGeometry(0.0145, 0.0035, 6, 16), M.accent, 0, 0, 0.045 - i * 0.032));   // flush, under the fingers
    const ring = mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 22), M.ink, 0, 0, 0.095); ring.rotation.y = Math.PI / 2; G.add(ring);
    const L = 0.4, s = new THREE.Shape();
    s.moveTo(0.05, 0); s.quadraticCurveTo(0.14, -0.05, L, 0); s.quadraticCurveTo(0.14, 0.05, 0.05, 0); s.closePath();
    G.add(new THREE.Mesh(slab(s, 0.008, 12), M.steel));
    G.add(mesh(new THREE.BoxGeometry(0.004, 0.004, L - 0.1), M.pale, 0.006, 0, -(L + 0.05) / 2));   // the ridge
    G.add(mesh(new THREE.BoxGeometry(0.004, 0.004, L - 0.1), M.pale, -0.006, 0, -(L + 0.05) / 2));
    return { tip: L, base: 0.08, pivot: [0, 0, -0.1], offset: -0.02, gripR: 0.018 };
  },
  fists(G, M, sx) {
    // a closed ink fist, knuckles forward, wrapped across them and round the wrist in the accent
    G.add(buildFist(M, sx));
    G.add(mesh(rbox(0.088, 0.01, 0.026, 0.004), M.accent, 0, 0.03, -0.006));
    G.add(mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 20), M.accent, 0, -0.006, 0.05));
    return { tip: 0.07, base: 0.0, fist: true };
  },
  mace(G, M) {
    const TAU7 = Math.PI * 2 / 7;
    // a short ink haft with an accent band under a flanged iron head and a spike on top
    const H = 0.32;
    G.add(mesh(new THREE.CylinderGeometry(0.017, 0.02, H + 0.13, 12).rotateX(Math.PI / 2), M.ink, 0, 0, -H / 2 + 0.065));
    G.add(mesh(new THREE.SphereGeometry(0.024, 12, 8), M.ink, 0, 0, 0.135));                                     // pommel
    for (const z of [0.108, -0.075]) G.add(mesh(new THREE.TorusGeometry(0.02, 0.005, 6, 16), M.accent, 0, 0, z));   // grip wraps, either side of the hand
    G.add(mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.03, 12).rotateX(Math.PI / 2), M.accent, 0, 0, -H + 0.02));   // the band
    const head = new THREE.Group(); head.position.z = -H - 0.08; G.add(head);
    head.add(mesh(new THREE.SphereGeometry(0.068, 18, 14), M.steel));
    for (let i = 0; i < 7; i++) {   // flanges round the head, each with a pale honed rim
      const a = i * TAU7, f = new THREE.Mesh(rbox(0.016, 0.075, 0.15, 0.006), M.steel);
      f.position.set(Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0); f.rotation.z = a + Math.PI / 2; head.add(f);
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.13), M.pale); e.position.set(Math.cos(a) * 0.112, Math.sin(a) * 0.112, 0); e.rotation.z = a + Math.PI / 2; head.add(e);
    }
    head.add(mesh(new THREE.ConeGeometry(0.024, 0.09, 12).rotateX(-Math.PI / 2), M.steel, 0, 0, -0.11));   // the spike
    head.add(mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 24), M.accent, 0, 0, 0.07));                     // an accent collar under it
    return { tip: H + 0.2, base: H - 0.02, offset: -0.04, pivot: [0, 0, -0.05], gripR: 0.0195 };
  },
  bat(G, M) {
    // a heavy wooden bat, ink-dark, tapering from a fat barrel to a thin handle with a knob, accent tape on the grip
    const L = 0.74, pts = [];
    for (let i = 0; i <= 24; i++) {   // thin handle, a long smooth swell, a fat barrel and a rounded end
      const t = i / 24, s = Math.min(1, Math.max(0, (t - 0.22) / 0.55)), sw = s * s * (3 - 2 * s);
      const end = t > 0.94 ? Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1;
      pts.push(V2(Math.max(0.004, (0.016 + sw * 0.036) * end), t * L));
    }
    const body = new THREE.LatheGeometry(pts, 18).rotateX(-Math.PI / 2);
    G.add(mesh(body, M.ink, 0, 0, 0.08));
    G.add(mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.016, 16).rotateX(Math.PI / 2), M.ink, 0, 0, 0.09));   // the knob
    for (let i = 0; i < 5; i++) G.add(mesh(new THREE.TorusGeometry(0.0155, 0.003, 6, 16), M.accent, 0, 0, 0.06 - i * 0.022));   // grip tape, flush under the fingers
    G.add(mesh(new THREE.CylinderGeometry(0.0475, 0.047, 0.05, 20, 1, true).rotateX(Math.PI / 2), M.pale, 0, 0, -0.5));     // a pale label stripe
    return { tip: L - 0.08, base: 0.42, offset: -0.02, pivot: [0, 0, -0.12], gripR: 0.0185 };
  },
};

/**
 * Build weapon `id` into a fresh group. Returns { group, tip, base, glow }: tip and base are Object3Ds inside the
 * group at the two ends of the swing's smear; glow is true for a weapon whose smear is the accent colour.
 */
export function buildWeapon(id, M, sx = 1) {
  const group = new THREE.Group(), f = BUILD[id] || BUILD.blade, o = f(group, M, sx);
  const tip = new THREE.Object3D(); tip.position.set(0, o.tipY ?? 0, -o.tip); group.add(tip);
  const base = new THREE.Object3D(); base.position.set(0, 0.02, -o.base); group.add(base);
  const offset = new THREE.Vector3(0, 0, o.offset || 0); group.position.copy(offset);
  // pivot: what an inspect spins it about; talons: the claws' blades, to slide in and out; fist: it is its own hand
  return { group, tip, base, glow: !!o.glow, gripR: o.gripR ?? 0.016, offset, pivot: new THREE.Vector3(...(o.pivot || [0, 0, 0])), talons: o.talons || [], fist: !!o.fist };
}
