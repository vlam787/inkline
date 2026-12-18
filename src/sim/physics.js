import { TUNE } from './config.js';

const H = TUNE.bodyHalf;
const AX = ['x', 'y', 'z'];

export function createBody(pos) {
  return { pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, onGround: false, sinceGround: 0, gravityScale: 1, groundBlock: null };
}

function overlaps(p, b) {
  return p.x + H.x > b.min[0] && p.x - H.x < b.max[0] &&
         p.y + H.y > b.min[1] && p.y - H.y < b.max[1] &&
         p.z + H.z > b.min[2] && p.z - H.z < b.max[2];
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
      if (d > 0) body.pos[a] = b.min[i] - half; else body.pos[a] = b.max[i] + half;
      body.vel[a] = 0;
      if (a === 'y') { if (d < 0) { body.onGround = true; body.groundBlock = b; } else res.hitCeiling = true; }
      else res.hitWall = true;
    }
  }
  for (const b of blocks) if (b.kind === 'kill' && !b.broken && overlaps(body.pos, b)) res.touchedKill = true;
  if (body.onGround) { res.landed = !wasGround; body.sinceGround = 0; } else body.sinceGround += h;
  return res;
}

let acc = 0;
export function resetAccumulator() { acc = 0; }
/** Clamp a frame's dt and split it into fixed sim steps; the remainder carries over. */
export function fixedSteps(frameDt) {
  acc += Math.min(Math.max(frameDt, 0), TUNE.maxFrame);
  const h = TUNE.step;
  const n = Math.floor(acc / h + 1e-9);
  acc -= n * h;
  return { n, h };
}
