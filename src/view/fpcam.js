import { renderPos } from '../sim/world.js';

const EYE = 0.62;           // eye height above the body centre
const lerp = (a, b, k) => a + (b - a) * k;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A damped spring: pulls `x` toward `target`. */
function spring(s, target, dt, k = 120, c = 18) {
  const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; }
}

/** First-person camera: interpolated eye, head bob, landing dip, strafe lean, speed FOV. */
/** opts: live settings (fov, speedFov, headBob). */
export function createFpCam(camera, opts = { fov: 90, speedFov: true, headBob: 0.6 }) {
  let phase = 0, bobAmp = 0, speedK = 0;
  const dip = { x: 0, v: 0 }, roll = { x: 0, v: 0 }, fov = { x: opts.fov, v: 0 };
  let punch = 0;

  return {
    reset() { dip.x = dip.v = roll.x = roll.v = 0; punch = 0; },
    onEvent(e, world) {
      if (e.type === 'land') dip.v -= Math.min(6, 1 + Math.abs(world.player.body.vel.y) * 0.1) * 1.2;
      if (e.type === 'slamLand') dip.v -= 9;
      if (e.type === 'strike' || e.type === 'dash') punch = 1;
      if (e.type === 'kill') punch = 1.4;
    },
    update(world, yaw, pitch, dt, shake = { x: 0, y: 0 }) {
      const b = world.player.body, p = renderPos(world);
      const hs = Math.hypot(b.vel.x, b.vel.z);
      // head bob only when running on the ground
      const running = b.onGround && hs > 1 && !world.player.dash;
      bobAmp = lerp(bobAmp, running ? Math.min(1, hs / 14) * opts.headBob : 0, Math.min(1, dt * 10));
      phase += hs * dt * 0.75;
      const bobY = reduced ? 0 : Math.abs(Math.sin(phase)) * 0.06 * bobAmp;
      const bobX = reduced ? 0 : Math.cos(phase) * 0.035 * bobAmp;
      spring(dip, 0, dt, 160, 16);
      // lean into strafes: lateral speed relative to the view
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const lateral = b.vel.x * rx + b.vel.z * rz;
      spring(roll, reduced ? 0 : Math.max(-0.06, Math.min(0.06, -lateral * 0.003)) * opts.headBob, dt, 90, 16);
      speedK = lerp(speedK, Math.max(0, Math.min(1, (hs - 14) / 21)), Math.min(1, dt * 5));
      punch = Math.max(0, punch - dt * 6);
      spring(fov, opts.fov + (opts.speedFov ? 20 * speedK + 6 * punch : 0), dt, 140, 20);

      camera.position.set(p.x + rx * bobX + shake.x, p.y + EYE + bobY + dip.x * Math.max(0.3, opts.headBob) + shake.y, p.z + rz * bobX);
      camera.rotation.set(pitch, yaw + Math.PI, roll.x, 'YXZ');
      if (Math.abs(camera.fov - fov.x) > 0.01) { camera.fov = fov.x; camera.updateProjectionMatrix(); }
      return { speedK, bobPhase: phase, bobAmp };
    },
  };
}
