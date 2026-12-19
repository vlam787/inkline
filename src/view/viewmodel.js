import * as THREE from 'three';
import { accent, hexToRgb, onAccent } from '../accent.js';
import { colourFor } from '../weapons.js';
import { buildWeapon, buildGripHand, openGrip, weaponMaterials } from './weapons3d.js';
import { inspectPlan, sampleTrack, looseAt } from './inspect.js';
import { WEAPON_DEFAULT } from '../weapons.js';
import { movesetOf } from '../movesets.js';
import { POSES, FIST_POSES, CUTS, FOLLOW, ARM, mirror as mirrorA, swingPose, swingAlong, solveArm, elbowTurn, elbowAt, shoulderOf, handOf } from './armrig.js';

// The player's arms: lean ink arms that hang from the shoulders and end in whatever each hand holds (a blade by
// default; see weapons3d.js). Strikes wind a weapon up while you lunge and swing it through on the hit, picking a
// different cut each time (sweep, diagonal, rising cut, backhand, thrust), the hands taking turns. Each blade
// leaves a short smear behind its edge. The hands are posed (armrig.js); each arm reaches them from a fixed
// shoulder through an elbow, so however a cut throws a hand, the arm stays on.
// Drawn in their own scene on top of the world so they never clip into walls.
// Camera space: +x right, +y up, -z forward.
const UPV = new THREE.Vector3(0, 1, 0);
const TRAIL_N = 14, TRAIL_LIFE = 0.13;
const ELBOW_TURN = 9;      // the fastest the elbow swings round the arm (rad/s)
const PALM_OUT = 0.054;   // how far a twirling weapon moves out to the palm side, clear of the fingers
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const toV = pose => ({ p: V(...pose.p), tip: V(...pose.tip), edge: V(...pose.edge) });

