// The little map the level select shows when you hover a stage (view/stagepeek.js draws it).
// A tilted overhead view: the course is turned so it runs from the spawn (left) to the gate (right),
// then every block is drawn as a box seen from slightly above. It also frames the 3D orbit (view/stageorbit.js). No DOM or three.js here, so it can be tested.

const TILT = 0.7;   // how much of the ground's depth shows (0 = a side view, 1 = straight down)
const RISE = 0.8;   // how tall heights look on screen

/** the way the course runs, as an angle in the x-z plane: along the main direction of the floor, pointing from the
 *  spawn's end towards the gate's end (so a course that doubles back still fills a wide box) */
export function stageAxis(level) {
  const s = level.spawn, g = level.gate;
  let n = 0, mx = 0, mz = 0;
  const pts = level.blocks.map(b => { const area = Math.max(1, (b.max[0] - b.min[0]) * (b.max[2] - b.min[2])); return [(b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2, area]; });
  for (const [x, z, w] of pts) { n += w; mx += x * w; mz += z * w; }
  mx /= n || 1; mz /= n || 1;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z, w] of pts) { sxx += w * (x - mx) ** 2; szz += w * (z - mz) ** 2; sxz += w * (x - mx) * (z - mz); }
  let a = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const gx = (g.min[0] + g.max[0]) / 2, gz = (g.min[2] + g.max[2]) / 2;
  if (!pts.length) a = Math.atan2(gz - s[2], gx - s[0]);
  if ((gx - s[0]) * Math.cos(a) + (gz - s[2]) * Math.sin(a) < 0) a += Math.PI;
  return a;
}

/** turn the level so its long axis runs left to right (spawn end on the left). u is along the course, v across it;
 *  the far side is -v, which is what a camera on the +v side looking back at the course sees (view/stageorbit.js) */
function frame(level) {
  const s = level.spawn, a = stageAxis(level), c = Math.cos(a), sn = Math.sin(a);
  return (x, y, z) => {
    const dx = x - s[0], dz = z - s[2];
    const u = dx * c + dz * sn, v = dz * c - dx * sn;
    return [u, v * TILT - y * RISE, -v];   // third value: how far away (bigger = further), for drawing back to front
  };
}

/** the middle of a level and how big it is, for framing a camera on it */
export function stageBounds(level) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const grow = p => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } };
  for (const b of level.blocks) { grow(b.min); grow(b.max); }
  grow(level.gate.min); grow(level.gate.max); grow(level.spawn);
  const c = lo.map((v, i) => (v + hi[i]) / 2);
  let r = 0;
  for (const b of level.blocks) for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) r = Math.max(r, Math.hypot(x - c[0], y - c[1], z - c[2]));
  return { center: c, radius: Math.max(4, r), minY: lo[1] };
}

export const ORBIT = { turn: 16, startEl: 64, el: 28, sway: 5, swoop: [0.35, 1.8] };
const smooth = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** the camera t seconds into a peek: it opens on the overview (high, the course left to right), swoops down,
 *  then circles the stage once every ORBIT.turn seconds. az in radians from the overview's side, el in degrees */
export function orbitPose(t) {
  const [a, b] = ORBIT.swoop, k = smooth((t - a) / (b - a));
  // the turn eases in: its angle is the integral of a speed that ramps from 0 to full over the swoop
  const w = 2 * Math.PI / ORBIT.turn, ramp = b - a;
  const az = t <= a ? 0 : t >= b ? w * (ramp / 2 + (t - b)) : w * ((t - a) ** 2 / (2 * ramp));
  return { az, el: ORBIT.startEl + (ORBIT.el - ORBIT.startEl) * k + ORBIT.sway * Math.sin(az) * k };
}

/** the outline of a set of 2D points (gift wrap, fine for 8 corners) */
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/**
 * Everything the preview draws, already fitted into a w x h box (with `pad` px of margin).
 * shapes: back to front, each { kind, body (silhouette), top (top face) }; plus enemy, anchor, spawn and gate points.
 */
export function stageMap(level, w, h, pad = 10) {
  const P = frame(level), raw = [];
  for (const b of level.blocks) {
    const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const top = corners.map(([x, z]) => P(x, y1, z)), bot = corners.map(([x, z]) => P(x, y0, z));
    const depth = top.reduce((s, q) => s + q[2], 0) / 4;
    raw.push({ kind: b.kind, top: top.map(q => [q[0], q[1]]), body: hull([...top, ...bot].map(q => [q[0], q[1]])), depth, height: y1 });
  }
  for (const r of level.ramps || []) {
    const ys = [r.y0, r.y0, r.y1, r.y1];
    const top = r.corners.map((c, i) => P(c[0], ys[i], c[1]));
    const bot = r.corners.map((c, i) => P(c[0], Math.min(r.y0, r.y1) - 1, c[1]));
    raw.push({ kind: 'ramp', top: top.map(q => [q[0], q[1]]), body: hull([...top, ...bot].map(q => [q[0], q[1]])), depth: top.reduce((s, q) => s + q[2], 0) / 4, height: Math.max(r.y0, r.y1) });
  }
  // far ones first; at the same distance, lower ones first so a tall block covers the floor beside it
  raw.sort((a, b) => b.depth - a.depth || a.height - b.height);
  const pt = p => { const q = P(p[0], p[1], p[2]); return [q[0], q[1]]; };
  const g = level.gate;
  const gate = [pt([(g.min[0] + g.max[0]) / 2, g.min[1], (g.min[2] + g.max[2]) / 2]), pt([(g.min[0] + g.max[0]) / 2, g.max[1], (g.min[2] + g.max[2]) / 2])];
  const enemies = level.enemies.map(e => ({ type: e.type, at: pt(e.pos), bonus: !!e.bonus }));
  const anchors = (level.anchors || []).map(a => pt(a.pos));
  const spawn = pt(level.spawn);

  // fit: one scale for both axes so nothing is squashed
  const xs = [], ys = [];
  for (const s of raw) for (const q of s.body) { xs.push(q[0]); ys.push(q[1]); }
  for (const q of [...gate, ...anchors, spawn, ...enemies.map(e => e.at)]) { xs.push(q[0]); ys.push(q[1]); }
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / Math.max(1e-6, maxX - minX), (h - 2 * pad) / Math.max(1e-6, maxY - minY));
  const ox = (w - (maxX - minX) * k) / 2 - minX * k, oy = (h - (maxY - minY) * k) / 2 - minY * k;
  const fit = q => [q[0] * k + ox, q[1] * k + oy];
  return {
    scale: k,
    used: (maxY - minY) * k + 2 * pad,   // how tall the drawing is, so a long thin course can use a shorter box
    shapes: raw.map(s => ({ kind: s.kind, body: s.body.map(fit), top: s.top.map(fit) })),
    enemies: enemies.map(e => ({ ...e, at: fit(e.at) })),
    anchors: anchors.map(fit),
    spawn: fit(spawn),
    gate: gate.map(fit),
  };
}

/** one line about the stage for under the map */
export function stageFacts(level) {
  const kills = level.enemies.filter(e => !e.bonus).length, bonus = level.enemies.length - kills;
  const parts = [`${kills} ${kills === 1 ? 'enemy' : 'enemies'}`];
  if (bonus) parts.push(`${bonus} bonus`);
  if ((level.anchors || []).length) parts.push(`${level.anchors.length} hook ${level.anchors.length === 1 ? 'point' : 'points'}`);
  parts.push(`${level.startInk} Ink`);
  return parts.join(' · ');
}
