import * as THREE from 'three';
import { makeInkMaterial } from './inkmat.js';

// The player's own hands, made of ink: jointed fingers that curl into a fist for a strike and open to
// reach for a grapple ring, forearms trailing back off screen, drops of ink falling from the fingertips.
// Drawn in their own scene on top of the world so they never clip into walls.
// Camera space: +x right, +y up, -z forward.
const SHOULDER = { L: new THREE.Vector3(-0.5, -0.7, 0.25), R: new THREE.Vector3(0.5, -0.7, 0.25) };
const REST = { L: new THREE.Vector3(-0.32, -0.29, -0.66), R: new THREE.Vector3(0.32, -0.29, -0.66) };
const SCALE = 1.5;

const tmpV = new THREE.Vector3();
/** Damped spring toward target, substepped so stiff springs stay stable on slow frames. */
function spring3(s, target, dt, k, c) {
  const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v.addScaledVector(s.v, -c * h).addScaledVector(tmpV.copy(target).sub(s.x), k * h);
    s.x.addScaledVector(s.v, h);
  }
}

/** One right hand (mirror with scale.x = -1 for the left). Wrist at the origin, fingers along -z, back of hand up. */
function buildHand(mat) {
  const hand = new THREE.Group();
  const seg = (r, l) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10).rotateX(Math.PI / 2).translate(0, 0, -l / 2), mat);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat);
  palm.scale.set(0.045, 0.016, 0.05); palm.position.set(0, 0, -0.045); hand.add(palm);
  const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.06, 4, 10).rotateZ(Math.PI / 2), mat);
  knuckle.position.set(0, 0.002, -0.088); hand.add(knuckle);
  const fingers = [];
  const xs = [-0.031, -0.01, 0.011, 0.031], lens = [[0.03, 0.02, 0.016], [0.034, 0.023, 0.018], [0.032, 0.022, 0.017], [0.025, 0.017, 0.014]];
  xs.forEach((x, f) => {
    let parent = new THREE.Group(); parent.position.set(x, 0, -0.09); parent.rotation.y = (x) * 1.2; hand.add(parent);
    const joints = [];
    lens[f].forEach((l, j) => {
      const joint = j === 0 ? parent : new THREE.Group();
      if (j > 0) { joint.position.z = -lens[f][j - 1] - 0.004; parent.add(joint); }
      joint.add(seg(0.0085 - j * 0.0012, l));
      joints.push(joint); parent = joint;
    });
    fingers.push(joints);
  });
  // thumb: two segments off the inner side of the palm
  const tb = new THREE.Group(); tb.position.set(-0.04, -0.008, -0.03); tb.rotation.set(-0.2, 0.9, 0.5); hand.add(tb);
  tb.add(seg(0.01, 0.028));
  const tt = new THREE.Group(); tt.position.z = -0.032; tb.add(tt); tt.add(seg(0.0085, 0.022));
  // wrist and forearm back towards the elbow
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.027, 14, 10), mat); wrist.scale.set(1.1, 0.75, 1); hand.add(wrist);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.55, 14, 1).rotateX(Math.PI / 2).translate(0, 0, 0.275), mat);
  hand.add(arm);
  hand.scale.setScalar(SCALE);
  return { hand, fingers, thumb: [tb, tt], tips: fingers.map(j => j[2]) };
}

/** curl 0 = flat open, ~0.35 relaxed, 1 = tight fist */
function pose(H, curl, spread) {
  H.fingers.forEach((joints, f) => {
    joints[0].rotation.x = -curl * 1.45;
    joints[1].rotation.x = -curl * 1.7;
    joints[2].rotation.x = -curl * 1.2;
    joints[0].rotation.y = (f - 1.5) * 0.12 * spread;
  });
  H.thumb[0].rotation.y = 0.9 - curl * 0.6;
  H.thumb[1].rotation.x = -curl * 0.9;
}

