// Ghost runs: your best run on each level, recorded and replayed next to you.
// v3 samples are [elapsed, clock, x, y, z, yaw, flags, pitch] at GHOST_HZ (v2 had no pitch, v1 no yaw/flags either).
// `elapsed` is real run time (for playback); `clock` is the timer you see (bonus kills take time off it).
export const GHOST_HZ = 30;
/** what the runner was doing; kill/bonus/gate are "happened since the last sample" (gate: the exit opened) */
export const GF = { ground: 1, dash: 2, lunge: 4, slam: 8, grapple: 16, kill: 32, bonus: 64, airJump: 128, hook: 256, gate: 512 };
const r2 = v => Math.round(v * 100) / 100;
const STICKY = GF.kill | GF.bonus | GF.airJump | GF.hook | GF.gate;   // hook: "the hook caught since the last sample" (a quick tap fits between two)

// hooks: where each grapple caught, [elapsed, x, y, z, ...], so a replay can draw the rope
export function createRecorder() { return { f: [], next: 0, pend: 0, hooks: [] }; }

export function recordGhost(rec, elapsed, clock, pos, yaw = 0, flags = 0, pitch = 0) {
  rec.pend |= flags & STICKY;
  if (elapsed + 1e-9 < rec.next) return;
  rec.f.push(r2(elapsed), r2(clock), r2(pos.x), r2(pos.y), r2(pos.z), r2(yaw), (flags & ~STICKY) | rec.pend, r2(pitch));
  rec.pend = 0;
  rec.next += 1 / GHOST_HZ;
}

/** Freeze a recording into a ghost (call on finish, with the final clock time). look: what the runner wore
 *  (lookOf in cosmetics.js: item ids or null), so whoever races or watches the run sees it that way. */
export function finishGhost(rec, time, look = null) { return { v: 3, time, stride: 8, n: rec.f.length / 8, f: rec.f.slice(), hooks: (rec.hooks || []).map(r2), look: cleanLook(look || {}) }; }
const lookId = v => (typeof v === 'string' && /^[a-z0-9-]{1,24}$/.test(v) ? v : null);
/** a ghost's look with only well-formed ids kept (the view still ignores any it doesn't know): everything that
 *  shows in a replay, so a run always looks the way its runner wore it, never the way the watcher does.
 *  Older replays kept only skin and trail; the rest read as null (the usual look). */
const cleanMastery = m => { const out = {}; if (m && typeof m === 'object' && !Array.isArray(m)) for (const [w, id] of Object.entries(m).slice(0, 16)) if (lookId(w) && lookId(id)) out[w] = id; return out; };
const cleanLook = l => ({ skin: lookId(l.skin), trail: lookId(l.trail), burst: lookId(l.burst), finish: lookId(l.finish), gate: lookId(l.gate), mythic: lookId(l.mythic), mastery: cleanMastery(l.mastery) });

const S = (g, i, k) => (k < g.stride ? g.f[i * g.stride + k] : 0);
const angLerp = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

