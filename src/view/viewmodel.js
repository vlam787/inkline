import * as THREE from 'three';
import { makeGlove, COL, BEAT } from './scene.js';

// The player's own rubber-hose arms and white gloves, drawn in their own scene on top of the world
// so they never clip into walls. Camera space: +x right, +y up, -z forward.
const SHOULDER = { L: new THREE.Vector3(-0.5, -0.7, 0.1), R: new THREE.Vector3(0.5, -0.7, 0.1) };
const REST = { L: new THREE.Vector3(-0.34, -0.36, -0.78), R: new THREE.Vector3(0.34, -0.36, -0.78) };

const tmpV = new THREE.Vector3();
/** Damped spring toward target, substepped so stiff springs stay stable on slow frames. */
function spring3(s, target, dt, k, c) {
  const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v.addScaledVector(s.v, -c * h).addScaledVector(tmpV.copy(target).sub(s.x), k * h);
    s.x.addScaledVector(s.v, h);
  }
}

export function createViewmodel(M) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  const ink = new THREE.MeshBasicMaterial({ color: COL.ink });
  const arms = {};
  for (const side of ['L', 'R']) {
    const glove = makeGlove(M, 0.62);
    scene.add(glove);
    const tube = new THREE.Mesh(new THREE.BufferGeometry(), ink);
    scene.add(tube);
    arms[side] = { glove, tube, s: { x: REST[side].clone(), v: new THREE.Vector3() } };
  }
  let punchR = 0, punchL = 0, fling = 0, lastYaw = null, lastPitch = 0;
  const sway = { x: new THREE.Vector3(), v: new THREE.Vector3() };

  function hoseTo(arm, side) {
    const a = SHOULDER[side], h = arm.s.x;
    // rubber hose: no elbow, one soft sag
    const mid = a.clone().lerp(h, 0.5).add(new THREE.Vector3(side === 'L' ? -0.08 : 0.08, -0.1, 0.05));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, h);
    arm.tube.geometry.dispose();
    arm.tube.geometry = new THREE.TubeGeometry(curve, 14, 0.026, 8, false);
    arm.glove.position.copy(h);
    const dir = h.clone().sub(mid).normalize();
    arm.glove.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    arm.glove.rotateZ(side === 'L' ? 0.5 : -0.5);
  }

  return {
    scene, camera,
    onEvent(e) {
      if (e.type === 'strike') punchR = 1;
      if (e.type === 'whiff') punchR = 0.7;
      if (e.type === 'airJump' || e.type === 'jump') fling = e.type === 'airJump' ? 1 : 0.5;
      if (e.type === 'kill') punchL = 0.6;
    },
    reset() { punchR = punchL = fling = 0; lastYaw = null; },
    update(world, mainCam, yaw, pitch, dt, t, look) {
      const p = world.player;
      // sway: hands lag behind fast mouse turns
      if (lastYaw === null) { lastYaw = yaw; lastPitch = pitch; }
      let dy = yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const dp = pitch - lastPitch; lastYaw = yaw; lastPitch = pitch;
      sway.v.x += dy * 6; sway.v.y -= dp * 6;
      spring3(sway, new THREE.Vector3(), dt, 120, 14);

      punchR = Math.max(0, punchR - dt * 5.5); punchL = Math.max(0, punchL - dt * 4); fling = Math.max(0, fling - dt * 3);
      const beat = Math.sin(t * BEAT * Math.PI * 2);
      const bob = look.bobAmp, ph = look.bobPhase;
      const tgt = { L: REST.L.clone(), R: REST.R.clone() };
      tgt.L.y += beat * 0.012 + Math.sin(ph) * 0.05 * bob; tgt.R.y += -beat * 0.012 - Math.sin(ph) * 0.05 * bob;
      tgt.L.z += Math.cos(ph) * 0.06 * bob; tgt.R.z -= Math.cos(ph) * 0.06 * bob;
      if (p.dash) { tgt.L.set(-0.45, -0.5, -0.2); tgt.R.set(0.45, -0.5, -0.2); }
      if (p.slamming) { tgt.L.set(-0.25, 0.25, -0.5); tgt.R.set(0.25, 0.25, -0.5); }
      if (!p.body.onGround && !p.dash && !p.slamming && !p.grapple) { tgt.L.y += 0.08; tgt.R.y += 0.08; tgt.L.x -= 0.05; tgt.R.x += 0.05; }
      if (fling > 0) { tgt.L.y += fling * 0.3; tgt.R.y += fling * 0.3; tgt.L.x -= fling * 0.15; tgt.R.x += fling * 0.15; }
      if (p.lunge || punchR > 0) {
        const k = p.lunge ? 1 : punchR;
        tgt.R.lerp(new THREE.Vector3(0.05, -0.16, -1.15), k);
        tgt.L.lerp(new THREE.Vector3(-0.4, -0.45, -0.35), k * 0.7);
      }
      if (punchL > 0) tgt.L.lerp(new THREE.Vector3(-0.15, -0.05, -0.9), punchL);
      if (p.grapple || (p.anchor && p.ink > 0 && !p.lunge)) {
        // reach toward the ring: the grapple anchor in view space, held at arm's length
        const a = (p.grapple ? p.grapple.anchor : p.anchor).pos;
        const v = new THREE.Vector3(a.x, a.y, a.z).applyMatrix4(mainCam.matrixWorldInverse).normalize();
        const reach = p.grapple ? 1 : 0.25;
        tgt.L.lerp(v.multiplyScalar(0.95).add(new THREE.Vector3(-0.05, -0.05, 0)), reach);
      }
      for (const side of ['L', 'R']) {
        const tg = tgt[side].add(sway.x);
        spring3(arms[side].s, tg, dt, side === 'R' && (p.lunge || punchR > 0.5) ? 900 : 260, side === 'R' && p.lunge ? 40 : 24);
        hoseTo(arms[side], side);
      }
    },
    resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
  };
}
