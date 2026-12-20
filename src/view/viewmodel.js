import * as THREE from 'three';
import { accent, hexToRgb, onAccent } from '../accent.js';
import { colourFor } from '../weapons.js';
import { buildWeapon, buildGripHand, openGrip, weaponMaterials } from './weapons3d.js';
import { finishMaterial, finishParts, FINISH_FX, FINISH_STYLE, SMEAR, tickFinishes } from './finishes.js';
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
const SLASH_N = 24, SLASH_LIFE = 0.38;
const MYTH_KIND = { 'x-dragon': 1, 'x-night': 2, 'x-storm': 3, 'x-ember': 4, 'x-void': 5 };
/** the shader for a Mythic slash: u runs from the blade (0) back along the swing (1), v from the outer edge (0) in (1) */
function slashMat() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, kind: { value: 4 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float fade; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, kind; varying vec2 vUv; varying float vA;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y); }
      float fbm(vec2 p){ return n(p) * 0.55 + n(p * 2.1) * 0.3 + n(p * 4.3) * 0.15; }
      void main(){
        float u = vUv.x, v = vUv.y;
        float body = smoothstep(0.0, 0.1, v) * smoothstep(1.0, 0.4, v) * (1.0 - u * 0.8) * 1.25;   // a crescent: full at the edge, thinning in and back
        vec3 col; float a;
        if (kind < 1.5) {          // dragon: molten gold with glinting scales
          float sc = step(0.82, h(floor(vec2(u * 30.0 - time * 2.0, v * 8.0)))); float core = exp(-abs(v - 0.25) * 9.0);
          col = mix(vec3(0.55, 0.12, 0.05), vec3(1.0, 0.78, 0.25), core + 0.2) + sc * 0.4; a = body * (0.55 + core * 0.45);
        } else if (kind < 2.5) {   // night: a sweep of deep violet sky full of stars
          float st = step(0.93, h(floor(vec2(u * 60.0, v * 14.0)))) * (0.5 + 0.5 * sin(time * 12.0 + u * 40.0));
          col = mix(vec3(0.08, 0.06, 0.3), vec3(0.45, 0.35, 1.0), exp(-abs(v - 0.2) * 6.0)) + st; a = body * 0.85 + st * body;
        } else if (kind < 3.5) {   // storm: a jagged white-hot arc inside blue glow
          float c = 0.25 + (n(vec2(u * 18.0, time * 25.0)) - 0.5) * 0.35; float line = exp(-abs(v - c) * 40.0);
          col = mix(vec3(0.2, 0.5, 1.0), vec3(1.0), line); a = body * 0.45 + line * (1.0 - u) * 1.2;
        } else if (kind < 4.5) {   // ember: a slash of living fire, licking back and up
          float f = fbm(vec2(u * 9.0 - time * 5.0, v * 4.0 + time * 2.0));
          float flame = smoothstep(0.25, 0.6, f * 1.3 + (1.0 - v) * 0.6 - u * 0.85);
          float hot = smoothstep(0.55, 1.0, flame) * smoothstep(0.5, 0.0, v); col = mix(vec3(0.45, 0.03, 0.0), vec3(1.0, 0.38, 0.03), smoothstep(0.0, 0.45, flame)); col = mix(col, vec3(1.0, 0.82, 0.35), hot);
          a = flame * smoothstep(0.0, 0.06, v) * smoothstep(1.0, 0.55, v) * 1.3;
        } else {                   // void: a cut of black space, violet at the edge, specked with stars
          float rim = exp(-v * 10.0); float st = step(0.95, h(floor(vec2(u * 70.0, v * 16.0))));
          col = mix(vec3(0.02, 0.0, 0.06), vec3(0.6, 0.35, 1.0), rim) + st * vec3(0.9, 0.85, 1.0); a = body * 0.9;
        }
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * vA);
      }`,
  });
}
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
  // a hand's finish swaps some of its weapon's materials (finishes.js); ORIG keeps the plain ones to swap back
  const ORIG = { L: { ...MH.L }, R: { ...MH.R } }, fin = { L: null, R: null };
  // a finish also tints the hand's glove and the weapon's grip (FINISH_STYLE), so it shows even between swings
  const tinted = (base, col) => { const t = base.clone(); if (t.uniforms?.time && base.uniforms?.time) t.uniforms.time = base.uniforms.time; t.uniforms?.tint?.value.set(col); return t; };
  const tintCache = new Map(), tintOf = (base, col) => { const k = base.uuid + col; if (!tintCache.has(k)) tintCache.set(k, tinted(base, col)); return tintCache.get(k); };
  const gloveM = { L: M, R: M };
  const applyFinish = s => {
    for (const k of ['steel', 'ink', 'glow']) MH[s][k] = ORIG[s][k];
    const parts = finishParts(held[s]), m = finishMaterial(fin[s]); if (m) for (const k of parts) MH[s][k] = m;
    const st = fin[s] && FINISH_STYLE[fin[s]];
    if (st?.grip != null && !(m && parts.includes('ink'))) MH[s].ink = tintOf(ORIG[s].ink, st.grip);
    gloveM[s] = st?.glove != null ? { ...M, ink: tintOf(M.ink, st.glove) } : M;
  };
  const handHex = s => colourFor(own[s], accent.hex);
  const paintHand = s => { for (const k of ['accent', 'glow', 'haze']) ORIG[s][k].color.set(handHex(s)); };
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
    // a Mythic's own slash: a wide shaded band off the edge (fire, gold, lightning, starlight, void), hidden otherwise
    const spos = new Float32Array(SLASH_N * 2 * 3), suv = new Float32Array(SLASH_N * 2 * 2), sfade = new Float32Array(SLASH_N * 2), sidx = [];
    for (let i = 0; i < SLASH_N - 1; i++) { const a = i * 2; sidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(spos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('uv', new THREE.BufferAttribute(suv, 2).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('fade', new THREE.BufferAttribute(sfade, 1).setUsage(THREE.DynamicDrawUsage)); sg.setIndex(sidx);
    const slash = new THREE.Mesh(sg, slashMat()); slash.frustumCulled = false; slash.renderOrder = -2; slash.visible = false; scene.add(slash);
    const rest = side === 'R' ? POSES.rest : mirrorA(POSES.rest);
    arms[side] = {
      hand, grip, fore, upper, elbow, weapon: W, tip: W.tip, base: W.base, smear, slash, shist: [], hist: [],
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

  // ---------- what a finish leaves in the air: dust, chalk, gold flakes, drips (FINISH_FX), in camera space ----------
  const MAXP = 160, partGeo = new THREE.PlaneGeometry(1, 1);
  const parts = new THREE.InstancedMesh(partGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), MAXP);
  parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
  parts.count = 0; parts.frustumCulled = false; parts.renderOrder = 2; scene.add(parts);
  const plist = [], pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), ps = new THREE.Vector3(), pc = new THREE.Color();
  const runAcc = { L: 0, R: 0 };
  function spawn(at, f, n) {
    for (let i = 0; i < n; i++) {
      if (plist.length >= MAXP) plist.shift();
      const sp = f.spin ? 0.6 : 0.15;
      plist.push({ p: at.clone().add(V((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.04)),
        v: V((Math.random() - 0.5) * (f.drift || sp), (Math.random() - 0.2) * (f.drift || sp), (Math.random() - 0.5) * (f.drift || sp)),
        fall: f.fall || 0, life: f.life, max: f.life, size: f.size * (0.6 + Math.random() * 0.8), col: f.col, spin: f.spin ? (Math.random() - 0.5) * 30 : 0, a: Math.random() * 6 });
    }
  }
  // ---------- Mythic weapons: a glowing aura along the blade and motes pouring off it, always on, stronger at speed ----------
  // drawn as soft glows (not the flat flakes above) so they read even with the world rushing past
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const MAXG = 420, glows = new THREE.InstancedMesh(partGeo, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAXG);
  glows.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXG * 3), 3); glows.count = 0; glows.frustumCulled = false; glows.renderOrder = 3; scene.add(glows);
  const glist = [];
  // per Mythic: mote colours, how they move, and the halo's colour. kind: rise (flames), swirl (round the blade), in (pulled toward it), arc (crackling jumps), twinkle (stars)
  const AURA = {
    'x-dragon': { cols: [0xffc94a, 0xffe7a0, 0xd9361e], halo: 0xffb030, rate: 26, size: 0.014, life: 0.7, kind: 'swirl' },
    'x-night': { cols: [0xffffff, 0xb8c8ff, 0x8a6cff], halo: 0x6b5cff, rate: 22, size: 0.012, life: 1.1, kind: 'twinkle' },
    'x-storm': { cols: [0xffffff, 0x9fe8ff, 0x3fa8ff], halo: 0x5fc8ff, rate: 34, size: 0.01, life: 0.18, kind: 'arc' },
    'x-ember': { cols: [0xfff0b0, 0xffa040, 0xff5a10], halo: 0xff6a10, rate: 34, size: 0.018, life: 0.6, kind: 'rise' },
    'x-void': { cols: [0x1a0a3a, 0x6a2fd6, 0xe9d8ff], halo: 0x7a3fe6, rate: 26, size: 0.016, life: 0.7, kind: 'in' },
  };
  const auraAcc = { L: 0, R: 0 }, halos = { L: null, R: null }, _hx = V(), _hy = V(), _hz = V(), _hm = new THREE.Matrix4(), _cam = V();
  function auraFx(A, s, dt, t) {
    const au = AURA[fin[s]];
    tinyDragon(A, s, t, fin[s] === 'x-dragon');
    if (!au) { if (halos[s]) halos[s].visible = false; return; }
    const tip = tipAt(A), base = A.base.getWorldPosition(V()), k = 0.45 + 0.55 * Math.min(1, runK + (A.fast ? 1 : 0));
    // the halo: a soft band of the Mythic's light along the blade, turned to face you, pulsing
    let h = halos[s];
    if (!h) { h = halos[s] = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })); h.renderOrder = 1; scene.add(h); }
    h.visible = true; h.material.color.setHex(au.halo);
    camera.getWorldPosition(_cam); const mid = base.clone().lerp(tip, 0.55); _hy.subVectors(tip, base); const len = _hy.length() * 1.35; _hy.normalize();
    _hz.subVectors(_cam, mid).normalize(); _hx.crossVectors(_hy, _hz).normalize(); _hz.crossVectors(_hx, _hy); _hm.makeBasis(_hx, _hy, _hz);
    h.quaternion.setFromRotationMatrix(_hm); h.position.copy(mid);
    const flick = au.kind === 'arc' ? (Math.random() < 0.25 ? 1.4 : 0.7) : 0.85 + 0.15 * Math.sin(t * 6);
    h.scale.set(0.2 * flick * (0.75 + 0.4 * k), len, 1); h.material.opacity = Math.min(1, (0.55 + 0.4 * k) * flick);
    auraAcc[s] += dt * au.rate * (1 + 2.2 * k);
    while (auraAcc[s] >= 1) {
      auraAcc[s]--; if (glist.length >= MAXG) glist.shift();
      const u = Math.random(), p = base.clone().lerp(tip, 0.15 + u * 0.95), col = au.cols[Math.floor(Math.random() * au.cols.length)];
      const q = { p, v: V(), life: au.life * (0.6 + Math.random() * 0.8), size: au.size * 1.9 * (0.6 + Math.random() * 0.9), col, kind: au.kind, c: p.clone(), ax: _hy.clone(), ph: Math.random() * 6.28, r: 0.015 + Math.random() * 0.03 };
      q.max = q.life;
      if (au.kind === 'rise') q.v.set((Math.random() - 0.5) * 0.06, 0.18 + Math.random() * 0.2, (Math.random() - 0.5) * 0.06);
      else if (au.kind === 'in') { const off = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.06 + Math.random() * 0.05); q.p.add(off); q.v.copy(off).multiplyScalar(-1 / q.life); }
      else if (au.kind === 'arc') { q.v.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9); }
      else if (au.kind === 'twinkle') q.v.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.3) * 0.03, (Math.random() - 0.5) * 0.03);
      glist.push(q);
    }
  }
  // ---------- Dragon: a tiny dragon circling the blade (its bite lands on the enemy: mythicfx HITS) ----------
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  let DT = null;
  const dragonTex = () => DT || (DT = {
    // the upper half of the head, snout to the right, hinge at the bottom left: horn, eye, mane, teeth hanging down
    // one scale of the little dragon's body
    seg: canvasTex(64, 64, g => { g.fillStyle = '#e0a91b'; g.beginPath(); g.arc(32, 32, 30, 0, 6.28); g.fill(); g.fillStyle = '#0c0a08'; g.beginPath(); g.arc(32, 32, 22, 0, 6.28); g.fill(); g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(26, 24, 6, 0, 6.28); g.fill(); }),
    whole: canvasTex(128, 64, (g, w, h) => {   // the little dragon's head in profile, facing right
      g.fillStyle = '#c8342a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(30, 20 + i * 6); g.lineTo(2, 10 + i * 10); g.lineTo(28, 30 + i * 5); g.fill(); }
      g.fillStyle = '#0c0a08'; g.beginPath(); g.moveTo(20, 50); g.quadraticCurveTo(30, 14, 70, 18); g.lineTo(124, 30); g.lineTo(96, 36); g.lineTo(122, 46); g.quadraticCurveTo(70, 60, 20, 50); g.fill();
      g.strokeStyle = '#e0a91b'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#ffd24a'; g.beginPath(); g.ellipse(64, 28, 5, 3, 0, 0, 6.28); g.fill();
    }),
  });
  const wyrm = { L: null, R: null }, WN = 16;
  function tinyDragon(A, s, t, show) {
    let w = wyrm[s];
    if (!show) { if (w) w.g.visible = false; return; }
    if (!w) {
      const T = dragonTex(), g = new THREE.Group(), segs = [];
      for (let i = 0; i < WN; i++) { const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ map: T.seg, transparent: true, depthWrite: false })); m.renderOrder = 4; g.add(m); segs.push(m); }
      const head = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ map: T.whole, transparent: true, depthWrite: false })); head.renderOrder = 5; g.add(head);
      scene.add(g); w = wyrm[s] = { g, segs, head };
    }
    w.g.visible = true;
    const tip = tipAt(A), base = A.base.getWorldPosition(V()), ax = V().subVectors(tip, base), len = ax.length(); ax.normalize();
    const e1 = V().crossVectors(ax, V(0, 0, 1)).normalize(), e2 = V().crossVectors(ax, e1);
    const at = tt => { const along = 0.2 + 0.7 * (0.5 + 0.5 * Math.sin(tt * 0.9 + (s === 'L' ? 2 : 0))), th = tt * 6.5; return base.clone().addScaledVector(ax, along * len).addScaledVector(e1, Math.cos(th) * 0.045).addScaledVector(e2, Math.sin(th) * 0.045); };
    for (let i = 0; i < WN; i++) { const p = at(t - (i + 1) * 0.028), z = 0.024 * (1 - i / WN * 0.7); w.segs[i].position.copy(p); w.segs[i].scale.set(z, z, 1); }
    const hp = at(t), nx = at(t - 0.02), dx = hp.x - nx.x, dy = hp.y - nx.y, ang = Math.atan2(dy, dx);
    w.head.position.copy(hp); w.head.rotation.z = ang; w.head.scale.set(0.07, Math.abs(ang) > Math.PI / 2 ? -0.035 : 0.035, 1);
  }
  const _gq = new THREE.Quaternion(), _gs = V(), _gm = new THREE.Matrix4(), _gc = new THREE.Color(), _gt = V(), _gb = V();
  function stepGlows(dt, t) {
    let n = 0;
    for (let i = glist.length - 1; i >= 0; i--) { const q = glist[i]; q.life -= dt; if (q.life <= 0) glist.splice(i, 1); }
    camera.getWorldPosition(_cam);
    for (const q of glist) {
      const k = q.life / q.max;
      if (q.kind === 'swirl') {   // circles the blade as it drifts off
        q.ph += dt * 14; _gt.set(0, 0, 1).cross(q.ax).normalize(); _gb.crossVectors(q.ax, _gt);
        q.c.y += dt * 0.03; q.p.copy(q.c).addScaledVector(_gt, Math.cos(q.ph) * q.r * (1.5 - k)).addScaledVector(_gb, Math.sin(q.ph) * q.r * (1.5 - k));
      } else q.p.addScaledVector(q.v, dt);
      let sz = q.size;
      if (q.kind === 'rise') sz *= 0.4 + 0.8 * k;
      else if (q.kind === 'twinkle') sz *= (0.4 + 0.6 * Math.abs(Math.sin(t * 9 + q.ph * 5))) * Math.min(1, k * 3);
      else if (q.kind === 'arc') sz *= 0.6 + Math.random() * 0.8;
      else sz *= Math.min(1, k * 2.5);
      _gs.set(sz, q.kind === 'rise' ? sz * 1.6 : sz, sz); _gm.compose(q.p, _gq.identity(), _gs);
      glows.setMatrixAt(n, _gm); glows.setColorAt(n, _gc.setHex(q.col)); n++;
    }
    glows.count = n; glows.instanceMatrix.needsUpdate = true; if (glows.instanceColor) glows.instanceColor.needsUpdate = true;
  }
  const tipAt = A => { A.hand.updateMatrixWorld(); return A.tip.getWorldPosition(new THREE.Vector3()); };
  function emitFin(s, kind) { const f = FINISH_FX[fin[s]]?.[kind]; if (f) spawn(tipAt(arms[s]), f, f.n || 1); }
  function finishFx(A, s, dt) {
    const F = FINISH_FX[fin[s]]; if (!F) return;
    if (F.swing && (A.fast || (A.cut && !A.windup))) spawn(tipAt(A), F.swing, F.swing.n);
    if (F.run && runK > 0.3) {   // drips from along the blade while you run
      runAcc[s] += dt * F.run.rate * runK;
      while (runAcc[s] >= 1) { runAcc[s]--; const t = tipAt(A), b = A.base.getWorldPosition(new THREE.Vector3()); spawn(b.lerp(t, Math.random()), F.run, 1); }
    }
  }
  function stepParts(dt) {
    let n = 0;
    for (let i = plist.length - 1; i >= 0; i--) {
      const q = plist[i]; q.life -= dt;
      if (q.life <= 0) { plist.splice(i, 1); continue; }
      q.v.y -= q.fall * dt; q.p.addScaledVector(q.v, dt); q.a += q.spin * dt;
    }
    for (const q of plist) {
      const k = q.life / q.max, sz = q.size * (q.fall ? 1 : 0.5 + (1 - k) * 1.2) * Math.min(1, k * 3);
      pq.setFromAxisAngle(AZ, q.a); pm.compose(q.p, pq, ps.set(sz, q.fall && !q.spin ? sz * 1.8 : sz, sz));
      parts.setMatrixAt(n, pm); parts.setColorAt(n, pc.setHex(q.col)); n++;
    }
    parts.count = n; parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
    // the blueprint's dimension lines show while you inspect
    for (const s of ['L', 'R']) {
      const want = !!insp && (fin[s] === 'blueprint');
      if (want && !dims[s]) { dims[s] = dimLines(arms[s]); arms[s].weapon.group.add(dims[s]); }
      if (dims[s]) { dims[s].visible = want; if (want) dims[s].material.opacity = Math.min(1, insp.t * 2); }
    }
  }
  const dims = { L: null, R: null };
  /** Blueprint: white dimension arrows along the weapon's length, with its length written on */
  function dimLines(A) {
    const L = A.weapon.tip.position.length() + 0.08, c = document.createElement('canvas'); c.width = 512; c.height = 64;
    const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#ffffff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(10, 40); g.lineTo(502, 40); g.moveTo(10, 28); g.lineTo(10, 52); g.moveTo(502, 28); g.lineTo(502, 52); g.stroke();
    for (const [x, d] of [[10, 1], [502, -1]]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + d * 18, 32); g.lineTo(x + d * 18, 48); g.fill(); }
    g.font = '600 22px monospace'; g.textAlign = 'center'; g.fillText(`${Math.round(L * 1000)} mm`, 256, 24);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, L / 8), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.y = Math.PI / 2; m.position.set(0.02, 0.09, -L / 2 + 0.04); m.renderOrder = 3;
    return m;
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
      if (e.type === 'kill') queueMicrotask(() => emitFin(this.swingSide, 'kill'));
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
      if (this.finishResolver && !this.keepFin) fin[s] = this.finishResolver(id) || null;   // a mastery look follows its weapon
      const A = arms[s]; A.hand.remove(A.weapon.group); A.hand.remove(A.grip);
      if (insp) stopInspect();
      held[s] = id; applyFinish(s);
      A.weapon = buildWeapon(id, MH[s], s === 'R' ? 1 : -1); A.hand.add(A.weapon.group); A.tip = A.weapon.tip; A.base = A.weapon.base; A.hist.length = 0;
      // the hand closes round this weapon's own grip
      A.grip = buildGripHand(gloveM[s], A.weapon.gripR); if (s === 'L') A.grip.scale.x = -1; A.grip.visible = !A.weapon.fist; A.hand.add(A.grip);
      held[s] = id; lastCut[s] = ''; A.hint = null;
      dims[s] = null;
    },
    /** hand s wears finish id (null: plain); rebuilds that hand's weapon in it */
    setFinish(s, id) { if (fin[s] === id) return; fin[s] = id; this.keepFin = true; this.setWeapon(s, held[s]); this.keepFin = false; },
    /** fn(weaponId) → the finish a hand holding that weapon wears (set by the game from the cosmetics loadout) */
    finishResolver: null, keepFin: false,
    finishOf: s => fin[s],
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
        finishFx(A, s, dt); auraFx(A, s, dt, t);
      }
      tickFinishes(t); stepParts(dt); stepGlows(dt, t);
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
        const sm0 = SMEAR[fin[s]], life0 = sm0?.life || TRAIL_LIFE;
        while (A.hist.length > TRAIL_N || (A.hist.length && A.hist[A.hist.length - 1].age > life0)) A.hist.pop();
        const pa = A.smear.geometry.attributes.position, ca = A.smear.geometry.attributes.color;
        const fast = A.hist.length > 1 && A.hist[0].tp.distanceTo(A.hist[1].tp) / Math.max(dt, 1e-3) > 2.5;
        A.fast = fast;
        // a kill (or a Light Blade, always) leaves its smear in the accent colour; some finishes have their own
        const sm = SMEAR[fin[s]], life = sm?.life || TRAIL_LIFE;
        let [r, g, b] = A.red || A.weapon.glow ? hexToRgb(handHex(s)).map(c => c / 255) : [0.05, 0.05, 0.05];
        if (sm?.col && !A.red) [r, g, b] = sm.col;
        if (sm?.rainbow) { const c = new THREE.Color().setHSL((performance.now() / 600) % 1, 0.9, 0.6); [r, g, b] = [c.r, c.g, c.b]; }
        // a worn finish swaps the broad smear for a thin streak of its own, along the tip only, drawn under the
        // blade (renderOrder -1) so it never covers the finish
        const fs = fin[s] && FINISH_STYLE[fin[s]]?.trail;
        let r2 = 0.05, g2 = 0.05, b2 = 0.05, inner = 1;
        if (fin[s]) {
          inner = 0.2;
          if (fs?.col) { [r, g, b] = fs.col; [r2, g2, b2] = fs.col2 || fs.col; }
          else if (fs?.accent) { [r, g, b] = hexToRgb(handHex(s)).map(c => c / 255); [r2, g2, b2] = [r * 0.5, g * 0.5, b * 0.5]; }
          else if (fs?.rainbow) { const c = new THREE.Color().setHSL((performance.now() / 500) % 1, 0.95, 0.6); [r, g, b] = [c.r, c.g, c.b]; [r2, g2, b2] = [r, g, b]; }
        }
        for (let i = 0; i < TRAIL_N; i++) {
          const h = A.hist[Math.min(i, A.hist.length - 1)];
          pa.setXYZ(i * 2, h.tp.x, h.tp.y, h.tp.z);
          pa.setXYZ(i * 2 + 1, h.tp.x + (h.bp.x - h.tp.x) * inner, h.tp.y + (h.bp.y - h.tp.y) * inner, h.tp.z + (h.bp.z - h.tp.z) * inner);
          const a = (i < A.hist.length && (fast || A.cut) ? 1 - h.age / life : 0) * (1 - i / TRAIL_N);
          if (fin[s]) { ca.setXYZW(i * 2, r, g, b, a * 0.95); ca.setXYZW(i * 2 + 1, r2, g2, b2, a * 0.35); }
          else { ca.setXYZW(i * 2, r, g, b, a * 0.85); ca.setXYZW(i * 2 + 1, 0.05, 0.05, 0.05, a * 0.1); }
        }
        pa.needsUpdate = true; ca.needsUpdate = true;
        mythSlash(A, s, dt, tp, bp, fast);
    }
  }
  function mythSlash(A, s, dt, tp, bp, fast) {
    const kind = fin[s] === 'x-dragon' ? 0 : MYTH_KIND[fin[s]], S = A.slash;   // the Dragon bites the enemy instead
    if (!kind) { S.visible = false; A.shist.length = 0; return; }
    const H = A.shist, dir = V().subVectors(tp, bp);
    // from a little past the tip to most of the way down the blade: wide enough to read at speed
    H.unshift({ o: tp.clone().addScaledVector(dir, 0.5), i: tp.clone().addScaledVector(dir, -0.95), age: 0, on: fast || !!A.cut });
    for (let i = 1; i < H.length; i++) H[i].age += dt;
    while (H.length > SLASH_N || (H.length && H[H.length - 1].age > SLASH_LIFE)) H.pop();
    const pa = S.geometry.attributes.position, ua = S.geometry.attributes.uv, fa = S.geometry.attributes.fade;
    let any = false;
    for (let i = 0; i < SLASH_N; i++) {
      const q = H[Math.min(i, H.length - 1)], u = Math.min(1, q.age / SLASH_LIFE);
      pa.setXYZ(i * 2, q.o.x, q.o.y, q.o.z); pa.setXYZ(i * 2 + 1, q.i.x, q.i.y, q.i.z);
      ua.setXY(i * 2, u, 0); ua.setXY(i * 2 + 1, u, 1);
      const f = i < H.length && q.on ? Math.min(1, (1 - u) * 1.4) : 0; if (f > 0) any = true;
      fa.setX(i * 2, f); fa.setX(i * 2 + 1, f);
    }
    pa.needsUpdate = ua.needsUpdate = fa.needsUpdate = true;
    S.visible = any; S.material.uniforms.kind.value = kind; S.material.uniforms.time.value = performance.now() / 1000;
  }
}
