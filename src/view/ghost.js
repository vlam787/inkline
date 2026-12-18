// Draws your best run: a jointed, translucent ink runner that replays what you did (running,
// jumping, dashing, striking, slamming, grappling) in time with you, and its whole path as a dashed line.
import * as THREE from 'three';
import { TUNE } from '../sim/config.js';
import { GF, ghostAt, ghostFlags, ghostPath } from '../sim/ghost.js';
import { accent } from '../accent.js';

const GOLD = 0xc9a45c;
const cGold = new THREE.Color(GOLD);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createGhostView(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, opacity: 0.42, fog: false });
  const steel = new THREE.MeshBasicMaterial({ color: 0x0d0c0b, transparent: true, opacity: 0.6, fog: false });   // ink-black blades read against the pale world
  const root = new THREE.Group(); root.visible = false; scene.add(root);

  // ---------- rig: every joint is a group; limbs hang along -y from their joint ----------
  const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const limb = (parent, len, r) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), mat); m.position.y = -len / 2; parent.add(m); return m; };
  const hips = joint(root, 0, 0.98);
  const torso = joint(hips, 0, 0);
  { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 4, 10), mat); m.position.y = 0.3; m.scale.set(1.15, 1, 0.75); torso.add(m); }
  const head = joint(torso, 0, 0.78);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), mat));
  const side = s => {
    const sh = joint(torso, 0.24 * s, 0.6), up = limb(sh, 0.24, 0.055);
    const el = joint(sh, 0, -0.3); limb(el, 0.22, 0.05);
    const hand = joint(el, 0, -0.3);
    // single-edged blade held like the player's: grip in the hand, blade continuing past the fist
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.72, 0.075), steel); blade.position.y = -0.36; hand.add(blade);
    const hip = joint(hips, 0.11 * s, -0.02); limb(hip, 0.38, 0.075);
    const knee = joint(hip, 0, -0.44); limb(knee, 0.38, 0.065);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.24), mat); foot.position.set(0, -0.46, 0.06); knee.add(foot);
    return { sh, el, hand, hip, knee, up };
  };
  const L = side(1), R = side(-1);

  // live pose values (radians), eased toward a target each frame so actions blend
  const KEYS = ['lean', 'twist', 'hipL', 'kneeL', 'hipR', 'kneeR', 'shLx', 'shLz', 'elL', 'shRx', 'shRz', 'elR', 'bob', 'roll'];
  const pose = Object.fromEntries(KEYS.map(k => [k, 0])), T = { ...pose };

  const pathMat = new THREE.LineDashedMaterial({ color: accent.num, dashSize: 0.6, gapSize: 0.9, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  let line = null, shown = null;
  let phase = 0, lastI = -1, slashT = 9, slashArm = 1, prevPos = null, prevE = 0, vy = 0, flipT = 9, bonusT = 9;

  function setPath(g) {
    if (line) { scene.remove(line); line.geometry.dispose(); line = null; }
    shown = g; lastI = -1;
    if (!g) return;
    const pts = ghostPath(g).map(([x, y, z]) => new THREE.Vector3(x, y - TUNE.bodyHalf.y + 0.08, z));
    line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pathMat);
    line.computeLineDistances(); line.frustumCulled = false; scene.add(line);
  }

  /** pick the target pose for what the runner is doing this frame */
  function target(f, hs, dt) {
    for (const k of KEYS) T[k] = 0;
    const ground = f & GF.ground;
    if (f & GF.slam) {                       // diving: knees tucked, both blades overhead and pointing down
      Object.assign(T, { lean: 0.35, hipL: -1.3, kneeL: 2.0, hipR: -1.1, kneeR: 1.8, shLx: -2.9, shRx: -2.9, shLz: 0.25, shRz: -0.25, elL: -0.3, elR: -0.3 });
    } else if (f & GF.grapple) {             // hauled by one arm, legs trailing
      Object.assign(T, { lean: -0.2, shRx: -2.7, shRz: -0.2, elR: 0, shLx: 0.6, shLz: 0.5, elL: -0.8, hipL: 0.3, kneeL: 0.7, hipR: 0.1, kneeR: 0.4 });
    } else if (f & GF.dash) {                // a flat dash: long lean, both blades swept back
      Object.assign(T, { lean: 0.95, hipL: 0.55, kneeL: 0.7, hipR: 0.2, kneeR: 1.1, shLx: 1.5, shRx: 1.5, shLz: 0.5, shRz: -0.5, elL: -0.2, elR: -0.2 });
    } else if (f & GF.lunge) {               // lunging at a target: chest forward, striking arm cocked behind the head
      Object.assign(T, { lean: 0.6, hipL: -0.9, kneeL: 0.5, hipR: 0.6, kneeR: 0.9, shLx: -1.0, shLz: 0.4, elL: -1.0 });
      if (slashArm > 0) Object.assign(T, { shRx: -2.6, shRz: -0.6, elR: -1.4 }); else Object.assign(T, { shLx: -2.6, shLz: 0.6, elL: -1.4, shRx: -1.0, shRz: -0.4, elR: -1.0 });
    } else if (ground && hs > 0.5) {         // running: stride from real speed, arms pumping against the legs
      const a = Math.min(1, hs / TUNE.groundSpeed);
      phase += hs * dt * 0.62;
      const s = Math.sin(phase), c = Math.cos(phase);
      T.lean = 0.12 + 0.3 * a;
      T.hipL = -s * 0.95 * a; T.hipR = s * 0.95 * a;
      T.kneeL = 0.2 + Math.max(0, c) * 1.5 * a; T.kneeR = 0.2 + Math.max(0, -c) * 1.5 * a;
      T.shLx = s * 0.9 * a; T.shRx = -s * 0.9 * a; T.elL = T.elR = -1.25;
      T.shLz = 0.12; T.shRz = -0.12;
      T.twist = s * 0.18 * a; T.bob = Math.abs(c) * 0.07 * a;
    } else if (ground) {                     // standing ready
      Object.assign(T, { lean: 0.05, hipL: -0.15, kneeL: 0.3, hipR: 0.2, kneeR: 0.25, shLx: -0.3, shRx: 0.2, shLz: 0.25, shRz: -0.25, elL: -0.7, elR: -0.5 });
    } else if (vy > 1) {                     // rising: one knee driven up, arms thrown out for balance
      Object.assign(T, { lean: 0.15, hipL: -1.4, kneeL: 1.6, hipR: 0.25, kneeR: 0.6, shLx: -0.4, shLz: 1.1, shRx: 0.3, shRz: -1.0, elL: -0.4, elR: -0.4 });
    } else {                                 // falling: legs reaching for the ground, blades out wide
      Object.assign(T, { lean: -0.05, hipL: -0.6, kneeL: 0.5, hipR: -0.2, kneeR: 0.8, shLx: -0.8, shLz: 0.9, shRx: -0.6, shRz: -0.9, elL: -0.5, elR: -0.5 });
    }
    // a kill: the cocked arm whips through, across the body
    if (slashT < 0.22) {
      const k = slashT / 0.22, sw = -2.7 + 3.4 * k;
      if (slashArm > 0) Object.assign(T, { shRx: sw, shRz: -0.6 + 1.3 * k, elR: -0.2 }); else Object.assign(T, { shLx: sw, shLz: 0.6 - 1.3 * k, elL: -0.2 });
      T.twist = (slashArm > 0 ? 0.6 : -0.6) * (k - 0.5) * 2;
    }
    // an air jump: a quick forward flip-tuck
    if (flipT < 0.35) { const k = flipT / 0.35; T.roll = k * Math.PI * 2; Object.assign(T, { hipL: -1.6, kneeL: 2.1, hipR: -1.6, kneeR: 2.1 }); }
  }

  function apply() {
    torso.rotation.set(pose.lean, pose.twist, 0);
    hips.rotation.set(pose.roll, 0, 0);
    hips.position.y = 0.98 + pose.bob;
    L.hip.rotation.x = pose.hipL; L.knee.rotation.x = pose.kneeL;
    R.hip.rotation.x = pose.hipR; R.knee.rotation.x = pose.kneeR;
    L.sh.rotation.set(pose.shLx, 0, pose.shLz); L.el.rotation.x = pose.elL;
    R.sh.rotation.set(pose.shRx, 0, pose.shRz); R.el.rotation.x = pose.elR;
    head.rotation.x = -pose.lean * 0.6;
  }

  return {
    /** on = the ghost setting; returns the point above its head for the time label, or null */
    update(world, camPos, dt, on = true) {
      const g = on ? world.ghost : null;
      if (g !== shown) setPath(g);
      if (!g || world.state === 'dead') { root.visible = false; return null; }
      const e = world.state === 'ready' ? 0 : world.elapsed;
      const p = ghostAt(g, e);
      // events between the last frame and this one (restarts rewind: just reset)
      if (p.i < lastI || e < prevE) { lastI = -1; prevPos = null; slashT = flipT = bonusT = 9; }
      for (let i = lastI + 1; i <= p.i && lastI >= 0; i++) {
        const f = ghostFlags(g, i);
        if (f & GF.kill) { slashT = 0; slashArm = -slashArm; }
        if (f & GF.airJump) flipT = 0;
        if (f & GF.bonus) bonusT = 0;
      }
      lastI = p.i; prevE = e;
      slashT += dt; flipT += dt; bonusT += dt;
      // speeds from the replayed motion
      const step = Math.max(dt, 1e-3);
      let hs = 0;
      if (prevPos) { hs = Math.hypot(p.x - prevPos.x, p.z - prevPos.z) / step; vy = damp(vy, (p.y - prevPos.y) / step, 20, dt); }
      prevPos = { x: p.x, y: p.y, z: p.z };
      if (world.state === 'ready') hs = 0;

      root.visible = true;
      root.position.set(p.x, p.y - TUNE.bodyHalf.y, p.z);
      root.rotation.y = p.yaw;
      target(p.done ? GF.ground : p.flags, p.done ? 0 : hs, dt);
      const k = slashT < 0.22 || flipT < 0.35 ? 40 : 14;   // snap into strikes, ease everything else
      for (const key of KEYS) pose[key] = key === 'roll' ? T.roll : damp(pose[key], T[key], k, dt);
      apply();
      // fade up close so it never blinds you; dim once it has finished
      const near = Math.hypot(camPos.x - p.x, camPos.y - p.y, camPos.z - p.z);
      const a = Math.min(1, Math.max(0, (near - 1.5) / 4)) * (p.done ? 0.5 : 1);
      // a bonus kill: the whole runner flashes gold, then fades back to red
      const gk = bonusT < 0.9 ? Math.max(0, 1 - bonusT / 0.9) : 0;
      mat.color.setHex(accent.num).lerp(cGold, gk);
      mat.opacity = (0.42 + 0.4 * gk) * Math.max(a, gk * 0.8); steel.opacity = 0.6 * a;
      return { x: p.x, y: p.y + 1.3, z: p.z, done: p.done, bonusT };
    },
  };
}
