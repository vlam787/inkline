// Watching a ghost in first person: step through its samples and say where its eye was, which way it
// faced, and what it did (as event names, each fired once when it happened).
import { GF, ghostAt, ghostFlags } from './ghost.js';

export const REPLAY_SPEEDS = [0, 0.25, 0.5, 1, 2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createReplay(ghost) {
  return { g: ghost, t: 0, speed: 1, i: 0, prevFlags: GF.ground, prev: null, pitch: 0 };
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
    if (rose(GF.grapple)) events.push('grapple');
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
  return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: rp.pitch, vel, flags: s.flags, events, done: s.done };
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
