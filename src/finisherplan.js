// The Mythic finishers' timings and the shapes they draw over the screen, in screen fractions (0..1 across and
// down). No drawing here: view/mythicfx.js lays these out on its screen layer.

/** how long each finisher runs (ms) and when it lands its big hits (ms, strength) for the screen shake */
export const FINISHER = {
  'x-night': { ms: 3600, kicks: [[2700, 0.4]] },                                // dark, a constellation draws itself, then flares
  'x-ember': { ms: 3400, kicks: [[300, 0.3], [1900, 1]] },                      // the screen burns in, then blows apart
  'x-dragon': { ms: 4600, kicks: [[600, 0.3], [3050, 1.1]] },                   // climbs, turns, dives and crashes
  'x-storm': { ms: 4000, kicks: [[900, 0.3], [1700, 0.4], [2500, 1.1]] },       // a tornado, lightning building, the screen cracks
  'x-void': { ms: 4000, kicks: [[1300, 0.6], [2300, 1.1]] },                    // a black hole, your cut, the warp, then darkness
};

/** a small seeded random source (0..1), so a test can repeat a shape */
export function seeded(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** stars spread over the screen, joined into one figure: { stars: [{x, y, size, at}], lines: [{a, b, at}] }.
 *  at (0..1): when in the drawing each star lights and each line starts */
export function constellation(rng = Math.random) {
  const stars = [];
  // a loose grid of cells, one star near the middle of most, so they spread over the whole view without crowding
  const cols = 5, rows = 3;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const corner = (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1);
    if (!corner && rng() < 0.12) continue;
    // inside its cell; a corner star stays toward its own corner, so the figure always reaches the screen's edges
    const pick = i => (corner ? (i === 0 ? 0.08 + rng() * 0.3 : 0.62 + rng() * 0.3) : 0.15 + rng() * 0.7) + i;
    const x = 0.06 + pick(c) / cols * 0.88, y = 0.08 + pick(r) / rows * 0.8;
    stars.push({ x: +x.toFixed(4), y: +y.toFixed(4), size: rng() < 0.25 ? 2 : 1, at: 0 });
  }
  while (stars.length < 12) stars.push({ x: +(0.12 + rng() * 0.76).toFixed(4), y: +(0.14 + rng() * 0.66).toFixed(4), size: 1, at: 0 });
  // keep apart: a star too near an earlier one moves away from it
  for (let i = 1; i < stars.length; i++) for (let j = 0; j < i; j++) {
    const dx = stars[i].x - stars[j].x, dy = stars[i].y - stars[j].y, d = Math.hypot(dx, dy);
    if (d < 0.09) { const k = (0.095 - d) / Math.max(d, 1e-3); stars[i].x = +Math.min(0.94, Math.max(0.06, stars[i].x + dx * k)).toFixed(4); stars[i].y = +Math.min(0.88, Math.max(0.08, stars[i].y + dy * k)).toFixed(4); }
  }
  // the figure: the shortest tree through every star (drawn outward from the first), and a couple of short loops
  const n = stars.length, dist = (a, b) => Math.hypot(stars[a].x - stars[b].x, stars[a].y - stars[b].y);
  const inTree = new Set([0]), lines = [];
  while (inTree.size < n) {
    let best = null;
    for (const a of inTree) for (let b = 0; b < n; b++) if (!inTree.has(b) && (!best || dist(a, b) < best.d)) best = { a, b, d: dist(a, b) };
    lines.push({ a: best.a, b: best.b }); inTree.add(best.b);
  }
  const have = new Set(lines.map(l => `${Math.min(l.a, l.b)}-${Math.max(l.a, l.b)}`)), extra = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (!have.has(`${a}-${b}`) && dist(a, b) < 0.24) extra.push({ a, b, d: dist(a, b) });
  extra.sort((p, q) => p.d - q.d); for (const e of extra.slice(0, 2)) lines.push({ a: e.a, b: e.b });
  // timing: lines one after another; a star lights as the first line reaches it
  lines.forEach((l, i) => { l.at = +(i / lines.length).toFixed(4); });
  stars.forEach(s => { s.at = 1; }); stars[0].at = 0;
  for (const l of lines) stars[l.b].at = Math.min(stars[l.b].at, +(l.at + 0.6 / lines.length).toFixed(4));
  return { stars, lines };
}

/** cracked glass from a strike at (x, y): rays out to the screen's edges and rings joining them, each with the
 *  time (0..1) it starts to run: [{ kind: 'ray'|'ring'|'branch', pts: [[x, y], ...], at }] */
