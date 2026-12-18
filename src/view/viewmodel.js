import * as THREE from 'three';
import { accent, hexToRgb, onAccent } from '../accent.js';
import { colourFor } from '../weapons.js';
import { buildWeapon, buildGripHand, weaponMaterials } from './weapons3d.js';
import { inspectPlan, sampleTrack } from './inspect.js';
import { WEAPON_DEFAULT } from '../weapons.js';
import { movesetOf } from '../movesets.js';

// The player's arms: lean ink forearms that end in whatever each hand holds (a blade by default; see weapons3d.js). Strikes wind a blade up
// while you lunge and swing it through on the hit, picking a different cut each time (sweep, diagonal,
// rising cut, backhand, thrust), the hands taking turns. Each blade leaves a short smear behind its edge.
// Drawn in their own scene on top of the world so they never clip into walls.
// Camera space: +x right, +y up, -z forward.
const SHOULDER = { L: new THREE.Vector3(-0.5, -0.9, 0.2), R: new THREE.Vector3(0.5, -0.9, 0.2) };
const FOREARM = 0.42;
// where the wrist is in a hand's frame, and which way the arm leaves it, for a gripping hand and for a fist
const wristGrip = new THREE.Vector3(0.012, -0.08, 0.01), backGrip = new THREE.Vector3(0.12, -1, 0.45);
const wristFist = new THREE.Vector3(0, -0.006, 0.09), backFist = new THREE.Vector3(0, -0.3, 1);
const UPV = new THREE.Vector3(0, 1, 0);
const TRAIL_N = 14, TRAIL_LIFE = 0.13;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// poses for the RIGHT arm: wrist position, where the tip points, which way the edge faces
const P = {
  rest: { p: V(0.29, -0.26, -0.55), tip: V(0.02, 0.36, -1), edge: V(-1, 0.35, 0.2) },   // edge (and any hook) turned in toward the middle
  run: { p: V(0.3, -0.34, -0.48), tip: V(0.15, -0.35, 1), edge: V(-1, -0.25, 0) },     // blade swept back while sprinting
  dash: { p: V(0.4, -0.38, -0.32), tip: V(0.5, -0.2, 1), edge: V(-1, 0, 0) },
  // diving into a Slam: hands up in front, each weapon flipped tip-down, ready to be driven into the ground
  slamUp: { p: V(0.2, 0.04, -0.48), tip: V(-0.12, -1, -0.3), edge: V(0, 0, -1) },
};
// cuts: [from, to]; each a pose; swung in ~0.13 s
const CUTS = {
  sweep: [{ p: V(0.5, -0.08, -0.42), tip: V(0.9, 0.1, -0.5), edge: V(-0.4, 0, -1) }, { p: V(-0.3, -0.16, -0.55), tip: V(-0.9, -0.05, -0.45), edge: V(-0.3, 0, 1) }],
  diagonal: [{ p: V(0.42, 0.14, -0.42), tip: V(0.5, 0.85, -0.3), edge: V(-0.5, -0.4, -0.7) }, { p: V(-0.22, -0.36, -0.5), tip: V(-0.6, -0.7, -0.4), edge: V(-0.4, -0.6, 0.6) }],
  rising: [{ p: V(0.2, -0.46, -0.38), tip: V(0.3, -0.6, -0.75), edge: V(0, 0.6, -0.8) }, { p: V(0.02, 0.18, -0.52), tip: V(-0.1, 0.95, -0.3), edge: V(0, 0.3, 1) }],
  backhand: [{ p: V(-0.2, -0.05, -0.4), tip: V(-0.9, 0.2, -0.4), edge: V(1, 0, -0.5) }, { p: V(0.5, -0.2, -0.5), tip: V(0.9, -0.1, -0.3), edge: V(0.3, 0, 1) }],
  thrust: [{ p: V(0.28, -0.24, -0.25), tip: V(-0.05, 0.05, -1), edge: V(0, 1, 0) }, { p: V(0.08, -0.12, -0.95), tip: V(-0.1, 0.02, -1), edge: V(0, 1, 0) }],
  // claws: steep raking slashes, top to bottom and back up
  rake: [{ p: V(0.42, 0.22, -0.38), tip: V(0.2, 1, -0.5), edge: V(-0.2, -0.6, -0.8) }, { p: V(-0.12, -0.42, -0.6), tip: V(-0.15, -0.6, -1), edge: V(-0.2, -0.8, 0.5) }],
  rakeUp: [{ p: V(0.1, -0.48, -0.42), tip: V(0.1, -0.8, -0.6), edge: V(0.2, 0.7, -0.7) }, { p: V(0.36, 0.2, -0.55), tip: V(0.4, 1, -0.4), edge: V(0.2, 0.5, 0.8) }],
  // scythe: a wide reaping sweep from behind the shoulder, and a chop down from overhead
  reap: [{ p: V(0.62, 0.06, -0.18), tip: V(0.6, 0.45, 0.6), edge: V(-1, 0, -0.2) }, { p: V(-0.48, -0.08, -0.52), tip: V(-0.85, 0.25, -0.55), edge: V(0.2, 0, 1) }],
  overhead: [{ p: V(0.3, 0.32, -0.25), tip: V(0.1, 0.6, 0.8), edge: V(0, 0.4, -1) }, { p: V(0.06, -0.4, -0.7), tip: V(0, -0.85, -0.5), edge: V(0, -0.5, 0.9) }],
  // karambit: a tight hooking circle and a short wrist flick
  hook: [{ p: V(0.26, -0.04, -0.44), tip: V(0.6, 0.6, -0.3), edge: V(-0.6, -0.5, -0.4) }, { p: V(0.0, -0.26, -0.56), tip: V(-0.5, -0.7, -0.4), edge: V(0.3, 0.5, 0.6) }],
  flick: [{ p: V(0.24, -0.2, -0.42), tip: V(0.7, -0.2, -0.6), edge: V(-0.2, 1, 0) }, { p: V(0.14, -0.12, -0.6), tip: V(-0.4, 0.3, -0.9), edge: V(0.3, 1, 0.3) }],
  // kunai: a straight stab low and fast
  stab: [{ p: V(0.3, -0.34, -0.22), tip: V(0.05, -0.05, -1), edge: V(0, 1, 0) }, { p: V(0.12, -0.2, -0.98), tip: V(0, -0.05, -1), edge: V(0, 1, 0) }],
  // light blade: a flowing figure through the full circle, high to low across you
  twirl: [{ p: V(0.5, 0.25, -0.3), tip: V(0.8, 0.6, 0.3), edge: V(-0.3, -0.6, -0.8) }, { p: V(-0.4, -0.2, -0.6), tip: V(-0.7, -0.7, -0.3), edge: V(0.6, -0.3, 0.8) }],
  // fists: knuckles forward, punched out
  jab: [{ p: V(0.3, -0.26, -0.32), tip: V(0, 0.05, -1), edge: V(0, 1, 0) }, { p: V(0.12, -0.14, -0.88), tip: V(0, 0.05, -1), edge: V(0, 1, 0) }],
  cross: [{ p: V(0.38, -0.22, -0.26), tip: V(-0.2, 0.05, -1), edge: V(0, 1, 0) }, { p: V(-0.04, -0.1, -0.86), tip: V(-0.15, 0.05, -1), edge: V(0, 1, 0) }],
  // mace: a big overhead smash; bat: a full swing round from behind the shoulder
  smash: [{ p: V(0.34, 0.36, -0.2), tip: V(0.1, 0.7, 0.7), edge: V(0, 0.5, -1) }, { p: V(0.04, -0.46, -0.72), tip: V(0, -0.9, -0.45), edge: V(0, -0.4, 1) }],
  homer: [{ p: V(0.55, -0.02, -0.2), tip: V(0.85, 0.35, 0.4), edge: V(-0.5, 0, -1) }, { p: V(-0.4, -0.1, -0.55), tip: V(-0.95, 0.15, -0.25), edge: V(-0.2, 0, 1) }],
  // the Slam landing: both weapons driven straight down into the ground
  plunge: [{ p: V(0.2, 0.06, -0.46), tip: V(-0.12, -1, -0.3), edge: V(0, 0, -1) }, { p: V(0.13, -0.42, -0.62), tip: V(-0.04, -1, -0.12), edge: V(0, 0, -1) }],
  uppercut: [{ p: V(0.26, -0.52, -0.4), tip: V(0, 0.2, -1), edge: V(0, 1, 0.2) }, { p: V(0.1, 0.06, -0.72), tip: V(0, 1, -0.3), edge: V(0, 0.2, 1) }],
};

