import { TUNE } from './config.js';
import { sub, len, dot, norm } from './vec.js';

/** Entry/exit fractions (0..1) of segment o+dir*t through block bl, or null. */
function segEnter(o, dir, bl) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dir[i]) < 1e-9) {
      if (o[i] < bl.min[i] || o[i] > bl.max[i]) return null;
      continue;
    }
    let ta = (bl.min[i] - o[i]) / dir[i], tb = (bl.max[i] - o[i]) / dir[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}
const solidish = bl => !bl.broken && bl.kind !== 'kill' && bl.kind !== 'barrier';   // an edge's barrier blocks the body, never sight or hooks

/** Segment a→b against block AABBs (slab test). Kill blocks and broken blocks don't block sight. */
export function lineOfSight(a, b, blocks) {
  const d = sub(b, a);
  if (len(d) < 1e-6) return true;
  const o = [a.x, a.y, a.z], dir = [d.x, d.y, d.z];
  for (const bl of blocks) {
    if (!solidish(bl)) continue;
    const r = segEnter(o, dir, bl);
    // ignore touches at the very ends (target standing on a block, etc.)
    if (r && r[1] > 0.001 && r[0] < 0.999) return false;
  }
  return true;
}

/** Nearest fraction along a→b where it enters a solid block, or null. */
export function rayHit(a, b, blocks) {
  const d = sub(b, a), o = [a.x, a.y, a.z], dir = [d.x, d.y, d.z];
  let best = null;
  for (const bl of blocks) {
    if (!solidish(bl)) continue;
    const r = segEnter(o, dir, bl);
    if (r && (best === null || r[0] < best)) best = r[0];
  }
  return best;
}

const STICKY = 1.25; // a held target stays picked until it leaves a cone this much wider

/** Angle (degrees) between forward and the direction to p, and the distance; null if out of range. */
function aimOf(origin, f, p, range) {
  const to = sub(p, origin), d = len(to);
  if (d > range || d < 1e-6) return null;
  return { ang: Math.acos(Math.max(-1, Math.min(1, dot(to, f) / d))) * 180 / Math.PI, d };
}

/** Best item in the cone: closest to the crosshair first, distance second. */
function pickInCone(origin, forward, items, blocks, range, coneDeg, ok, keep = null) {
  const f = norm(forward);
  if (keep && items.includes(keep) && ok(keep)) {
    const a = aimOf(origin, f, keep.pos, range);
    if (a && a.ang <= coneDeg * STICKY && lineOfSight(origin, keep.pos, blocks)) return keep;
  }
  let best = null, bestS = Infinity;
  for (const it of items) {
    if (!ok(it)) continue;
    const a = aimOf(origin, f, it.pos, range);
    if (!a || a.ang > coneDeg) continue;
    const score = a.ang / coneDeg + 0.35 * a.d / range;
    if (score < bestS && lineOfSight(origin, it.pos, blocks)) { best = it; bestS = score; }
  }
  return best;
}

/** aim: { coneDeg, range, keep } — the aim-assist setting and the currently held target. */
export const pickTarget = (origin, forward, enemies, blocks, aim = {}) =>
  pickInCone(origin, forward, enemies, blocks, aim.range ?? TUNE.strikeRange, aim.coneDeg ?? TUNE.strikeConeDeg, e => e.alive, aim.keep);

export const pickAnchor = (origin, forward, anchors, blocks) =>
  pickInCone(origin, forward, anchors, blocks, TUNE.grappleRange, TUNE.grappleConeDeg, () => true);
