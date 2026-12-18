import * as THREE from 'three';
import { COL } from './scene.js';

// Local space: +z forward, +y up, origin = body center (feet at y = -0.9).
const R = 0.055, UP = new THREE.Vector3(0, 1, 0);
const THIGH = 0.46, SHIN = 0.46, UARM = 0.32, FARM = 0.32;
const lerp = (a, b, k) => a + (b - a) * k;

function seg(mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 8), mat);
  const cap = new THREE.SphereGeometry(R, 8, 6);
  const c1 = new THREE.Mesh(cap, mat); c1.position.y = 0.5;
  const c2 = new THREE.Mesh(cap, mat); c2.position.y = -0.5;
  m.add(c1, c2);
  return m;
}
const tmp = new THREE.Vector3(), q = new THREE.Quaternion();
function place(m, a, b) {
  tmp.subVectors(b, a); const L = tmp.length() || 1e-4;
  m.position.addVectors(a, b).multiplyScalar(0.5);
  q.setFromUnitVectors(UP, tmp.multiplyScalar(1 / L)); m.quaternion.copy(q);
  m.scale.set(1, L, 1);
  // keep end caps round despite the y-scale
  for (const c of m.children) c.scale.set(1, 1 / L, 1);
}
/** a limb hanging from `root`, swung by `swing` (forward +) and bent by `bend` at the middle joint. */
function limb(root, side, swing, bend, l1, l2, bendDir) {
  const mid = new THREE.Vector3(root.x + side, root.y - Math.cos(swing) * l1, root.z + Math.sin(swing) * l1);
  const a2 = swing + bend * bendDir;
  const end = new THREE.Vector3(mid.x, mid.y - Math.cos(a2) * l2, mid.z + Math.sin(a2) * l2);
  return [mid, end];
}

