// Ghost runs: your best run on each level, recorded as a path and replayed next to you.
// Samples are [elapsed, clock, x, y, z] at GHOST_HZ. `elapsed` is real run time (for playback);
// `clock` is the timer you see (bonus kills take time off it), used for the ahead/behind readout.
export const GHOST_HZ = 30;
const STRIDE = 5;
const r2 = v => Math.round(v * 100) / 100;

export function createRecorder() { return { f: [], next: 0 }; }

export function recordGhost(rec, elapsed, clock, pos) {
  if (elapsed + 1e-9 < rec.next) return;
  rec.f.push(r2(elapsed), r2(clock), r2(pos.x), r2(pos.y), r2(pos.z));
  rec.next += 1 / GHOST_HZ;
}

/** Freeze a recording into a ghost (call on finish, with the final clock time). */
export function finishGhost(rec, time) { return { v: 1, time, n: rec.f.length / STRIDE, f: rec.f.slice() }; }

const S = (g, i, k) => g.f[i * STRIDE + k];

/** Where the ghost is `elapsed` seconds into its run; `done` once it has finished. */
export function ghostAt(g, elapsed) {
  const n = g.n;
  if (elapsed >= S(g, n - 1, 0)) return { x: S(g, n - 1, 2), y: S(g, n - 1, 3), z: S(g, n - 1, 4), done: true };
  let i = Math.max(0, Math.min(n - 2, Math.floor(elapsed * GHOST_HZ)));
  while (i > 0 && S(g, i, 0) > elapsed) i--;
  while (i < n - 2 && S(g, i + 1, 0) <= elapsed) i++;
  const t0 = S(g, i, 0), t1 = S(g, i + 1, 0), a = t1 > t0 ? Math.max(0, Math.min(1, (elapsed - t0) / (t1 - t0))) : 0;
  const L = k => S(g, i, k) + (S(g, i + 1, k) - S(g, i, k)) * a;
  return { x: L(2), y: L(3), z: L(4), done: false };
}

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

const key = id => `inkline.ghost.${id}`;
export function loadGhost(id, storage) {
  try {
    const raw = storage && storage.getItem(key(id));
    if (!raw) return null;
    const g = JSON.parse(raw);
    if (!g || g.v !== 1 || !Array.isArray(g.f) || g.f.length < STRIDE * 2 || typeof g.time !== 'number') return null;
    g.n = Math.floor(g.f.length / STRIDE);
    return g;
  } catch { return null; }
}
/** Store the ghost if it beats the saved one. Returns true when stored. */
export function saveGhost(id, g, storage) {
  try {
    const cur = loadGhost(id, storage);
    if (cur && cur.time <= g.time) return false;
    storage.setItem(key(id), JSON.stringify({ v: 1, time: g.time, f: g.f }));
    return true;
  } catch { return false; }
}
