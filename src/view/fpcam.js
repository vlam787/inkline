import { renderPos } from '../sim/world.js';

const EYE = 0.48;           // eye height above the body centre: low, so the ground rushes past
const lerp = (a, b, k) => a + (b - a) * k;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A damped spring: pulls `x` toward `target`. */
function spring(s, target, dt, k = 120, c = 18) {
  const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; }
}

/** First-person camera: interpolated eye, head bob, landing dip, strafe lean, speed FOV. */
/** opts: live settings (fov, speedFov, headBob). */
export function createFpCam(camera, opts = { fov: 90, speedFov: true, headBob: 0.6, shake: 0.8 }) {
  let phase = 0, bobAmp = 0, speedK = 0;
  const dip = { x: 0, v: 0 }, roll = { x: 0, v: 0 }, fov = { x: opts.fov, v: 0 };
  let punch = 0, rushT = 0, t = 0;

  return {
    // a restart starts from rest: the speed view (wide FOV, rush, buzz) and the head bob drop at once, nothing carries over
    reset() {
      dip.x = dip.v = roll.x = roll.v = 0; punch = 0; rushT = 0; speedK = 0; bobAmp = 0;
      fov.x = opts.fov; fov.v = 0; camera.fov = opts.fov; camera.updateProjectionMatrix();
    },
    onEvent(e, world) {
      if (e.type === 'land') dip.v -= Math.min(6, 1 + Math.abs(world.player.body.vel.y) * 0.1) * 1.2;
      if (e.type === 'slamLand') dip.v -= 9;
      if (e.type === 'mantle') dip.v -= 3;
      if (e.type === 'strike' || e.type === 'dash' || e.type === 'grapple') { punch = 1.2; rushT = 0.3; }
      if (e.type === 'kill' || e.type === 'pierce') punch = 1.6;
      if (e.type === 'dash') roll.v += (Math.random() < 0.5 ? -1 : 1) * 0.5;
    },
    update(world, yaw, pitch, dt, shake = { x: 0, y: 0 }) {
      const b = world.player.body, p = renderPos(world);
      const hs = Math.hypot(b.vel.x, b.vel.z);
      // head bob only when running on the ground
      const running = b.onGround && hs > 1 && !world.player.dash;
      bobAmp = lerp(bobAmp, running ? Math.min(1, hs / 14) * opts.headBob : 0, Math.min(1, dt * 10));
      phase += hs * dt * 0.9;
      t += dt; rushT = Math.max(0, rushT - dt);
      const bobY = reduced ? 0 : Math.abs(Math.sin(phase)) * 0.06 * bobAmp;
      const bobX = reduced ? 0 : Math.cos(phase) * 0.035 * bobAmp;
      spring(dip, 0, dt, 160, 16);
      // lean into strafes: lateral speed relative to the view
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const lateral = b.vel.x * rx + b.vel.z * rz;
      spring(roll, reduced ? 0 : Math.max(-0.06, Math.min(0.06, -lateral * 0.003)) * opts.headBob, dt, 90, 16);
      // how fast it *looks*: starts at a jog and tops out well below max speed, boosted by dashes and strikes
      const P = world.player, moving = P.dash || P.lunge || P.grapple;
      const target = Math.max(0, Math.min(1, (hs - 8) / 18)) + (moving || rushT > 0 ? 0.45 : 0);
      speedK = lerp(speedK, Math.min(1, target), Math.min(1, dt * (target > speedK ? 9 : 4)));
      punch = Math.max(0, punch - dt * 4.5);
      spring(fov, opts.fov + (opts.speedFov ? 24 * speedK + 9 * punch : 0), dt, 160, 18);
      // a fine high-frequency buzz at speed, like wind on the body
      const buzz = reduced ? 0 : 0.009 * speedK * speedK * (opts.shake ?? 0.8);
      const bx = Math.sin(t * 61) * buzz, by = Math.sin(t * 47 + 1) * buzz;

      camera.position.set(p.x + rx * bobX + shake.x + bx, p.y + EYE + bobY + dip.x * Math.max(0.3, opts.headBob) + shake.y + by, p.z + rz * bobX);
      camera.rotation.set(pitch + (shake.p || 0), yaw + Math.PI, roll.x + (shake.r || 0), 'YXZ');
      if (Math.abs(camera.fov - fov.x) > 0.01) { camera.fov = fov.x; camera.updateProjectionMatrix(); }
      return { speedK, bobPhase: phase, bobAmp, hs };
    },
  };
}
