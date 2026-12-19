import { TUNE } from './config.js';

const H = TUNE.bodyHalf;
const AX = ['x', 'y', 'z'];

export function createBody(pos) {
  return { pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, onGround: false, sinceGround: 0, gravityScale: 1, groundBlock: null };
}

const EPS = 1e-4; // touching faces (or float residue smaller than this) is not overlap
function overlaps(p, b) {
  return p.x + H.x > b.min[0] + EPS && p.x - H.x < b.max[0] - EPS &&
         p.y + H.y > b.min[1] + EPS && p.y - H.y < b.max[1] - EPS &&
         p.z + H.z > b.min[2] + EPS && p.z - H.z < b.max[2] - EPS;
}

const RAMP_SNAP = 0.3;  // m: running down a ramp, the next slice this far below still holds you
const STEP_UP = 0.35; // ledge assist: edges this far above the feet are stepped onto, not walls
function stepUp(body, b, blocks) {
  const rise = b.max[1] - (body.pos.y - H.y);
  if (rise <= 0 || rise > STEP_UP) return false;
  const y0 = body.pos.y;
  body.pos.y = b.max[1] + H.y;
  for (const o of blocks) if (!o.broken && o.kind !== 'kill' && overlaps(body.pos, o)) { body.pos.y = y0; return false; }
  if (body.vel.y < 0) body.vel.y = 0;
  body.onGround = true; body.groundBlock = b;
  return true;
}

/** True if the body would fit at pos without overlapping a solid block. */
export function freeAt(pos, blocks) {
  for (const b of blocks) if (!b.broken && b.kind !== 'kill' && overlaps(pos, b)) return false;
  return true;
}

/** Move one axis at a time and push out of solid blocks. */
export function stepBody(body, blocks, h) {
  const res = { landed: false, hitWall: false, hitCeiling: false, touchedKill: false };
  const wasGround = body.onGround;
  body.vel.y -= TUNE.gravity * body.gravityScale * h;
  body.onGround = false;
  body.groundBlock = null;
  for (let i = 0; i < 3; i++) {
    const a = AX[i], d = body.vel[a] * h;
    if (d === 0) {
      // standing still vertically (e.g. gravity off during a dash): probe for support
      if (a === 'y') {
        body.pos.y -= 1e-3;
        for (const b of blocks) if (!b.broken && b.kind !== 'kill' && overlaps(body.pos, b)) { body.onGround = true; body.groundBlock = b; }
        body.pos.y += 1e-3;
      }
      continue;
    }
    body.pos[a] += d;
    const half = H[a];
    for (const b of blocks) {
      if (b.broken || b.kind === 'kill' || !overlaps(body.pos, b)) continue;
      if (a !== 'y' && stepUp(body, b, blocks)) continue;
      if (d > 0) body.pos[a] = b.min[i] - half; else body.pos[a] = b.max[i] + half;
      body.vel[a] = 0;
      if (a === 'y') { if (d < 0) { body.onGround = true; body.groundBlock = b; } else res.hitCeiling = true; }
      else { res.hitWall = true; res.wallBlock = b; }
    }
  }
  // running down a ramp: stay on it instead of dropping off every slice (and landing on the next), and onto the floor at its foot
  if (!body.onGround && wasGround && body.vel.y <= 0 && body.groundWasRamp) {
    const foot = body.pos.y - H.y;
    let best = null;
    for (const b of blocks) {
      if (b.kind === 'kill' || b.broken || body.pos.x + H.x <= b.min[0] || body.pos.x - H.x >= b.max[0] || body.pos.z + H.z <= b.min[2] || body.pos.z - H.z >= b.max[2]) continue;
      if (b.max[1] <= foot + 1e-6 && foot - b.max[1] <= RAMP_SNAP && (!best || b.max[1] > best.max[1])) best = b;
    }
    if (best) { body.pos.y = best.max[1] + H.y; body.vel.y = 0; body.onGround = true; body.groundBlock = best; }
  }
  body.groundWasRamp = !!body.groundBlock?.ramp;
  for (const b of blocks) if (b.kind === 'kill' && !b.broken && overlaps(body.pos, b)) res.touchedKill = true;
  if (body.onGround) { res.landed = !wasGround; body.sinceGround = 0; } else body.sinceGround += h;
  return res;
}

/** Top of the highest solid surface under the body's feet, or null. */
export function groundTopBelow(pos, blocks) {
  let top = null;
  for (const b of blocks) {
    if (b.broken || b.kind === 'kill') continue;
    if (pos.x + H.x <= b.min[0] || pos.x - H.x >= b.max[0] || pos.z + H.z <= b.min[2] || pos.z - H.z >= b.max[2]) continue;
    if (b.max[1] <= pos.y - H.y + 1e-3 && (top === null || b.max[1] > top)) top = b.max[1];
  }
  return top;
}

let acc = 0;
export function resetAccumulator() { acc = 0; }
/** Clamp a frame's dt and split it into fixed sim steps; the remainder carries over. */
export function fixedSteps(frameDt) {
  acc += Math.min(Math.max(frameDt, 0), TUNE.maxFrame);
  const h = TUNE.step;
  const n = Math.floor(acc / h + 1e-9);
  acc -= n * h;
  return { n, h, alpha: acc / h };
}
