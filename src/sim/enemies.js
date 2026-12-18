import { TUNE } from './config.js';
import { lineOfSight } from './targeting.js';
import { v, sub, len, norm, scale } from './vec.js';

/** facing angle a looks along (sin a, 0, cos a) — same convention as the player. */
export function createEnemy(def, id) {
  const pos = v(def.pos[0], def.pos[1], def.pos[2]);
  return { id, type: def.type, pos, base: { ...pos }, alive: true, facing: def.facing ?? 0, fireT: 0, t: 0, bonus: !!def.bonus };
}

export function canStrike(enemy, playerPos) {
  if (enemy.type !== 'shield') return true;
  if (playerPos.y - enemy.pos.y >= 1) return true;
  const dx = playerPos.x - enemy.pos.x, dz = playerPos.z - enemy.pos.z;
  return dx * Math.sin(enemy.facing) + dz * Math.cos(enemy.facing) < 0; // more than 90° off its facing
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Advance enemies; returns newly fired projectiles. */
export function updateEnemies(enemies, playerPos, blocks, h) {
  const shots = [];
  for (const e of enemies) {
    if (!e.alive) continue;
    e.t += h;
    if (e.type === 'floater') e.pos.y = e.base.y + 0.3 * Math.sin(e.t * 2);
    else if (e.type === 'shield') {
      const want = Math.atan2(playerPos.x - e.pos.x, playerPos.z - e.pos.z);
      const d = wrap(want - e.facing), mx = 1.5 * h;
      e.facing = wrap(e.facing + Math.max(-mx, Math.min(mx, d)));
    } else if (e.type === 'scribbler') {
      if (len(sub(playerPos, e.pos)) <= TUNE.scribblerRange && lineOfSight(e.pos, playerPos, blocks)) {
        e.fireT += h;
        if (e.fireT >= TUNE.scribblerPeriod - 1e-9) {
          e.fireT -= TUNE.scribblerPeriod;
          const dir = norm(sub(playerPos, e.pos));
          shots.push({ pos: { ...e.pos }, vel: scale(dir, TUNE.projectileSpeed), age: 0, from: e.id });
        }
      }
    }
  }
  return shots;
}

function insideBlock(p, blocks) {
  for (const b of blocks) {
    if (b.broken || b.kind === 'kill') continue;
    if (p.x > b.min[0] && p.x < b.max[0] && p.y > b.min[1] && p.y < b.max[1] && p.z > b.min[2] && p.z < b.max[2]) return true;
  }
  return false;
}

/** Move projectiles in place; drop ones that hit walls or expire. */
export function updateProjectiles(list, playerPos, blocks, h) {
  let hitPlayer = false;
  for (let i = list.length - 1; i >= 0; i--) {
    const pr = list[i];
    pr.pos.x += pr.vel.x * h; pr.pos.y += pr.vel.y * h; pr.pos.z += pr.vel.z * h; pr.age += h;
    // distance to the player's body segment (center ± 0.6 m vertically)
    const cy = Math.max(playerPos.y - 0.6, Math.min(playerPos.y + 0.6, pr.pos.y));
    if (Math.hypot(pr.pos.x - playerPos.x, pr.pos.y - cy, pr.pos.z - playerPos.z) <= 0.5) { hitPlayer = true; list.splice(i, 1); continue; }
    if (pr.age > 5 || insideBlock(pr.pos, blocks)) list.splice(i, 1);
  }
  return { hitPlayer };
}
