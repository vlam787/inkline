import * as THREE from 'three';
import { makeInkMaterial } from './inkmat.js';

// The player's arms: lean ink forearms that end in long single-edged blades. Strikes wind a blade up
// while you lunge and swing it through on the hit, picking a different cut each time (sweep, diagonal,
// rising cut, backhand, thrust, or both blades crossing). Each blade leaves a short smear behind its edge.
// Drawn in their own scene on top of the world so they never clip into walls.
// Camera space: +x right, +y up, -z forward.
const SHOULDER = { L: new THREE.Vector3(-0.5, -0.9, 0.2), R: new THREE.Vector3(0.5, -0.9, 0.2) };
const FOREARM = 0.42;
const BLADE_LEN = 0.78, TRAIL_N = 14, TRAIL_LIFE = 0.13;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// poses for the RIGHT arm: wrist position, where the tip points, which way the edge faces
const P = {
  rest: { p: V(0.34, -0.32, -0.6), tip: V(0.06, 0.32, -1), edge: V(-0.4, 1, 0.3) },
  run: { p: V(0.3, -0.34, -0.48), tip: V(0.15, -0.35, 1), edge: V(0, -1, 0) },     // blade swept back while sprinting
  dash: { p: V(0.4, -0.38, -0.32), tip: V(0.5, -0.2, 1), edge: V(1, 0, 0) },
  slamUp: { p: V(0.22, 0.12, -0.45), tip: V(-0.1, 1, -0.2), edge: V(0, 0, -1) },
};
// cuts: [from, to]; each a pose; swung in ~0.13 s
const CUTS = {
  sweep: [{ p: V(0.5, -0.08, -0.42), tip: V(0.9, 0.1, -0.5), edge: V(-0.4, 0, -1) }, { p: V(-0.3, -0.16, -0.55), tip: V(-0.9, -0.05, -0.45), edge: V(-0.3, 0, 1) }],
  diagonal: [{ p: V(0.42, 0.14, -0.42), tip: V(0.5, 0.85, -0.3), edge: V(-0.5, -0.4, -0.7) }, { p: V(-0.22, -0.36, -0.5), tip: V(-0.6, -0.7, -0.4), edge: V(-0.4, -0.6, 0.6) }],
  rising: [{ p: V(0.2, -0.46, -0.38), tip: V(0.3, -0.6, -0.75), edge: V(0, 0.6, -0.8) }, { p: V(0.02, 0.18, -0.52), tip: V(-0.1, 0.95, -0.3), edge: V(0, 0.3, 1) }],
  backhand: [{ p: V(-0.2, -0.05, -0.4), tip: V(-0.9, 0.2, -0.4), edge: V(1, 0, -0.5) }, { p: V(0.5, -0.2, -0.5), tip: V(0.9, -0.1, -0.3), edge: V(0.3, 0, 1) }],
  thrust: [{ p: V(0.28, -0.24, -0.25), tip: V(-0.05, 0.05, -1), edge: V(0, 1, 0) }, { p: V(0.08, -0.12, -0.95), tip: V(-0.1, 0.02, -1), edge: V(0, 1, 0) }],
};
const SINGLE = ['sweep', 'diagonal', 'rising', 'backhand', 'thrust'];

const mirror = pose => ({ p: V(-pose.p.x, pose.p.y, pose.p.z), tip: V(-pose.tip.x, pose.tip.y, pose.tip.z), edge: V(-pose.edge.x, pose.edge.y, pose.edge.z) });
const m4 = new THREE.Matrix4(), tx = new THREE.Vector3(), ty = new THREE.Vector3(), tz = new THREE.Vector3();
/** the quaternion that points the blade's tip (local -z) along `tip` with its edge (local +y) toward `edge` */
function quatOf(pose, out = new THREE.Quaternion()) {
  tz.copy(pose.tip).normalize().negate();
  ty.copy(pose.edge).addScaledVector(tz, -pose.edge.dot(tz)).normalize();
  tx.crossVectors(ty, tz);
  return out.setFromRotationMatrix(m4.makeBasis(tx, ty, tz));
}