const m4 = new THREE.Matrix4(), tx = new THREE.Vector3(), ty = new THREE.Vector3(), tz = new THREE.Vector3();
/** the quaternion that points the blade's tip (local -z) along `tip` with its edge (local +y) toward `edge` */
function quatOf(pose, out = new THREE.Quaternion()) {
  tz.set(...arr(pose.tip)).normalize().negate();
  const e = ty.set(...arr(pose.edge));
  e.addScaledVector(tz, -e.dot(tz)).normalize();
  tx.crossVectors(ty, tz);
  return out.setFromRotationMatrix(m4.makeBasis(tx, ty, tz));
}
const arr = a => (Array.isArray(a) ? a : [a.x, a.y, a.z]);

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

  // one bone: a tapered ink cylinder stretched each frame between two joints
  const bone = (r0, r1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 12, 1).translate(0, 0.5, 0), ink); scene.add(m); return m; };
  const arms = {};
  for (const side of ['L', 'R']) {
    const hand = new THREE.Group();
    const W = buildWeapon(WEAPON_DEFAULT, MH[side], side === 'R' ? 1 : -1); hand.add(W.group);
    const grip = buildGripHand(M, W.gripR); if (side === 'L') grip.scale.x = -1; grip.visible = !W.fist; hand.add(grip);
    scene.add(hand);
    // the arm: forearm (wrist to elbow) and upper arm (elbow to shoulder), with a round elbow between them
    const fore = bone(0.028, 0.04), upper = bone(0.042, 0.05);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.043, 14, 10), ink); scene.add(elbow);
    // the smear behind the edge
    const pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 4), idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    tg.setIndex(idx);
    const smear = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    smear.frustumCulled = false; smear.renderOrder = -1; scene.add(smear);
    const rest = side === 'R' ? POSES.rest : mirrorA(POSES.rest);
    arms[side] = {
      hand, grip, fore, upper, elbow, weapon: W, tip: W.tip, base: W.base, smear, hist: [],
      pos: V(...rest.p), vel: new THREE.Vector3(), quat: quatOf(rest), qMid: quatOf(rest), hint: null,
      cut: null, cutT: 0, windup: false, red: false, p0: new THREE.Vector3(), q0: new THREE.Quaternion(),   // where the hand was when the swing began
      loose: 0, give: 0, pOff: new THREE.Vector3(), qOff: new THREE.Quaternion(), offReady: false, joints: { S: new THREE.Vector3(), E: new THREE.Vector3(), W: new THREE.Vector3(), bend: 0, stretch: 1 },   // for checks: the solved arm
    };
  }

  let nextSide = 'R', lastGuard = 'R', fling = 0, runK = 0, airK = 0;
  const lastCut = { L: '', R: '' }, held = { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT };
  const qx = new THREE.Quaternion(), qz = new THREE.Quaternion(), AX = V(1, 0, 0), AZ = V(0, 0, 1);
  /**
   * the next cut for hand s: one of its weapon's own cuts, never the same twice running. From rest any of them; a
   * hand still out from its last cut flows into the one that starts nearest where it is (a sweep that ends across
   * you comes back as a backhand), so quick chains link up instead of snapping back to a far start
   */
  const pick = s => {
    const opts = movesetOf(held[s]).cuts.filter(c => c !== lastCut[s]), A = arms[s];
    let c = opts[Math.floor(Math.random() * opts.length)];
    if (A.cut && !A.windup) {
      const near = o => A.pos.distanceToSquared(tmp.set(...cutA(s, o)[0].p));
      c = opts.reduce((a, b) => (near(b) < near(a) ? b : a));
    }
    lastCut[s] = c; return c;
  };
  const setOf = s => movesetOf(held[s]);
  const other = s => s === 'R' ? 'L' : 'R';
  const isFist = s => arms[s].weapon.fist;
  /** a named pose for hand s, mirrored for the left (fists and claws have their own where a grip pose won't do) */
  const poseA = (s, name) => { const q = (isFist(s) && FIST_POSES[name]) || POSES[name]; return s === 'R' ? q : mirrorA(q); };
  const cutA = (s, name) => { const c = (isFist(s) && CUTS[name + 'Fist']) || CUTS[name]; return s === 'R' ? c : c.map(mirrorA); };
  /** set up a cut on one arm: held wound-up during a lunge, or swung straight away */
  function ready(s, name, swingNow, red = false) { const A = arms[s]; A.cut = name; A.windup = !swingNow; A.cutT = 0; A.red = red; A.p0.copy(A.pos).sub(sway.x); A.q0.copy(A.quat); A.vel.set(0, 0, 0); A.offReady = false; }

  const sway = { x: new THREE.Vector3(), v: new THREE.Vector3() };
  const qc = new THREE.Quaternion(), vW = new THREE.Vector3(), vB = new THREE.Vector3(), vF = new THREE.Vector3(), vS = new THREE.Vector3(), vE = new THREE.Vector3(), ax = new THREE.Vector3();
  const tmp = new THREE.Vector3(), qT = new THREE.Quaternion();
  let lastYaw = null, lastPitch = 0;
  // inspect: a plan from inspect.js playing on both hands; cues are sounds the game plays on time
  let insp = null;
  const qS = new THREE.Quaternion(), qInv = new THREE.Quaternion(), lift = new THREE.Vector3(), UP = V(0, 1, 0);
  /**
   * spin the weapon about its pivot, lift it (a toss, straight up in view), slide claws in or out. loose (0..1):
   * how far the hand has let go for a twirl or a toss: the fingers swing open and the weapon moves out to the palm
   * side, so it turns beside the hand rather than through it
   */
  function weaponXform(A, spin = 0, up = 0, ext = 1, loose = 0, sx = 1) {
    const W = A.weapon;
    qS.setFromAxisAngle(AX, spin); W.group.quaternion.copy(qS);
    W.group.position.copy(W.pivot).sub(tmp.copy(W.pivot).applyQuaternion(qS)).add(W.offset);
    if (up) { qInv.copy(A.quat).invert(); W.group.position.add(lift.copy(UP).multiplyScalar(up).applyQuaternion(qInv)); }
    if (!W.fist) { const e = loose * loose * (3 - 2 * loose); W.group.position.x -= sx * PALM_OUT * e; openGrip(A.grip, e); }
    for (const t of W.talons) t.scale.z = 0.08 + 0.92 * ext;
  }
  function stopInspect() { insp = null; for (const A of Object.values(arms)) { A.loose = 0; weaponXform(A); } }

  function springTo(A, target, dt, k, c) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (let i = 0; i < n; i++) {
      A.vel.addScaledVector(A.vel, -c * h).addScaledVector(tmp.copy(target).sub(A.pos), k * h);
      A.pos.addScaledVector(A.vel, h);
    }
  }
  /** turn the hand toward qTarget on a second-order curve: it gathers speed and settles instead of jumping off at once */
  function turnTo(A, qTarget, dt, rate) {
    const a = 1 - Math.exp(-dt * rate);
    A.qMid.slerp(qTarget, a); A.quat.slerp(A.qMid, a);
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
        const wound = arms[s].windup && arms[s].cut;
        ready(s, wound || pick(s), true, red); this.swingSide = s;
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
      const A = arms[s]; A.hand.remove(A.weapon.group); A.hand.remove(A.grip);
      if (insp) stopInspect();
      A.weapon = buildWeapon(id, MH[s], s === 'R' ? 1 : -1); A.hand.add(A.weapon.group); A.tip = A.weapon.tip; A.base = A.weapon.base; A.hist.length = 0;
      // the hand closes round this weapon's own grip
      A.grip = buildGripHand(M, A.weapon.gripR); if (s === 'L') A.grip.scale.x = -1; A.grip.visible = !A.weapon.fist; A.hand.add(A.grip);
      held[s] = id; lastCut[s] = ''; A.hint = null;
    },
    /** a hand's weapon colour: '#rrggbb', or null to follow the game's accent */
    setColour(s, hex) { own[s] = hex || null; paintHand(s); },
    colourOf: s => handHex(s),
    /** which hand(s) swung for the last event, and what they hold: lets the audio play that weapon's sound */
    swingSide: 'R',
    weaponIn(s) { return held[s]; },
    /** the solved arm of hand s (shoulder, elbow, wrist; the wrist's bend off the forearm): for checks */
    armOf(s) { return arms[s].joints; },
    reset() { if (insp) stopInspect(); lastYaw = null; fling = 0; for (const A of Object.values(arms)) { A.cut = null; A.windup = false; A.hist.length = 0; A.hint = null; } },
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
          const k = sampleTrack(insp.plan[s], insp.t), pose = s === 'R' ? k : mirrorA(k);
          const b0 = Math.min(1, insp.t / 0.25), b = b0 * b0 * (3 - 2 * b0);
          A.pos.lerpVectors(A.p0, tmp.set(...pose.p), b).add(sway.x); A.vel.set(0, 0, 0);
          quatOf(pose, qT); A.quat.slerpQuaternions(A.q0, qT, b); A.qMid.copy(A.quat);
          A.hand.position.copy(A.pos); A.hand.quaternion.copy(A.quat);
          // let go a moment before a twirl or a toss starts, and close again just after it ends
          A.loose += ((looseAt(insp.plan[s], insp.t) ? 1 : 0) - A.loose) * (1 - Math.exp(-dt * 22));
          weaponXform(A, k.spin, k.lift, k.ext, A.loose, sx);
          placeArm(A, s, dt);
          trail(A, s, dt);
          continue;
        }
        let pose = poseA(s, p.dash ? 'dash' : p.slamming ? 'slamUp' : k > 0.55 && p.body.onGround ? 'run' : 'rest');
        let swung = false;
        if (A.cut && A.windup) {
          // wound up: the start of the cut, drawn back a touch further (anticipation), held until the hit
          const [from, to] = cutA(s, A.cut);
          pose = { p: from.p.map((x, i) => x + (x - to.p[i]) * 0.1), tip: from.tip, edge: from.edge };
        }
        if (A.cut && !A.windup) {
          A.cutT += dt;
          const ms = setOf(s), D = ms.dur, u = A.cutT / D, [from, to] = cutA(s, A.cut);
          const sp = swingPose(from, to, u, ms.arc), e = swingAlong(u);
          // the cut starts from wherever the hand was (rest, a run stride, a wind-up, the end of the last cut): that
          // offset from the cut's own start is carried along and shed over the first part of the stroke, so the
          // hand sweeps into the cut instead of snapping to where it begins
          if (!A.offReady) { A.pOff.copy(A.p0).sub(tmp.set(...from.p)); A.qOff.copy(A.q0).multiply(quatOf(from, qT).invert()); A.offReady = true; }
          const w0 = Math.min(1, Math.max(0, e) / 0.75), w = w0 * w0 * (3 - 2 * w0);
          A.pos.set(...sp.p).addScaledVector(A.pOff, 1 - w);
          quatOf(sp, A.quat).premultiply(qT.identity().slerp(A.qOff, 1 - w));
          A.vel.set(0, 0, 0);
          A.pos.add(sway.x); A.qMid.copy(A.quat);
          swung = true;
          if (u >= 1 + FOLLOW) A.cut = null;     // follow-through settled: recover from here, at rest speed
        }
        if (!swung) {
          const target = V(...pose.p);
          quatOf(pose, qT);
          if (!A.cut) {
            // running stride: arms pump in opposition; the forward arm lifts and comes in, the blade tips up;
            // the back arm drops and swings out, the blade tips back. Strides lengthen with speed.
            const sw = Math.sin(ph + (s === 'R' ? 0 : Math.PI)), up = Math.max(0, sw), str = runK * (0.8 + 0.4 * k);
            target.z -= sw * 0.12 * str;
            target.y += (up * 0.06 - 0.02 + Math.abs(Math.cos(ph)) * 0.02) * str;
            target.x -= sx * (up * 0.06 - (1 - up) * 0.025) * str;
            qx.setFromAxisAngle(AX, sw * 0.45 * str); qz.setFromAxisAngle(AZ, sx * sw * 0.16 * str);
            qT.premultiply(qx).premultiply(qz);
            // in the air: arms lift and spread for balance, blades angled out
            target.y += airK * 0.06; target.x += sx * airK * 0.07; target.z += airK * 0.04;
            qz.setFromAxisAngle(AZ, -sx * airK * 0.3); qT.premultiply(qz);
            target.y += fling * 0.15; target.x += sx * fling * 0.08;
            // while the other hand cuts, this one draws back and down out of its way (the body turns into the swing)
            const O = arms[other(s)], give = O.cut && !O.windup ? 1 : 0;
            A.give += (give - A.give) * (1 - Math.exp(-dt * 14));
            target.x += sx * 0.04 * A.give; target.y -= 0.05 * A.give; target.z += 0.06 * A.give;
          }
          target.add(sway.x);
          springTo(A, target, dt, A.cut ? 520 : 260, A.cut ? 40 : 28);
          turnTo(A, qT, dt, A.cut ? 34 : 20);
        }
        A.hand.position.copy(A.pos); A.hand.quaternion.copy(A.quat);
        placeArm(A, s, dt);
        trail(A, s, dt);
      }
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };

  /**
   * Reach the hand from the shoulder: the wrist point under the hand, an elbow placed so the forearm carries on
   * from the hand, and, if a pose still asks the wrist to bend further than a wrist can, the hand turned back
   * toward its forearm (about the wrist, so it stays on the arm).
   */
  function placeArm(A, s, dt) {
    const sx = s === 'R' ? 1 : -1, h = handOf(A.weapon.fist, sx, A.weapon.gripR);
    vW.set(...h.wrist).applyQuaternion(A.quat).add(A.pos);
    vB.set(...h.back).applyQuaternion(A.quat);
    const S0 = shoulderOf(sx); S0[0] += sway.x.x * 0.3; S0[1] += sway.x.y * 0.3;
    const W = [vW.x, vW.y, vW.z], want = elbowTurn(S0, W, [vB.x, vB.y, vB.z], sx);
    // the elbow swings round the arm at a limited speed rather than flicking from side to side
    if (A.hint === null) A.hint = want;
    else {
      const d = Math.atan2(Math.sin(want - A.hint), Math.cos(want - A.hint));
      A.hint += Math.sign(d) * Math.min(Math.abs(d) * (1 - Math.exp(-dt * 25)), dt * ELBOW_TURN);
    }
    const arm = solveArm(S0, W, elbowAt(S0, W, sx, A.hint), sx);
    vS.set(...arm.S); vE.set(...arm.E);
    // the wrist bends at most ARM.bendMax off the forearm
    vF.copy(vE).sub(vW).normalize();
    const bend = Math.acos(THREE.MathUtils.clamp(vB.dot(vF), -1, 1));
    A.hand.position.copy(A.pos); A.hand.quaternion.copy(A.quat);
    if (bend > ARM.bendMax) {
      ax.crossVectors(vB, vF);
      if (ax.lengthSq() > 1e-10) {
        qc.setFromAxisAngle(ax.normalize(), bend - ARM.bendMax);
        A.hand.quaternion.premultiply(qc);
        A.hand.position.sub(vW).applyQuaternion(qc).add(vW);
      }
    }
    const J = A.joints; J.S.copy(vS); J.E.copy(vE); J.W.copy(vW); J.hint = A.hint; J.bend = bend; J.stretch = arm.stretch;
    stretchBone(A.fore, vW, vE); stretchBone(A.upper, vE, vS);
    A.elbow.position.copy(vE);
  }
  function stretchBone(m, a, b) {
    tmp.copy(b).sub(a); const l = tmp.length();
    m.position.copy(a); m.scale.set(1, l + 0.01, 1);
    m.quaternion.setFromUnitVectors(UPV, tmp.multiplyScalar(1 / (l || 1)));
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