export function createViewmodel() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  const mat = makeInkMaterial({ wobble: 0, rim: 0.4, freq: 30 });
  const arms = {};
  for (const side of ['L', 'R']) {
    const H = buildHand(mat);
    if (side === 'L') H.hand.scale.x *= -1;
    scene.add(H.hand);
    arms[side] = { H, s: { x: REST[side].clone(), v: new THREE.Vector3() }, curl: 0.35, spread: 0.3 };
  }
  // ink drops falling from the fingertips
  const dropGeo = new THREE.SphereGeometry(0.006, 8, 6), drops = [];
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(dropGeo, mat); m.visible = false; scene.add(m); drops.push({ m, v: new THREE.Vector3(), life: 0 }); }
  let dropT = 0;
  function drip(side, n = 1, burst = 0) {
    for (let k = 0; k < n; k++) {
      const d = drops.find(x => x.life <= 0); if (!d) return;
      const tip = arms[side].H.tips[Math.floor(Math.random() * 4)];
      tip.getWorldPosition(d.m.position);
      d.v.set((Math.random() - 0.5) * burst, -0.05 - Math.random() * 0.1 + burst * 0.3, (Math.random() - 0.5) * burst + burst * 0.2);
      d.life = 0.6 + Math.random() * 0.4; d.m.visible = true; d.m.scale.set(1, 1.6, 1);
    }
  }

  let punchR = 0, punchL = 0, fling = 0, lastYaw = null, lastPitch = 0, nextFist = 'R';
  const sway = { x: new THREE.Vector3(), v: new THREE.Vector3() };
  const fwd = new THREE.Vector3(0, 0, -1), q = new THREE.Quaternion();

  function place(side, roll) {
    const A = arms[side], w = A.s.x, H = A.H;
    H.hand.position.copy(w);
    // forearm runs back toward the shoulder, but kept fairly level so the fingers point forward
    const dir = tmpV.copy(w).sub(SHOULDER[side]); dir.y *= 0.3; dir.normalize();
    q.setFromUnitVectors(fwd, dir); H.hand.quaternion.copy(q);
    H.hand.rotateZ(roll);
    pose(H, A.curl, A.spread);
  }

  return {
    scene, camera,
    onEvent(e) {
      // strikes alternate hands, like a boxer
      if (e.type === 'strike') { if (nextFist === 'R') punchR = 1; else punchL = 1; nextFist = nextFist === 'R' ? 'L' : 'R'; }
      if (e.type === 'whiff') punchR = 0.7;
      if (e.type === 'airJump' || e.type === 'jump') fling = e.type === 'airJump' ? 1 : 0.5;
      if (e.type === 'kill' || e.type === 'pierce') { drip('R', 4, 0.6); drip('L', 3, 0.6); }
      if (e.type === 'dash') { drip('R', 3, 0.4); drip('L', 3, 0.4); }
    },
    reset() { punchR = punchL = fling = 0; lastYaw = null; for (const d of drops) { d.life = 0; d.m.visible = false; } },
    update(world, mainCam, yaw, pitch, dt, t, look) {
      const p = world.player;
      if (lastYaw === null) { lastYaw = yaw; lastPitch = pitch; }
      let dy = yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const dp = pitch - lastPitch; lastYaw = yaw; lastPitch = pitch;
      sway.v.x += dy * 6; sway.v.y -= dp * 6;
      spring3(sway, new THREE.Vector3(), dt, 120, 14);

      punchR = Math.max(0, punchR - dt * 5); punchL = Math.max(0, punchL - dt * 5); fling = Math.max(0, fling - dt * 3);
      const bob = look.bobAmp, ph = look.bobPhase, k = look.speedK;
      const tgt = { L: REST.L.clone(), R: REST.R.clone() };
      // running: hands pump, and pull back and in as speed rises (a sprinter's arms)
      tgt.L.y += Math.sin(ph) * 0.05 * bob; tgt.R.y -= Math.sin(ph) * 0.05 * bob;
      tgt.L.z += Math.cos(ph) * 0.07 * bob; tgt.R.z -= Math.cos(ph) * 0.07 * bob;
      tgt.L.z += k * 0.12; tgt.R.z += k * 0.12; tgt.L.y -= k * 0.05; tgt.R.y -= k * 0.05;
      let curlL = 0.45 + k * 0.4, curlR = 0.45 + k * 0.4, spread = 0.3;
      if (p.dash) { tgt.L.set(-0.42, -0.5, -0.25); tgt.R.set(0.42, -0.5, -0.25); curlL = curlR = 0.15; spread = 1; }
      if (p.slamming) { tgt.L.set(-0.22, 0.12, -0.55); tgt.R.set(0.22, 0.12, -0.55); curlL = curlR = 1; }
      if (!p.body.onGround && !p.dash && !p.slamming && !p.grapple) { tgt.L.y += 0.06; tgt.R.y += 0.06; tgt.L.x -= 0.05; tgt.R.x += 0.05; curlL = curlR = 0.25; spread = 0.8; }
      if (fling > 0) { tgt.L.y += fling * 0.22; tgt.R.y += fling * 0.22; tgt.L.x -= fling * 0.12; tgt.R.x += fling * 0.12; }
      const punch = (side, amt) => {
        const T = tgt[side], O = tgt[side === 'R' ? 'L' : 'R'], sx = side === 'R' ? 1 : -1;
        T.lerp(new THREE.Vector3(0.06 * sx, -0.17, -1.0), amt);
        O.lerp(new THREE.Vector3(-0.38 * sx, -0.45, -0.32), amt * 0.6);
        if (side === 'R') curlR = Math.max(curlR, 0.5 + amt); else curlL = Math.max(curlL, 0.5 + amt);
      };
      if (p.lunge) punch(nextFist === 'R' ? 'L' : 'R', 1);   // the fist that was just thrown
      if (punchR > 0) punch('R', punchR); if (punchL > 0) punch('L', punchL);
      if (p.grapple || (p.anchor && p.ink > 0 && !p.lunge)) {
        // reach toward the ring with an open hand
        const a = (p.grapple ? p.grapple.anchor : p.anchor).pos;
        const v = new THREE.Vector3(a.x, a.y, a.z).applyMatrix4(mainCam.matrixWorldInverse).normalize();
        const reach = p.grapple ? 1 : 0.25;
        tgt.L.lerp(v.multiplyScalar(0.85).add(new THREE.Vector3(-0.05, -0.05, 0)), reach);
        curlL = p.grapple ? 0.9 : 0.1; spread = Math.max(spread, 1 - reach);
      }
      arms.L.curl += (Math.min(1, curlL) - arms.L.curl) * Math.min(1, dt * 18);
      arms.R.curl += (Math.min(1, curlR) - arms.R.curl) * Math.min(1, dt * 18);
      arms.L.spread = arms.R.spread = spread;
      for (const side of ['L', 'R']) {
        const fast = (side === 'R' && punchR > 0.5) || (side === 'L' && punchL > 0.5) || p.lunge;
        spring3(arms[side].s, tgt[side].add(sway.x), dt, fast ? 900 : 260, fast ? 40 : 24);
        place(side, side === 'R' ? 0.35 : -0.35);
      }
      // ink drips: an occasional drop, more at speed
      dropT -= dt;
      if (dropT <= 0) { drip(Math.random() < 0.5 ? 'L' : 'R'); dropT = 0.5 - k * 0.35 + Math.random() * 0.3; }
      for (const d of drops) {
        if (d.life <= 0) continue;
        d.life -= dt; d.v.y -= 1.6 * dt; d.v.z += k * 1.5 * dt;     // drops are swept back when you are fast
        d.m.position.addScaledVector(d.v, dt);
        if (d.life <= 0) d.m.visible = false;
      }
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };
}