function bladeGeometry() {
  // in XY: x along the blade, y across it (edge on +y). Extruded thin, then turned so x runs along -z.
  const s = new THREE.Shape();
  s.moveTo(0, -0.022);
  s.lineTo(BLADE_LEN * 0.78, -0.02);
  s.quadraticCurveTo(BLADE_LEN * 0.94, -0.012, BLADE_LEN, 0.03);           // the spine sweeps up into the point
  s.quadraticCurveTo(BLADE_LEN * 0.8, 0.07, BLADE_LEN * 0.45, 0.055);      // a slightly bellied edge
  s.lineTo(0, 0.04); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -0.005).rotateY(Math.PI / 2);
  return g;
}
function edgeGeometry() {
  // a thin pale bevel along the cutting edge
  const c = new THREE.QuadraticBezierCurve(new THREE.Vector2(BLADE_LEN, 0.03), new THREE.Vector2(BLADE_LEN * 0.8, 0.07), new THREE.Vector2(BLADE_LEN * 0.45, 0.055));
  const pts = [...c.getPoints(12), new THREE.Vector2(0.05, 0.041)];
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y); for (const p of pts) s.lineTo(p.x, p.y);
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i].x - 0.004, pts[i].y - 0.011 * Math.min(1, i / 3 + 0.2));
  const g = new THREE.ShapeGeometry(s); g.rotateY(Math.PI / 2);
  return g;
}