const mirror = pose => ({ p: V(-pose.p.x, pose.p.y, pose.p.z), tip: V(-pose.tip.x, pose.tip.y, pose.tip.z), edge: V(-pose.edge.x, pose.edge.y, pose.edge.z) });
const m4 = new THREE.Matrix4(), tx = new THREE.Vector3(), ty = new THREE.Vector3(), tz = new THREE.Vector3();
/** the quaternion that points the blade's tip (local -z) along `tip` with its edge (local +y) toward `edge` */
function quatOf(pose, out = new THREE.Quaternion()) {
  tz.copy(pose.tip).normalize().negate();
  ty.copy(pose.edge).addScaledVector(tz, -pose.edge.dot(tz)).normalize();
  tx.crossVectors(ty, tz);
  return out.setFromRotationMatrix(m4.makeBasis(tx, ty, tz));
}

export function createViewmodel() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  const M = weaponMaterials(), ink = M.ink;
  // each hand's weapon has its own accent materials, so it can wear its own colour (or follow the game's accent)
  const MH = {}, own = { L: null, R: null };
  for (const s of ['L', 'R']) MH[s] = { ...M, accent: M.accent.clone(), glow: M.glow.clone(), haze: M.haze.clone() };
  const handHex = s => colourFor(own[s], accent.hex);
  const paintHand = s => { for (const k of ['accent', 'glow', 'haze']) MH[s][k].color.set(handHex(s)); };
  // after the game repaints its accent, put each hand back to its own colour
  onAccent(() => queueMicrotask(() => { paintHand('L'); paintHand('R'); }));

  const arms = {};
  for (const side of ['L', 'R']) {
    const hand = new THREE.Group();
    const W = buildWeapon(WEAPON_DEFAULT, MH[side], side === 'R' ? 1 : -1); hand.add(W.group);
    const grip = buildGripHand(M); if (side === 'L') grip.scale.x = -1; grip.visible = !W.fist; hand.add(grip);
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
      hand, grip, arm, weapon: W, tip: W.tip, base: W.base, smear, hist: [],
      pos: (side === 'R' ? P.rest : mirror(P.rest)).p.clone(), vel: new THREE.Vector3(), quat: quatOf(side === 'R' ? P.rest : mirror(P.rest)),
      cut: null, cutT: 0, windup: false, red: false, p0: new THREE.Vector3(), q0: new THREE.Quaternion(),   // where the hand was when the swing began
    };
  }

  let nextSide = 'R', lastGuard = 'R', fling = 0, runK = 0, airK = 0;
  const lastCut = { L: '', R: '' }, held = { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT };
  const qx = new THREE.Quaternion(), qz = new THREE.Quaternion(), AX = V(1, 0, 0), AZ = V(0, 0, 1);
  /** the next cut for hand s: one of its weapon's own cuts, never the same twice running */
  const pick = s => { const opts = movesetOf(held[s]).cuts.filter(c => c !== lastCut[s]); lastCut[s] = opts[Math.floor(Math.random() * opts.length)]; return lastCut[s]; };
  const setOf = s => movesetOf(held[s]);
  const side = (s, pose) => s === 'R' ? pose : mirror(pose);
  const other = s => s === 'R' ? 'L' : 'R';
  /** set up a cut on one arm: held wound-up during a lunge, or swung straight away */
  function ready(s, name, swingNow, red = false) { const A = arms[s]; A.cut = name; A.windup = !swingNow; A.cutT = 0; A.red = red; A.p0.copy(A.pos); A.q0.copy(A.quat); }

  const sway = { x: new THREE.Vector3(), v: new THREE.Vector3() };
  const tmp = new THREE.Vector3(), qT = new THREE.Quaternion();
  const tipV = new THREE.Vector3(), tipB = new THREE.Vector3(), edgeV = new THREE.Vector3(), mv = new THREE.Vector3(), swingPose = { tip: tipV, edge: edgeV };
  const ease = u => 1 - Math.pow(1 - u, 3);
  let lastYaw = null, lastPitch = 0;
  // inspect: a plan from inspect.js playing on both hands; cues are sounds the game plays on time
  let insp = null;
  const qS = new THREE.Quaternion(), qInv = new THREE.Quaternion(), lift = new THREE.Vector3(), UP = V(0, 1, 0);
  const poseOf = k => ({ p: V(...k.p), tip: V(...k.tip), edge: V(...k.edge) });
  /** spin the weapon about its pivot, lift it (a toss, straight up in view), slide claws in or out */
  function weaponXform(A, spin = 0, up = 0, ext = 1) {
    const W = A.weapon;
    qS.setFromAxisAngle(AX, spin); W.group.quaternion.copy(qS);
    W.group.position.copy(W.pivot).sub(tmp.copy(W.pivot).applyQuaternion(qS)).add(W.offset);
    if (up) { qInv.copy(A.quat).invert(); W.group.position.add(lift.copy(UP).multiplyScalar(up).applyQuaternion(qInv)); }
    for (const t of W.talons) t.scale.z = 0.08 + 0.92 * ext;
  }
  function stopInspect() { insp = null; for (const A of Object.values(arms)) weaponXform(A); }

  function springTo(A, target, dt, k, c) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) {
      A.vel.addScaledVector(A.vel, -c * h).addScaledVector(tmp.copy(target).sub(A.pos), k * h);
      A.pos.addScaledVector(A.vel, h);
    }
  }

  return {
    scene, camera,
    /** show off the weapons (the Inspect key); pressing it again while it plays does nothing */
    inspect() {
      if (insp) return;
      insp = { plan: inspectPlan(held.L, held.R), t: 0, ci: 0 };
      for (const A of Object.values(arms)) { A.cut = null; A.windup = false; A.p0.copy(A.pos); A.q0.copy(A.quat); }
    },
    get inspecting() { return !!insp; },
    /** fn(name): play a sound an inspect asks for */
    onCue: null,
    onEvent(e) {
      if (insp && ['strike', 'kill', 'whiff', 'pierce', 'deflectSwing', 'parry', 'dash', 'slam', 'death'].includes(e.type)) stopInspect();
      if (e.type === 'strike') { this.swingSide = nextSide; ready(nextSide, pick(nextSide), false); nextSide = other(nextSide); }
      if (e.type === 'kill' || e.type === 'whiff') {
        // hands take turns: the wound-up hand swings, otherwise the next one in turn, so both weapons get used
        const red = e.type === 'kill';
        const s = ['R', 'L'].find(k => arms[k].windup) || nextSide;
        if (!arms[s].windup) nextSide = other(s);
        ready(s, arms[s].cut || pick(s), true, red); this.swingSide = s;
      }
      if (e.type === 'pierce') { this.swingSide = nextSide; ready(nextSide, held[nextSide] === 'fists' ? 'cross' : held[nextSide] === 'scythe' ? 'overhead' : 'thrust', true, true); nextSide = other(nextSide); }
      if (e.type === 'deflectSwing') { const s = nextSide; nextSide = other(s); lastGuard = s; this.swingSide = s; ready(s, setOf(s).guard, true, false); }   // a quick guard swipe, hands in turn
      if (e.type === 'parry') { const s = other(lastGuard); ready(s, setOf(s).pair, true, false); }
      if (e.type === 'slamLand') { ready('R', 'plunge', true); ready('L', 'plunge', true); }   // both weapons into the ground
      if (e.type === 'jump' || e.type === 'airJump' || e.type === 'grappleJump') fling = e.type === 'jump' ? 0.5 : 1;
      if (e.type === 'land' || e.type === 'slamLand') for (const A of Object.values(arms)) A.vel.y -= e.type === 'land' ? 1.6 : 3;
    },
    /** put weapon id in hand 'L' or 'R' */
    setWeapon(s, id) {
      const A = arms[s]; A.hand.remove(A.weapon.group);
      if (insp) stopInspect();
      A.weapon = buildWeapon(id, MH[s], s === 'R' ? 1 : -1); A.hand.add(A.weapon.group); A.tip = A.weapon.tip; A.base = A.weapon.base; A.hist.length = 0;
      held[s] = id; lastCut[s] = ''; A.grip.visible = !A.weapon.fist;
    },
    /** a hand's weapon colour: '#rrggbb', or null to follow the game's accent */
    setColour(s, hex) { own[s] = hex || null; paintHand(s); },
    colourOf: s => handHex(s),
    /** which hand(s) swung for the last event, and what they hold: lets the audio play that weapon's sound */
    swingSide: 'R',
    weaponIn(s) { return held[s]; },
    reset() { if (insp) stopInspect(); lastYaw = null; fling = 0; for (const A of Object.values(arms)) { A.cut = null; A.windup = false; A.hist.length = 0; } },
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

      if (insp) {
        insp.t += dt;
        const cues = insp.plan.cues;
        while (insp.ci < cues.length && cues[insp.ci][0] <= insp.t) { this.onCue?.(cues[insp.ci][1]); insp.ci++; }
        if (insp.t >= insp.plan.dur) stopInspect();
      }
      for (const s of ['L', 'R']) {
        const A = arms[s], sx = s === 'R' ? 1 : -1;
        if (insp) {
          // inspecting: the hand follows its track, eased in from wherever it was
          const k = sampleTrack(insp.plan[s], insp.t), pose = side(s, poseOf(k));
          const b0 = Math.min(1, insp.t / 0.25), b = b0 * b0 * (3 - 2 * b0);
          A.pos.lerpVectors(A.p0, pose.p, b).add(sway.x); A.vel.set(0, 0, 0);
          quatOf(pose, qT); A.quat.slerpQuaternions(A.q0, qT, b);
          A.hand.position.copy(A.pos); A.hand.quaternion.copy(A.quat);
          weaponXform(A, k.spin, k.lift, k.ext);
          placeArm(A, s);
          trail(A, s, dt);
          continue;
        }
        let pose = side(s, p.dash ? P.dash : p.slamming ? P.slamUp : k > 0.55 && p.body.onGround ? P.run : P.rest);
        if (A.cut && A.windup) pose = side(s, CUTS[A.cut][0]);
        let swung = false;
        if (A.cut && !A.windup) {
          A.cutT += dt;
          const ms = setOf(s), D = ms.dur, u = Math.min(1, A.cutT / D), [from, to] = CUTS[A.cut].map(x => side(s, x));
          const e = ease(u);
          A.pos.lerpVectors(from.p, to.p, e); A.pos.z -= Math.sin(Math.PI * e) * ms.arc;   // arc out in front
          A.vel.set(0, 0, 0);
          // the blade turns with the swing instead of blending two rotations (which could roll it the wrong way):
          // the tip sweeps from one pose's direction to the other's, out through the front, and the edge turns with
          // it (no extra roll of the wrist)
          tipV.copy(from.tip).normalize().multiplyScalar(1 - e).addScaledVector(tipB.copy(to.tip).normalize(), e);
          tipV.z -= Math.sin(Math.PI * e) * 0.7; tipV.normalize();
          edgeV.copy(from.edge).normalize().multiplyScalar(1 - e).addScaledVector(tmp.copy(to.edge).normalize(), e);
          if (edgeV.lengthSq() < 1e-3) edgeV.copy(to.edge);
          edgeV.normalize();
          quatOf(swingPose, A.quat);
          // ease in from wherever the hand was (rest, a run stride, a wind-up) instead of snapping to the cut's start
          const bin = Math.min(1, A.cutT / (D * 0.3)), b = bin * bin * (3 - 2 * bin);
          if (b < 1) { A.pos.lerpVectors(A.p0, tmp.copy(A.pos), b); A.quat.slerpQuaternions(A.q0, qT.copy(A.quat), b); }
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
        placeArm(A, s);
        trail(A, s, dt);
      }
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };

  /**
   * the forearm runs from the wrist (below a gripping hand, behind a fist) back toward the elbow, mostly the way
   * the hand's own wrist points and partly toward the shoulder, so the hand never looks twisted off the arm
   */
  function placeArm(A, s) {
    const sx = s === 'R' ? 1 : -1, fist = A.weapon.fist;
    const wrist = (fist ? wristFist : wristGrip).clone(); wrist.x *= sx; wrist.applyQuaternion(A.quat).add(A.pos);
    const own = (fist ? backFist : backGrip).clone(); own.x *= sx; own.applyQuaternion(A.quat).normalize();
    const toSh = tmp.copy(SHOULDER[s]).sub(wrist).normalize();
    const e = own.multiplyScalar(0.62).addScaledVector(toSh, 0.38).normalize();   // wrist → elbow
    A.arm.position.copy(wrist).addScaledVector(e, FOREARM); A.arm.scale.set(1, FOREARM + 0.02, 1);
    A.arm.quaternion.setFromUnitVectors(UPV, e.negate());
  }

  function trail(A, s, dt) {
    {
        // the smear: recent edge positions, fading fast; only drawn when the blade moves quickly
        A.hand.updateMatrixWorld();
        const tp = A.tip.getWorldPosition(new THREE.Vector3()), bp = A.base.getWorldPosition(new THREE.Vector3());
        A.hist.unshift({ tp, bp, age: 0 });
        for (let i = 1; i < A.hist.length; i++) A.hist[i].age += dt;
        while (A.hist.length > TRAIL_N || (A.hist.length && A.hist[A.hist.length - 1].age > TRAIL_LIFE)) A.hist.pop();
        const pa = A.smear.geometry.attributes.position, ca = A.smear.geometry.attributes.color;
        const fast = A.hist.length > 1 && A.hist[0].tp.distanceTo(A.hist[1].tp) / Math.max(dt, 1e-3) > 2.5;
        // a kill (or a Light Blade, always) leaves its smear in the accent colour
        const [r, g, b] = A.red || A.weapon.glow ? hexToRgb(handHex(s)).map(c => c / 255) : [0.05, 0.05, 0.05];
        for (let i = 0; i < TRAIL_N; i++) {
          const h = A.hist[Math.min(i, A.hist.length - 1)];
          pa.setXYZ(i * 2, h.tp.x, h.tp.y, h.tp.z); pa.setXYZ(i * 2 + 1, h.bp.x, h.bp.y, h.bp.z);
          const a = (i < A.hist.length && (fast || A.cut) ? 1 - h.age / TRAIL_LIFE : 0) * (1 - i / TRAIL_N);
          ca.setXYZW(i * 2, r, g, b, a * 0.85); ca.setXYZW(i * 2 + 1, 0.05, 0.05, 0.05, a * 0.1);
        }
        pa.needsUpdate = true; ca.needsUpdate = true;
    }
  }
}
