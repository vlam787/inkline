// Watching a ghost in first person: step through its samples and say where its eye was, which way it
// faced, and what it did (as event names, each fired once when it happened).
import { GF, ghostAt, ghostFlags } from './ghost.js';
import { rayHit } from './targeting.js';
import { TUNE } from './config.js';

export const REPLAY_SPEEDS = [0, 0.25, 0.5, 1, 2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** blocks: the level's, to guess where the hook caught in an older replay that did not record it */
export function createReplay(ghost, blocks = []) {
  return { g: ghost, blocks, t: 0, speed: 1, i: 0, prevFlags: GF.ground, prev: null, pitch: 0, hook: null, hookUntil: 0 };
}

const at = (g, i, k) => g.f[Math.max(0, Math.min(g.n - 1, i)) * g.stride + k];
/** where the hook caught at sample i: the recorded point nearest in time, else a guess from how the runner was yanked */
function hookPoint(rp, i) {
  const g = rp.g, t = at(g, i, 0), H = g.hooks || [];
  let best = null, bd = 0.12;
  for (let k = 0; k < H.length; k += 4) { const d = Math.abs(H[k] - t); if (d < bd) { bd = d; best = { x: H[k + 1], y: H[k + 2], z: H[k + 3] }; } }
  if (best) return best;
  // older replays: the hook yanks you toward it, so the change in velocity (less gravity) points at it
  const vel = (a, b) => { const dt = Math.max(1e-3, at(g, b, 0) - at(g, a, 0)); return [2, 3, 4].map(k => (at(g, b, k) - at(g, a, k)) / dt); };
  const vb = vel(i - 2, i), va = vel(i, i + 2), span = (at(g, i + 2, 0) - at(g, i - 2, 0)) / 2;
  const d = [va[0] - vb[0], va[1] - vb[1] + TUNE.gravity * span, va[2] - vb[2]], L = Math.hypot(...d);
  if (L < 1e-3) return null;
  const o = { x: at(g, i, 2), y: at(g, i, 3), z: at(g, i, 4) }, u = d.map(v => v / L), R = TUNE.grappleRange;
  const far = { x: o.x + u[0] * R, y: o.y + u[1] * R, z: o.z + u[2] * R };
  const f = rayHit(o, far, rp.blocks || []), k = f === null ? 8 / R : f;
  return { x: o.x + u[0] * R * k, y: o.y + u[1] * R * k, z: o.z + u[2] * R * k };
}

/**
 * Advance by dt (scaled by rp.speed). Returns { x, y, z, yaw, pitch, vel, flags, events, done }.
 * events: 'strike' | 'kill' | 'bonus' | 'dash' | 'slam' | 'grapple' | 'jump' | 'airJump' | 'land'
 */
export function stepReplay(rp, dt) {
  const g = rp.g, step = dt * rp.speed, events = [];
  rp.t = Math.min(rp.t + step, ghostEndTime(g));
  const s = ghostAt(g, rp.t);
  // everything the ghost did between the last sample read and this one
  for (let i = rp.i + 1; i <= s.i; i++) {
    const f = ghostFlags(g, i), pf = rp.prevFlags;
    const rose = bit => (f & bit) && !(pf & bit);
    if (rose(GF.lunge)) events.push('strike');
    if (f & GF.kill) events.push('kill');
    if (f & GF.bonus) events.push('bonus');
    if (rose(GF.dash)) events.push('dash');
    if (rose(GF.slam)) events.push('slam');
    if (rose(GF.grapple) || (f & GF.hook)) {
      events.push('grapple');
      rp.hook = hookPoint(rp, i);
      rp.hookUntil = ghostFlags(g, i) & GF.grapple ? 0 : at(g, i, 0) + 0.15;   // a tap shorter than a sample: show it briefly
    }
    if (f & GF.airJump) events.push('airJump');
    else if ((pf & GF.ground) && !(f & GF.ground) && !(f & (GF.dash | GF.lunge | GF.grapple))) events.push('jump');
    if ((f & GF.ground) && !(pf & GF.ground)) events.push('land');
    rp.prevFlags = f;
  }
  if (s.i > rp.i) rp.i = s.i;
  // velocity over the last 1/30 s of the ghost's own time (so it is the same at any playback speed)
  const back = ghostAt(g, Math.max(0, rp.t - 1 / 30)), span = Math.max(1e-3, rp.t - Math.max(0, rp.t - 1 / 30));
  const vel = rp.t > 0 ? { x: (s.x - back.x) / span, y: (s.y - back.y) / span, z: (s.z - back.z) / span } : { x: 0, y: 0, z: 0 };
  // look where you are going: a little up when rising, down when falling, more for a slam
  const hs = Math.hypot(vel.x, vel.z);
  const want = (s.flags & GF.slam) ? -0.55 : clamp(Math.atan2(vel.y, Math.max(6, hs)) * 0.7, -0.45, 0.4);
  if (step > 0) rp.pitch += (want - rp.pitch) * Math.min(1, step * 8);
  if (rp.hook && !(s.flags & GF.grapple) && rp.t > rp.hookUntil) rp.hook = null;
  return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: rp.pitch, vel, flags: s.flags, clock: s.clock, events, done: s.done, hook: rp.hook };
}

export const ghostEndTime = g => g.f[(g.n - 1) * g.stride];

/** The enemy a replayed kill cuts: the nearest one still alive within reach of the ghost, or null. */
export function enemyCutAt(enemies, pos, reach = 9) {
  let best = null, bd = reach;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - pos.x, e.pos.y - pos.y, e.pos.z - pos.z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