export function createViewmodel() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  const ink = makeInkMaterial({ rim: 0.35 });
  const steel = makeInkMaterial({ rim: 0.55, tint: 0x141312 });
  const pale = new THREE.MeshBasicMaterial({ color: 0xf3efe6, side: THREE.DoubleSide });
  const red = new THREE.MeshBasicMaterial({ color: 0xe0301e });
  const bladeGeo = bladeGeometry(), edgeGeo = edgeGeometry();

  const arms = {};
  for (const side of ['L', 'R']) {
    const hand = new THREE.Group();
    hand.add(new THREE.Mesh(bladeGeo, steel));
    const e1 = new THREE.Mesh(edgeGeo, pale); e1.position.x = 0.0095; hand.add(e1);
    const e2 = new THREE.Mesh(edgeGeo, pale); e2.position.x = -0.0095; hand.add(e2);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, BLADE_LEN * 0.6), red); fuller.position.set(0, 0.008, -BLADE_LEN * 0.33); hand.add(fuller);
    // the wrist: an angular ink guard the blade grows out of
    const guard = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), ink); guard.scale.set(0.9, 1.1, 1.6); guard.position.z = 0.03; hand.add(guard);
    const tip = new THREE.Object3D(); tip.position.z = -BLADE_LEN; hand.add(tip);
    const base = new THREE.Object3D(); base.position.set(0, 0.02, -0.12); hand.add(base);
    scene.add(hand);
    // the forearm: stretched each frame between the shoulder and the wrist
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 1, 10, 1).translate(0, 0.5, 0), ink); scene.add(arm);
    // the smear behind the edge
    const pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 4), idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    tg.setIndex(idx);
    const smear = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    smear.frustumCulled = false; smear.renderOrder = -1; scene.add(smear);
    arms[side] = {
      hand, arm, tip, base, smear, hist: [],
      pos: (side === 'R' ? P.rest : mirror(P.rest)).p.clone(), vel: new THREE.Vector3(), quat: quatOf(side === 'R' ? P.rest : mirror(P.rest)),
      cut: null, cutT: 0, windup: false, red: false,
    };
  }

  let nextSide = 'R', lastCut = '', fling = 0, runK = 0, airK = 0;
  const qx = new THREE.Quaternion(), qz = new THREE.Quaternion(), AX = V(1, 0, 0), AZ = V(0, 0, 1);
  const pick = () => { const opts = SINGLE.filter(c => c !== lastCut); lastCut = opts[Math.floor(Math.random() * opts.length)]; return lastCut; };
  const side = (s, pose) => s === 'R' ? pose : mirror(pose);
  const other = s => s === 'R' ? 'L' : 'R';
  /** set up a cut on one arm: held wound-up during a lunge, or swung straight away */
  function ready(s, name, swingNow, red = false) { const A = arms[s]; A.cut = name; A.windup = !swingNow; A.cutT = 0; A.red = red; }

  const sway = { x: new THREE.Vector3(), v: new THREE.Vector3() };
  const tmp = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), qT = new THREE.Quaternion();
  const ease = u => 1 - Math.pow(1 - u, 3);
  let lastYaw = null, lastPitch = 0;

  function springTo(A, target, dt, k, c) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) {
      A.vel.addScaledVector(A.vel, -c * h).addScaledVector(tmp.copy(target).sub(A.pos), k * h);
      A.pos.addScaledVector(A.vel, h);
    }
  }

  return {
    scene, camera,
    onEvent(e) {
      if (e.type === 'strike') { ready(nextSide, pick(), false); nextSide = other(nextSide); }
      if (e.type === 'kill' || e.type === 'whiff') {
        const red = e.type === 'kill';
        if (e.via === 'dash' || (red && Math.random() < 0.25)) {
          // both blades cross through
          const n = Math.random() < 0.5 ? 'sweep' : 'diagonal';
          ready('R', n, true, red); ready('L', n, true, red);
        } else {
          const s = ['R', 'L'].find(k => arms[k].windup) || nextSide;
          if (!arms[s].windup) nextSide = other(s);
          ready(s, arms[s].cut || pick(), true, red);
        }
      }
      if (e.type === 'pierce') { ready(nextSide, 'thrust', true, true); nextSide = other(nextSide); }
      if (e.type === 'deflectSwing') { ready('R', 'diagonal', true, false); }   // a quick guard swipe
      if (e.type === 'parry') { ready('L', 'sweep', true, false); }
      if (e.type === 'slamLand') { ready('R', 'diagonal', true); ready('L', 'diagonal', true); }
      if (e.type === 'jump' || e.type === 'airJump') fling = e.type === 'airJump' ? 1 : 0.5;
      if (e.type === 'land' || e.type === 'slamLand') for (const A of Object.values(arms)) A.vel.y -= e.type === 'land' ? 1.6 : 3;
    },
    reset() { lastYaw = null; fling = 0; for (const A of Object.values(arms)) { A.cut = null; A.windup = false; A.hist.length = 0; } },
    update(world, mainCam, yaw, pitch, dt, t, look) {
      const p = world.player;
      if (lastYaw === null) { lastYaw = yaw; lastPitch = pitch; }
      let dy = yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const dp = pitch - lastPitch; lastYaw = yaw; lastPitch = pitch;
      sway.v.x += dy * 5; sway.v.y -= dp * 5;
      { const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
        for (let i = 0; i < n; i++) { sway.v.addScaledVector(sway.v, -14 * h).addScaledVector(sway.x, -120 * h); sway.x.addScaledVector(sway.v, h); } }
      fling = Math.max(0, fling - dt * 3);
      const ph = look.bobPhase, k = look.speedK;
      // how much of a running stride to show: by ground speed, independent of the head-bob setting
      const hs = Math.hypot(p.body.vel.x, p.body.vel.z), grounded = p.body.onGround && !p.dash && !p.slamming;
      runK += ((grounded ? Math.min(1, hs / 11) : 0) - runK) * Math.min(1, dt * 8);
      airK += ((!p.body.onGround && !p.dash && !p.slamming && !p.grapple ? 1 : 0) - airK) * Math.min(1, dt * 6);

      for (const s of ['L', 'R']) {
        const A = arms[s], sx = s === 'R' ? 1 : -1;
        let pose = side(s, p.dash ? P.dash : p.slamming ? P.slamUp : k > 0.55 && p.body.onGround ? P.run : P.rest);
        if (A.cut && A.windup) pose = side(s, CUTS[A.cut][0]);
        let swung = false;
        if (A.cut && !A.windup) {
          A.cutT += dt;
          const D = 0.13, u = Math.min(1, A.cutT / D), [from, to] = CUTS[A.cut].map(x => side(s, x));
          const e = ease(u);
          A.pos.lerpVectors(from.p, to.p, e); A.pos.z -= Math.sin(Math.PI * e) * 0.12;   // arc out in front
          A.vel.set(0, 0, 0);
          quatOf(from, q0); quatOf(to, q1); A.quat.slerpQuaternions(q0, q1, e);
          swung = true;
          if (A.cutT > D + 0.09) A.cut = null;     // hold the follow-through a moment, then recover
        }
        if (!swung) {
          const target = pose.p.clone();
          quatOf(pose, qT);
          if (!A.cut) {
            // running stride: arms pump in opposition; the forward arm lifts and comes in, the blade tips up;
            // the back arm drops and swings out, the blade tips back. Strides lengthen with speed.
            const sw = Math.sin(ph + (s === 'R' ? 0 : Math.PI)), up = Math.max(0, sw), str = runK * (0.8 + 0.4 * k);
            target.z -= sw * 0.14 * str;
            target.y += (up * 0.09 - 0.03 + Math.abs(Math.cos(ph)) * 0.025) * str;
            target.x -= sx * (up * 0.07 - (1 - up) * 0.03) * str;
            qx.setFromAxisAngle(AX, sw * 0.5 * str); qz.setFromAxisAngle(AZ, sx * sw * 0.18 * str);
            qT.premultiply(qx).premultiply(qz);
            // in the air: arms lift and spread for balance, blades angled out
            target.y += airK * 0.06; target.x += sx * airK * 0.07; target.z += airK * 0.04;
            qz.setFromAxisAngle(AZ, -sx * airK * 0.35); qT.premultiply(qz);
            target.y += fling * 0.15; target.x += sx * fling * 0.08;
          }
          target.add(sway.x);
          springTo(A, target, dt, A.cut ? 700 : 320, A.cut ? 38 : 24);
          A.quat.slerp(qT, Math.min(1, dt * (A.cut ? 30 : 16)));
        }
        A.hand.position.copy(A.pos); A.hand.quaternion.copy(A.quat);
        // a short forearm reaching back from the wrist toward the shoulder (never past the eye)
        const d = tmp.copy(A.pos).sub(SHOULDER[s]).normalize();
        A.arm.position.copy(A.pos).addScaledVector(d, -FOREARM); A.arm.scale.set(1, FOREARM + 0.02, 1);
        A.arm.quaternion.setFromUnitVectors(V(0, 1, 0), d);

        // the smear: recent edge positions, fading fast; only drawn when the blade moves quickly
        A.hand.updateMatrixWorld();
        const tp = A.tip.getWorldPosition(new THREE.Vector3()), bp = A.base.getWorldPosition(new THREE.Vector3());
        A.hist.unshift({ tp, bp, age: 0 });
        for (let i = 1; i < A.hist.length; i++) A.hist[i].age += dt;
        while (A.hist.length > TRAIL_N || (A.hist.length && A.hist[A.hist.length - 1].age > TRAIL_LIFE)) A.hist.pop();
        const pa = A.smear.geometry.attributes.position, ca = A.smear.geometry.attributes.color;
        const fast = A.hist.length > 1 && A.hist[0].tp.distanceTo(A.hist[1].tp) / Math.max(dt, 1e-3) > 2.5;
        const [r, g, b] = A.red ? [0.88, 0.19, 0.12] : [0.05, 0.05, 0.05];
        for (let i = 0; i < TRAIL_N; i++) {
          const h = A.hist[Math.min(i, A.hist.length - 1)];
          pa.setXYZ(i * 2, h.tp.x, h.tp.y, h.tp.z); pa.setXYZ(i * 2 + 1, h.bp.x, h.bp.y, h.bp.z);
          const a = (i < A.hist.length && (fast || A.cut) ? 1 - h.age / TRAIL_LIFE : 0) * (1 - i / TRAIL_N);
          ca.setXYZW(i * 2, r, g, b, a * 0.85); ca.setXYZW(i * 2 + 1, 0.05, 0.05, 0.05, a * 0.1);
        }
        pa.needsUpdate = true; ca.needsUpdate = true;
      }
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };
}