export function glassCracks(x, y, rng = Math.random) {
  const out = [], n = 9 + Math.floor(rng() * 4), rays = [];
  for (let i = 0; i < n; i++) {
    const a = (i + rng() * 0.6) / n * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    // how far to the screen edge along this heading
    const tx = dx > 0 ? (1 - x) / dx : dx < 0 ? -x / dx : Infinity, ty = dy > 0 ? (1 - y) / dy : dy < 0 ? -y / dy : Infinity, L = Math.min(tx, ty);
    const pts = [[x, y]], steps = 7;
    for (let s = 1; s < steps; s++) { const t = s / steps * L, j = (rng() - 0.5) * 0.04; pts.push([+(x + dx * t - dy * j).toFixed(4), +(y + dy * t + dx * j).toFixed(4)]); }
    pts.push([+Math.min(1, Math.max(0, x + dx * L)).toFixed(4), +Math.min(1, Math.max(0, y + dy * L)).toFixed(4)]);
    rays.push({ a, pts, L }); out.push({ kind: 'ray', pts, at: 0 });
    if (rng() < 0.7) {   // a branch splitting off part way out
      const k = 2 + Math.floor(rng() * 3), [bx, by] = pts[k], ba = a + (rng() < 0.5 ? -1 : 1) * (0.3 + rng() * 0.4), bl = 0.06 + rng() * 0.12;
      out.push({ kind: 'branch', pts: [[bx, by], [+(bx + Math.cos(ba) * bl * 0.5).toFixed(4), +(by + Math.sin(ba) * bl * 0.5 + (rng() - 0.5) * 0.01).toFixed(4)], [+(bx + Math.cos(ba) * bl).toFixed(4), +(by + Math.sin(ba) * bl).toFixed(4)]], at: +(k / 8 * 0.7).toFixed(4) });
    }
  }
  // rings: short straight cracks joining neighbouring rays at a few distances out, like a spider's web in glass
  for (const r of [0.06, 0.14, 0.26]) for (let i = 0; i < rays.length; i++) {
    if (rng() < 0.25) continue;
    const p = rays[i], q = rays[(i + 1) % rays.length], rr = r * (0.85 + rng() * 0.3);
    if (rr > p.L || rr > q.L) continue;
    out.push({ kind: 'ring', pts: [[+(x + Math.cos(p.a) * rr).toFixed(4), +(y + Math.sin(p.a) * rr).toFixed(4)], [+(x + Math.cos(q.a) * rr).toFixed(4), +(y + Math.sin(q.a) * rr).toFixed(4)]], at: +Math.min(1, rr / 0.4).toFixed(4) });
  }
  return out;
}

/** ink thrown at the screen: [{ x, y, r, drops: [{dx, dy, r}], drips: [{dx, len, w}] }] (r and offsets in screen heights) */
export function inkSplats(rng = Math.random) {
  const out = [];
  // one in each region of the screen so it covers the view, then a few more anywhere
  const spots = [[0.15, 0.2], [0.5, 0.15], [0.85, 0.22], [0.12, 0.7], [0.88, 0.68], [0.35, 0.45], [0.66, 0.5], [0.5, 0.82]];
  for (const [sx, sy] of spots) out.push(splat(sx + (rng() - 0.5) * 0.1, sy + (rng() - 0.5) * 0.1, 0.06 + rng() * 0.07, rng));
  for (let i = 0; i < 4; i++) out.push(splat(0.1 + rng() * 0.8, 0.1 + rng() * 0.8, 0.025 + rng() * 0.03, rng));
  return out;
}
function splat(x, y, r, rng) {
  const drops = [], drips = [], nd = 5 + Math.floor(rng() * 6);
  for (let i = 0; i < nd; i++) { const a = rng() * Math.PI * 2, d = r * (1.2 + rng() * 1.6); drops.push({ dx: +(Math.cos(a) * d).toFixed(4), dy: +(Math.sin(a) * d).toFixed(4), r: +(r * (0.08 + rng() * 0.2)).toFixed(4) }); }
  if (r > 0.07) for (let i = 0, k = 1 + Math.floor(rng() * 3); i < k; i++) drips.push({ dx: +((rng() - 0.5) * r * 1.2).toFixed(4), len: +(0.08 + rng() * 0.2).toFixed(4), w: +(r * (0.12 + rng() * 0.1)).toFixed(4) });
  return { x: +x.toFixed(4), y: +y.toFixed(4), r: +r.toFixed(4), drops, drips };
}