export function createStickman() {
  const group = new THREE.Group();
  const rig = new THREE.Group(); group.add(rig);
  const ink = new THREE.MeshBasicMaterial({ color: COL.ink });
  const parts = {};
  for (const k of ['spine', 'thighL', 'shinL', 'thighR', 'shinR', 'uarmL', 'farmL', 'uarmR', 'farmR']) { parts[k] = seg(ink); rig.add(parts[k]); }
  const head = new THREE.Group();
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), new THREE.MeshBasicMaterial({ color: COL.white })));
  const outline = new THREE.Mesh(new THREE.SphereGeometry(0.205, 18, 12), new THREE.MeshBasicMaterial({ color: COL.ink, side: THREE.BackSide }));
  head.add(outline);
  rig.add(head);
  // the dash-strike smear: a black crescent in front of the body
  const smear = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 24, 1, -0.2, Math.PI * 1.1),
    new THREE.MeshBasicMaterial({ color: COL.ink, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  smear.position.set(0, 0.25, 0.6); smear.rotation.set(0, Math.PI / 2, 0); smear.visible = false;
  group.add(smear);

  let phase = 0, squash = 0, lean = 0;
  const st = { thighL: 0, thighR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, elbL: 0, elbR: 0, lean: 0, armSide: 0.12 };

  function pose(p, t, dt) {
    const b = p.body, sp = Math.hypot(b.vel.x, b.vel.z);
    group.position.set(b.pos.x, b.pos.y, b.pos.z);
    // turn smoothly toward facing
    let d = p.facing - group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    group.rotation.y += d * Math.min(1, dt * 18);

    const target = { ...st };
    let mode = 'idle';
    if (p.lunge) mode = 'lunge'; else if (p.dash) mode = 'dash'; else if (p.slamming) mode = 'slam';
    else if (p.grapple) mode = 'grapple'; else if (!b.onGround) mode = 'air'; else if (sp > 0.6) mode = 'run';

    if (mode === 'run') {
      phase += sp * dt * 1.05;
      const s = Math.sin(phase), k = Math.min(1, sp / 10);
      Object.assign(target, {
        thighL: s * 0.95 * k, thighR: -s * 0.95 * k,
        kneeL: (0.25 + Math.max(0, -Math.cos(phase)) * 1.3) * k, kneeR: (0.25 + Math.max(0, Math.cos(phase)) * 1.3) * k,
        armL: -s * 0.9 * k, armR: s * 0.9 * k, elbL: 1.3, elbR: 1.3, lean: 0.12 + 0.22 * k, armSide: 0.1,
      });
    } else if (mode === 'idle') {
      const br = Math.sin(t * 2.2) * 0.04;
      Object.assign(target, { thighL: 0.05, thighR: -0.05, kneeL: 0.08, kneeR: 0.08, armL: 0.12 + br, armR: -0.08 - br, elbL: 0.3, elbR: 0.3, lean: 0.02, armSide: 0.12 });
    } else if (mode === 'air') {
      const up = b.vel.y > 0;
      Object.assign(target, { thighL: up ? 0.9 : 0.4, thighR: up ? -0.2 : -0.5, kneeL: 1.4, kneeR: up ? 0.5 : 1.0, armL: -1.9, armR: 1.0, elbL: 0.4, elbR: 0.9, lean: 0.15, armSide: 0.22 });
    } else if (mode === 'lunge') {
      Object.assign(target, { thighL: -0.7, thighR: -1.1, kneeL: 0.3, kneeR: 0.5, armL: -0.8, armR: 1.6, elbL: 1.0, elbR: 0, lean: 0.95, armSide: 0.18 });
    } else if (mode === 'dash') {
      Object.assign(target, { thighL: -1.2, thighR: -1.5, kneeL: 0.2, kneeR: 0.4, armL: -1.3, armR: -1.5, elbL: 0.2, elbR: 0.3, lean: 1.25, armSide: 0.1 });
    } else if (mode === 'slam') {
      Object.assign(target, { thighL: 1.6, thighR: 1.5, kneeL: 2.3, kneeR: 2.2, armL: -2.8, armR: -2.8, elbL: 0.2, elbR: 0.2, lean: 0.35, armSide: 0.2 });
    } else if (mode === 'grapple') {
      Object.assign(target, { thighL: 0.6, thighR: -0.4, kneeL: 1.0, kneeR: 0.6, armL: 2.6, armR: -0.6, elbL: 0, elbR: 0.8, lean: 0.4, armSide: 0.15 });
    }
    const k = Math.min(1, dt * (mode === 'run' || mode === 'idle' ? 14 : 22));
    for (const key in st) st[key] = lerp(st[key], target[key], k);
    lean = st.lean;

    // build joints
    const hip = new THREE.Vector3(0, 0.02, 0);
    const neck = new THREE.Vector3(0, hip.y + Math.cos(lean) * 0.58, Math.sin(lean) * 0.58);
    place(parts.spine, hip, neck);
    head.position.set(0, neck.y + Math.cos(lean) * 0.22, neck.z + Math.sin(lean) * 0.22);
    const [kL, fL] = limb(hip, 0.11, st.thighL, st.kneeL, THIGH, SHIN, -1);
    const [kR, fR] = limb(hip, -0.11, st.thighR, st.kneeR, THIGH, SHIN, -1);
    place(parts.thighL, new THREE.Vector3(0.11, hip.y, hip.z), kL); place(parts.shinL, kL, fL);
    place(parts.thighR, new THREE.Vector3(-0.11, hip.y, hip.z), kR); place(parts.shinR, kR, fR);
    const sh = new THREE.Vector3(0, neck.y - 0.06, neck.z - 0.02);
    const [eL, hL] = limb(sh, st.armSide, st.armL, st.elbL, UARM, FARM, 1);
    const [eR, hR] = limb(sh, -st.armSide, st.armR, st.elbR, UARM, FARM, 1);
    place(parts.uarmL, sh, eL); place(parts.farmL, eL, hL);
    place(parts.uarmR, sh, eR); place(parts.farmR, eR, hR);

    // squash & stretch
    squash = Math.max(0, squash - dt * 5);
    const stretch = mode === 'dash' ? 1.25 : 1;
    rig.scale.set(1 + squash * 0.35, 1 - squash * 0.4, stretch);
    rig.position.y = -squash * 0.3;
    smear.visible = mode === 'lunge';
    if (smear.visible) smear.rotation.z = t * 30;
  }

  return { group, pose, land: (amt = 0.6) => { squash = Math.max(squash, amt); } };
}
