// Draws your best run: a jointed, translucent ink runner that replays what you did (running,
// jumping, dashing, striking, slamming, grappling) in time with you, and its whole path as a dashed line.
import * as THREE from 'three';
import { TUNE } from '../sim/config.js';
import { GF, ghostAt, ghostFlags, ghostPath } from '../sim/ghost.js';
import { accent } from '../accent.js';
import { LOOK } from '../theme.js';
import { craneMesh } from './itemfx.js';

const GOLD = 0xc9a45c;
const cGold = new THREE.Color(GOLD);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createGhostView(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, opacity: 0.42, fog: false });
  const steel = new THREE.MeshBasicMaterial({ color: LOOK.col.ink, transparent: true, opacity: 0.6, fog: false });   // ink-black blades read against the pale world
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

  // ---------- skins (cosmetics.js): the same rig, dressed differently ----------
  const body = []; root.traverse(m => { if (m.isMesh) { body.push(m); m.userData.base = m.material; } });
  const skinBits = new THREE.Group(); root.add(skinBits);
  let skin = null, skinMats = [], sticks = [], crane = null, glow = null, yawPrev = null, flap = 0;
  const facet = col => new THREE.ShaderMaterial({   // folded paper: each face lit flat, so the folds show
    uniforms: { col: { value: new THREE.Color(col) }, opacity: { value: 1 } }, transparent: true,
    vertexShader: 'varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 col; uniform float opacity; varying vec3 vV; void main(){ vec3 n = normalize(cross(dFdx(vV), dFdy(vV))); float d = 0.55 + 0.45 * abs(dot(n, normalize(vec3(0.4, 0.8, 0.5)))); gl_FragColor = vec4(col * d, opacity); }',
  });
  function hulls(colour, grow = 1.18) {   // an outline: a slightly bigger back-facing copy of every limb
    const m = new THREE.MeshBasicMaterial({ color: colour, side: THREE.BackSide, transparent: true, fog: false });
    for (const b of body) { const h = new THREE.Mesh(b.geometry, m); h.scale.setScalar(grow); h.userData.hull = true; b.add(h); }
    return m;
  }
  function setSkin(id) {
    skin = id; skinMats = [];
    for (const b of body) { b.material = b.userData.base; for (const c of [...b.children]) if (c.userData.hull) b.remove(c); }
    skinBits.clear(); for (const st of sticks) st.parent?.remove(st); sticks = []; crane = glow = null; root.scale.set(1, 1, 1); hips.rotation.z = 0;
    const ink = LOOK.col.ink, paper = LOOK.col.white;
    if (id === 'outline') {
      // the body only writes depth, so just the rim of each limb's outline shows: a fine line figure
      const hide = new THREE.MeshBasicMaterial({ colorWrite: false });
      for (const b of body) { b.material = hide; b.renderOrder = 1; }
      skinMats.push([hulls(accent.num, 1.12), 0.9]);
    } else if (id === 'cutout') {
      const m = new THREE.MeshBasicMaterial({ color: paper, transparent: true, fog: false });
      for (const b of body) b.material = m;
      skinMats.push([m, 1], [hulls(ink, 1.14), 1]);
    } else if (id === 'origami') {
      const m = facet(paper); for (const b of body) b.material = m;
      skinMats.push([m, 1]);
      const cm = facet(paper); crane = craneMesh(cm); crane.scale.setScalar(3.2); crane.position.y = 1.1; crane.visible = false; skinBits.add(crane);
      skinMats.push([cm, 1]);
    } else if (id === 'puppet') {
      const m = new THREE.MeshBasicMaterial({ color: 0x050403, transparent: true, fog: false });
      for (const b of body) b.material = m;
      skinMats.push([m, 1]);
      // the sticks it is worked on, from each hand and the head down out of sight
      const stickM = new THREE.MeshBasicMaterial({ color: 0x2a1c10, transparent: true, fog: false });
      for (const j of [L.hand, R.hand, head]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 5), stickM); st.position.y = j === head ? -1.0 : -0.8; st.rotation.x = 0.35; j.add(st); sticks.push(st); }
      skinMats.push([stickM, 1]);
      // the lamp behind it
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,214,140,.95)'); gr.addColorStop(0.5, 'rgba(255,160,70,.45)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); glow.scale.set(3.4, 3.4, 1); glow.position.y = 1.1; glow.renderOrder = -1;
      skinBits.add(glow); skinMats.push([glow.material, 1]);
    }
  }

  // live pose values (radians), eased toward a target each frame so actions blend
  const KEYS = ['lean', 'twist', 'hipL', 'kneeL', 'hipR', 'kneeR', 'shLx', 'shLz', 'elL', 'shRx', 'shRz', 'elR', 'bob', 'roll'];
  const pose = Object.fromEntries(KEYS.map(k => [k, 0])), T = { ...pose };

  const pathMat = new THREE.LineDashedMaterial({ color: accent.num, dashSize: 0.6, gapSize: 0.9, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  let line = null, shown = null;
  const trailSrc = { pos: null, vel: null, dash: false, on: false };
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
    /** dress the runner in skin id (cosmetics.js ghost slot), or null for the usual look */
    setSkin,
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
      let hs = 0, gvx = 0, gvz = 0;
      if (prevPos) { hs = Math.hypot(p.x - prevPos.x, p.z - prevPos.z) / step; gvx = (p.x - prevPos.x) / step; gvz = (p.z - prevPos.z) / step; vy = damp(vy, (p.y - prevPos.y) / step, 20, dt); }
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
      if (skin) {
        for (const [m, k] of skinMats) { if (m.uniforms) m.uniforms.opacity.value = k * a; else m.opacity = k * a; }
        if (skin === 'cutout' || skin === 'puppet') {
          // flat, a little crooked; turning flips it like a card, with a flap
          let dy = yawPrev === null ? 0 : p.yaw - yawPrev; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yawPrev = p.yaw;
          flap = damp(flap, Math.max(-1, Math.min(1, dy / Math.max(dt, 1e-3) * 0.25)), 10, dt);
          root.scale.set(1, 1, skin === 'cutout' ? 0.06 : 0.12); hips.rotation.z = skin === 'cutout' ? 0.07 : 0;
          root.rotation.y += flap * 0.6;
        }
        if (crane) {   // folds into a crane in the air and back on landing
          const air = !p.done && !(p.flags & GF.ground);
          crane.userData.k = damp(crane.userData.k || 0, air ? 1 : 0, 12, dt);
          const k = crane.userData.k; crane.visible = k > 0.05; crane.scale.setScalar(3.2 * k);
          for (const b of body) b.visible = k < 0.95;
          hips.scale.setScalar(1 - k * 0.9);
          const f = Math.sin(performance.now() / 90) * 0.8; crane.userData.wings[0].rotation.z = f; crane.userData.wings[1].rotation.z = -f;
        }
        if (glow) {   // the lamp sits behind the figure, seen from wherever you are
          const toCam = new THREE.Vector3(camPos.x - p.x, 0, camPos.z - p.z).normalize();
          root.updateMatrixWorld(); glow.position.copy(root.worldToLocal(new THREE.Vector3(p.x - toCam.x * 0.8, p.y - TUNE.bodyHalf.y + 1.1, p.z - toCam.z * 0.8)));
        }
      }
      // for the trail it leaves: where it is, how fast it moves, whether it is dashing
      const gv = { x: gvx, z: gvz };
      trailSrc.pos = { x: p.x, y: p.y, z: p.z }; trailSrc.vel = gv; trailSrc.dash = !!(p.flags & GF.dash); trailSrc.on = !p.done && world.state !== 'ready';
      return { x: p.x, y: p.y + 1.3, z: p.z, done: p.done, bonusT, trail: trailSrc };
    },
  };
}
