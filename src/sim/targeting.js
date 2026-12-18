import { TUNE } from './config.js';
import { sub, len, dot, norm } from './vec.js';

/** Segment a→b against block AABBs (slab test). Kill blocks and broken blocks don't block sight. */
export function lineOfSight(a, b, blocks) {
  const d = sub(b, a), L = len(d);
  if (L < 1e-6) return true;
  const o = [a.x, a.y, a.z], dir = [d.x, d.y, d.z];
  for (const bl of blocks) {
    if (bl.broken || bl.kind === 'kill') continue;
    let t0 = 0, t1 = 1, hit = true;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dir[i]) < 1e-9) {
        if (o[i] < bl.min[i] || o[i] > bl.max[i]) { hit = false; break; }
        continue;
      }
      let ta = (bl.min[i] - o[i]) / dir[i], tb = (bl.max[i] - o[i]) / dir[i];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) { hit = false; break; }
    }
    // ignore touches at the very ends (target standing on a block, etc.)
    if (hit && t1 > 0.001 && t0 < 0.999) return false;
  }
  return true;
}

function pickInCone(origin, forward, items, blocks, range, coneDeg, ok) {
  const cosMax = Math.cos(coneDeg * Math.PI / 180), f = norm(forward);
  let best = null, bestD = Infinity;
  for (const it of items) {
    if (!ok(it)) continue;
    const to = sub(it.pos, origin), d = len(to);
    if (d > range || d < 1e-6) continue;
    if (dot(to, f) / d < cosMax) continue;
    if (d < bestD && lineOfSight(origin, it.pos, blocks)) { best = it; bestD = d; }
  }
  return best;
}

export const pickTarget = (origin, forward, enemies, blocks) =>
  pickInCone(origin, forward, enemies, blocks, TUNE.strikeRange, TUNE.strikeConeDeg, e => e.alive);

export const pickAnchor = (origin, forward, anchors, blocks) =>
  pickInCone(origin, forward, anchors, blocks, TUNE.grappleRange, TUNE.grappleConeDeg, () => true);