/** Where the ghost is `elapsed` seconds into its run, which way it faces, and what it was doing (sample index i). */
export function ghostAt(g, elapsed) {
  const n = g.n;
  if (elapsed >= S(g, n - 1, 0)) return { x: S(g, n - 1, 2), y: S(g, n - 1, 3), z: S(g, n - 1, 4), yaw: S(g, n - 1, 5), pitch: g.stride >= 8 ? S(g, n - 1, 7) : null, flags: S(g, n - 1, 6), clock: g.stride > 1 ? S(g, n - 1, 1) : S(g, n - 1, 0), i: n - 1, done: true };
  let i = Math.max(0, Math.min(n - 2, Math.floor(elapsed * GHOST_HZ)));
  while (i > 0 && S(g, i, 0) > elapsed) i--;
  while (i < n - 2 && S(g, i + 1, 0) <= elapsed) i++;
  const t0 = S(g, i, 0), t1 = S(g, i + 1, 0), a = t1 > t0 ? Math.max(0, Math.min(1, (elapsed - t0) / (t1 - t0))) : 0;
  const L = k => S(g, i, k) + (S(g, i + 1, k) - S(g, i, k)) * a;
  // the clock (what the timer showed): it jumps back on a bonus kill, so take the earlier sample's and run it on, never lerp across a jump
  const clock = S(g, i, 1) + Math.max(0, Math.min(elapsed - t0, S(g, i + 1, 1) - S(g, i, 1)));
  return { x: L(2), y: L(3), z: L(4), yaw: angLerp(S(g, i, 5), S(g, i + 1, 5), a), pitch: g.stride >= 8 ? L(7) : null, flags: S(g, i, 6), clock, i, done: false };
}
/** Flags of sample i (for scanning events between two playback points). */
export const ghostFlags = (g, i) => S(g, i, 6);

/**
 * How you compare with the ghost at this spot: find the ghost sample nearest to you (searching
 * forward from the last match, so loops in the path don't confuse it) and compare clocks there.
 * delta < 0: you are ahead. Pass the returned idx back in next time.
 */
export function ghostProgress(g, pos, clock, from = 0) {
  let best = from, bd = Infinity;
  const lo = Math.max(0, from - 15), hi = Math.min(g.n - 1, from + GHOST_HZ * 4);
  for (let i = lo; i <= hi; i++) {
    const dx = S(g, i, 2) - pos.x, dy = S(g, i, 3) - pos.y, dz = S(g, i, 4) - pos.z, d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return { idx: best, delta: clock - S(g, best, 1), dist: Math.sqrt(bd) };
}

/** Every sample's position, for drawing the ghost's whole path. */
export function ghostPath(g) { const out = []; for (let i = 0; i < g.n; i++) out.push([S(g, i, 2), S(g, i, 3), S(g, i, 4)]); return out; }

/** Longest ghost kept: 10 minutes of samples. */
export const GHOST_MAX_SAMPLES = GHOST_HZ * 600;
/** Check a stored or downloaded ghost ({v, time, f}) and make it ready to play; null if malformed. */
export function parseGhost(g) {
  if (!g || typeof g !== 'object' || !Array.isArray(g.f) || typeof g.time !== 'number' || !Number.isFinite(g.time)) return null;
  const stride = g.v === 3 ? 8 : g.v === 2 ? 7 : g.v === 1 ? 5 : 0;
  if (!stride || g.f.length < stride * 2 || g.f.length > stride * GHOST_MAX_SAMPLES) return null;
  if (!g.f.every(x => typeof x === 'number' && Number.isFinite(x))) return null;
  // hook points are optional (older replays have none); a malformed list is dropped, not the whole ghost
  const hooks = Array.isArray(g.hooks) && g.hooks.length % 4 === 0 && g.hooks.length <= 4 * 2000 && g.hooks.every(x => typeof x === 'number' && Number.isFinite(x)) ? g.hooks : [];
  const look = g.look && typeof g.look === 'object' ? cleanLook(g.look) : null;   // older replays have none
  return { v: g.v, time: g.time, stride, n: Math.floor(g.f.length / stride), f: g.f, hooks, look };
}

const key = id => `inkline.ghost.${id}`;
export function loadGhost(id, storage) {
  try {
    const raw = storage && storage.getItem(key(id));
    return raw ? parseGhost(JSON.parse(raw)) : null;
  } catch { return null; }
}
/** Store the ghost if it beats the saved one. Returns true when stored. */
export function saveGhost(id, g, storage) {
  try {
    const cur = loadGhost(id, storage);
    if (cur && cur.time <= g.time) return false;
    storage.setItem(key(id), JSON.stringify({ v: g.v || 2, time: g.time, f: g.f }));
    return true;
  } catch { return false; }
}
