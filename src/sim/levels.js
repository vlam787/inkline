import { TUNE } from './config.js';

// Forward is -z. A platform is given by its top height and extents.
let n = 0;
const box = (x0, y0, z0, x1, y1, z1, kind = 'solid') =>
  ({ id: `b${n++}`, kind, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] });
/** platform: x half-width w, from zNear to zFar (zFar more negative), top y, 1 m thick */
const plat = (w, zNear, zFar, top, kind = 'solid', thick = 1) => box(-w, top - thick, zNear, w, top, zFar, kind);
const E = (type, x, y, z, facing) => ({ type, pos: [x, y, z], ...(facing !== undefined ? { facing } : {}) });
const HY = TUNE.bodyHalf.y;
const on = top => top + HY;          // enemy center standing on a surface
const gateAt = (z, top) => ({ min: [-1.5, top, z - 0.6], max: [1.5, top + 3.5, z + 0.6] });
const MED = { bronze: 90, silver: 60, gold: 45, ace: 35 };

const firstLine = {
  id: 'first-line', name: 'First Line', startInk: 0, killY: -15, spawn: [0, on(0), 0],
  hint: 'Strike (click) the floating blots to cross the gaps. Kill every enemy to open the gate.',
  blocks: [
    plat(4, 4, -12, 0),
    plat(4, -21, -27, 0),
    plat(3, -36, -41, 1.5),
    plat(3, -50, -56, 1.5),
    plat(5, -65, -80, 1.5),
  ],
  enemies: [
    E('blot', 0, on(0), -9),
    E('blot', 0, 1.8, -16.5),
    E('blot', 0, 3, -31.5),
    E('blot', 1.5, on(1.5), -39),
    E('blot', 0, 3.2, -45.5),
    E('blot', 0, 3.2, -60.5),
  ],
  anchors: [],
  gate: gateAt(-76, 1.5),
  medals: { ...MED },
};

const inkWell = {
  id: 'ink-well', name: 'Ink Well', startInk: 1, killY: -15, spawn: [0, on(0), 0],
  hint: 'Shift = Dash Line. Space in the air = Up Stroke. Each costs 1 Ink; kills refill it.',
  blocks: [
    plat(4, 4, -10, 0),
    plat(5, -10, -50, 0),
    box(-5.5, 0, -14, -5, 3, -50), box(5, 0, -14, 5.5, 3, -50),        // low corridor walls
    box(-2, 0, -26, 2, 1.6, -27),                                       // cover
    box(-2, 0, -38, 2, 1.6, -39),
    plat(4, -74, -84, 2),
    box(-4, 2, -84, 4, 5.5, -85),                                       // high ledge face
    plat(4, -85, -96, 5.5),
    plat(5, -110, -124, 5.5),
  ],
  enemies: [
    E('blot', 0, on(0), -18),
    E('scribbler', -3.5, on(0), -32),
    E('scribbler', 3.5, on(0), -44),
    E('blot', 0, on(0), -47),
    E('floater', 0, 2.5, -57),
    E('floater', 0, 3.5, -64),
    E('floater', 0, 4.5, -71),
    E('blot', 2.5, on(2), -80),
    E('blot', 0, on(5.5), -92),
    E('scribbler', 0, on(5.5), -118),
  ],
  anchors: [],
  gate: gateAt(-121, 5.5),
  medals: { ...MED },
};

const fullPage = {
  id: 'full-page', name: 'Full Page', startInk: 1, killY: -16, spawn: [0, on(0), 0],
  hint: 'Ctrl/C in the air = Scribble Slam: smash scribbled floors. E = Grapple to blue rings.',
  blocks: [
    plat(4, 4, -10, 0),
    plat(6, -10, -30, 0, 'scribble', 0.5),                              // scribble floor over the chamber
    plat(6, -10, -40, -6),                                              // lower chamber floor
    box(-6, -2, -30, 6, 12, -31),                                       // wall: only the lower route passes
    plat(6, -40, -42, -4.5), plat(6, -42, -44, -3), plat(6, -44, -46, -1.5),
    plat(6, -46, -54, 0),
    plat(4, -94, -104, 2),
    plat(3, -110, -114, 3.5),
    plat(5, -120, -132, 2),
  ],
  enemies: [
    E('blot', 0, on(0), -7),
    E('blot', -3, on(-6), -20),
    E('shield', 0, on(-6), -36, 0),
    E('shield', 0, on(0), -51, 0),
    E('blot', 0, on(2), -100),
    E('floater', 0, 4.5, -107),
    E('scribbler', 0, on(3.5), -112),
    E('floater', 0, 4.5, -117),
    E('blot', -3, on(2), -124),
  ],
  anchors: [{ id: 'a1', pos: [0, 7, -64] }, { id: 'a2', pos: [0, 7, -80] }],
  gate: gateAt(-129, 2),
  medals: { ...MED },
};

export const LEVELS = [firstLine, inkWell, fullPage];

const H = TUNE.bodyHalf;
export function validateLevel(l) {
  const probs = [];
  const [sx, sy, sz] = l.spawn;
  for (const b of l.blocks) {
    if (b.kind === 'kill') continue;
    if (sx + H.x > b.min[0] && sx - H.x < b.max[0] && sy + H.y > b.min[1] + 1e-6 && sy - H.y < b.max[1] - 1e-6 &&
        sz + H.z > b.min[2] && sz - H.z < b.max[2]) probs.push(`spawn inside block ${b.id}`);
  }
  if (!l.enemies || l.enemies.length < 1) probs.push('no enemies');
  const g = l.gate;
  if (!g || [0, 1, 2].some(i => !(g.max[i] > g.min[i]))) probs.push('empty gate');
  const m = l.medals;
  if (!(m.bronze > m.silver && m.silver > m.gold && m.gold > m.ace)) probs.push('medals not decreasing');
  const ids = (l.anchors || []).map(a => a.id);
  if (new Set(ids).size !== ids.length) probs.push('duplicate anchor id');
  for (const e of l.enemies || []) if (e.pos[1] <= l.killY) probs.push(`enemy below killY at ${e.pos}`);
  return probs;
}
