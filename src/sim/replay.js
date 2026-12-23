// Watching a ghost in first person: step through its samples and say where its eye was, which way it
// faced, and what it did (as event names, each fired once when it happened).
import { GF, GHOST_HZ, ghostAt, ghostFlags } from './ghost.js';
import { rayHit } from './targeting.js';
import { TUNE } from './config.js';

export const REPLAY_SPEEDS = [0, 0.25, 0.5, 1, 2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** blocks and anchors (rings): the level's, to work out where the hook caught in an older replay that did not record it */
export function createReplay(ghost, blocks = [], anchors = []) {
  return { g: ghost, blocks, anchors, t: 0, speed: 1, i: 0, prevFlags: GF.ground, prev: null, pitch: 0, hook: null, hookUntil: 0 };
}

const at = (g, i, k) => g.f[Math.max(0, Math.min(g.n - 1, i)) * g.stride + k];
/** where the hook caught at sample i: the recorded point nearest in time, else a guess from how the runner was yanked */
function hookPoint(rp, i) {
  const g = rp.g, t = at(g, i, 0), H = g.hooks || [];
  let best = null, bd = 0.12;
  for (let k = 0; k < H.length; k += 4) { const d = Math.abs(H[k] - t); if (d < bd) { bd = d; best = { x: H[k + 1], y: H[k + 2], z: H[k + 3] }; } }
  if (best) return best;
  // older replays have no points: work out the aim from the samples
  const vel = (a, b) => { const dt = Math.max(1e-3, at(g, b, 0) - at(g, a, 0)); return [2, 3, 4].map(k => (at(g, b, k) - at(g, a, k)) / dt); };
  const groundAt = k => ghostFlags(g, Math.max(0, Math.min(g.n - 1, k))) & GF.ground;
  const j = !groundAt(i - 1) && groundAt(i + 2) ? i + 1 : i + 2;      // pulled down onto the floor: read the pull before the landing ate it
  const vb = vel(i - 2, i), va = vel(i, j), span = (at(g, j, 0) - at(g, i - 2, 0)) / 2;
  const d = [va[0] - vb[0], va[1] - vb[1] + TUNE.gravity * span, va[2] - vb[2]];
  const o = { x: at(g, i, 2), y: at(g, i, 3), z: at(g, i, 4) };     // about where the hook was fired from
  // on the ground the floor eats any downward pull: still grounded after it and not lifted, the hook went into the
  // floor in front, along the way the runner faced, and the steeper it pointed down the less it pushed them on
  const pinned = groundAt(i - 1) && groundAt(i + 1) && va[1] - vb[1] < 1;
  let u, eye = o;
  if (pinned) {
    let hx = d[0], hz = d[2];
    if (g.stride >= 7) { const yaw = at(g, i - 1, 5), fx = Math.sin(yaw), fz = Math.cos(yaw); if (fx * d[0] + fz * d[2] > -0.5) { hx = fx; hz = fz; } }
    const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
    const pitch = -Math.acos(clamp((d[0] * hx + d[2] * hz - 2.5) / TUNE.grappleYank, 0.17, 0.94));
    u = [hx * Math.cos(pitch), Math.sin(pitch), hz * Math.cos(pitch)]; eye = { x: o.x, y: o.y + 0.6, z: o.z };
  } else {
    // in the air the yank shows whole: the change in velocity (less gravity) points at the hook
    const L = Math.hypot(...d); if (L < 1e-3) return null;
    u = d.map(v => v / L);
  }
  const R = TUNE.grappleRange;
  // a ring in the aim cone wins, as it does in play
  let ring = null, rc = Math.cos(TUNE.grappleConeDeg * Math.PI / 180) - 0.15;
  for (const a of rp.anchors || []) {
    const t = [a.pos.x - o.x, a.pos.y - o.y, a.pos.z - o.z], L = Math.hypot(...t);
    if (L > R || L < 1e-3) continue;
    const c = (t[0] * u[0] + t[1] * u[1] + t[2] * u[2]) / L;
    if (c > rc) { rc = c; ring = a.pos; }
  }
  if (ring) return { ...ring };
  const far = { x: eye.x + u[0] * R, y: eye.y + u[1] * R, z: eye.z + u[2] * R };
  const f = rayHit(eye, far, rp.blocks || []), k = f === null ? 8 / R : f;
  return { x: eye.x + u[0] * R * k, y: eye.y + u[1] * R * k, z: eye.z + u[2] * R * k };
}

/**
 * Where an older replay's runner (no pitch saved) was most likely looking. Runners look at what they are about to use:
 * a strike flies straight at its target, so its path shows the aim, and they were already looking there a moment
 * before; a hook looks at where it caught; otherwise they look at where they are about to be.
 */
function guessPitch(rp, s, vel) {
  const g = rp.g, eyeY = s.y + 0.6;
  const toward = (x, y, z) => clamp(Math.atan2(y - eyeY, Math.max(1.5, Math.hypot(x - s.x, z - s.z))), -1.2, 1.2);
  if (s.flags & GF.lunge) return { want: clamp(Math.atan2(vel.y, Math.max(1e-3, Math.hypot(vel.x, vel.z))), -1.2, 1.2), snap: true };
  if (s.flags & GF.slam) return { want: -0.9, snap: true };
  if (rp.hook) return { want: toward(rp.hook.x, rp.hook.y, rp.hook.z), snap: true };
  const lead = Math.round(0.45 * GHOST_HZ);
  for (let i = s.i + 1; i < Math.min(g.n, s.i + 1 + lead); i++) {
    const f = ghostFlags(g, i);
    if (f & GF.lunge) {
      // the strike's end is where its target was (the body meets it at about its own height)
      let j = i; while (j < g.n - 1 && j < i + GHOST_HZ && (ghostFlags(g, j + 1) & GF.lunge)) j++;
      return { want: toward(at(g, j, 2), at(g, j, 3), at(g, j, 4)), snap: true };
    }
    if ((f & GF.hook) || ((f & GF.grapple) && !(ghostFlags(g, i - 1) & GF.grapple))) {
      const hp = hookPoint(rp, i); if (hp) return { want: toward(hp.x, hp.y, hp.z), snap: true };
    }
  }
  // nothing to aim at: the way ahead, softened (people look a little ahead of their feet, not up every slope)
  const f = ghostAt(g, rp.t + (s.flags & GF.ground ? 0.6 : 0.25));   // in the air, nearer: the arc, not the landing
  return { want: clamp(toward(f.x, f.y + 0.6, f.z) * 0.8, -0.6, 0.45), snap: false };
}

/**
 * Advance by dt (scaled by rp.speed). Returns { x, y, z, yaw, pitch, vel, flags, events, done }.
 * events: 'strike' | 'kill' | 'bonus' | 'gateOpen' | 'dash' | 'slam' | 'grapple' | 'jump' | 'airJump' | 'land'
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
    if (f & GF.gate) events.push('gateOpen');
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
  // a replay saved with the runner's own pitch looks exactly where they looked; older ones guess it
  if (s.pitch !== null && s.pitch !== undefined) rp.pitch = s.pitch;
  else if (step > 0) { const { want, snap } = guessPitch(rp, s, vel); rp.pitch += (want - rp.pitch) * Math.min(1, step * (snap ? 16 : 8)); }
  if (rp.hook && !(s.flags & GF.grapple) && rp.t > rp.hookUntil) rp.hook = null;
  return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: rp.pitch, vel, flags: s.flags, clock: s.clock, events, done: s.done, hook: rp.hook };
}

export const ghostEndTime = g => g.f[(g.n - 1) * g.stride];

/** should a replay open the exit now: the run recorded the moment it opened, or (an older replay, which didn't
 *  record it) the runner has reached the exit, which must have been open for the run to finish. Replayed kills
 *  alone can't tell: a sample keeps one kill however many happened, and a far kill (a deflected shot) has no enemy near. */
export function replayGate(events, pos, gate) {
  if (events.includes('gateOpen')) return true;
  const H = TUNE.bodyHalf;
  return !!gate && pos.x + H.x > gate.min[0] && pos.x - H.x < gate.max[0] && pos.y + H.y > gate.min[1] &&
    pos.y - H.y < gate.max[1] && pos.z + H.z > gate.min[2] && pos.z - H.z < gate.max[2];
}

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
