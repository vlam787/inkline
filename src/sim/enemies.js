import { TUNE } from './config.js';
import { lineOfSight } from './targeting.js';
import { v, sub, len, norm, scale } from './vec.js';

/** facing angle a looks along (sin a, 0, cos a) — same convention as the player. */
export function createEnemy(def, id) {
  const pos = v(def.pos[0], def.pos[1], def.pos[2]);
  return { id, type: def.type, pos, base: { ...pos }, alive: true, facing: def.facing ?? 0, fireT: 0, t: 0, bonus: !!def.bonus };
}

/** Which attacks can kill this enemy: a mirror turret only falls to its own shot deflected back. */
export function killableBy(enemy, via) {
  if (['mite', 'spitter', 'charger', 'splitter', 'hunter'].includes(enemy.type)) return via !== 'stomp';   // survival: landing on one is touching it
  if (enemy.type === 'grub' || enemy.type === 'brute') return false;     // Inkstorm's horde dies to swings and shots only
  if (enemy.type === 'mirror') return via === 'deflect';
  if (enemy.type === 'carapace') return via === 'stomp' || via === 'slam';   // armoured: land on its crown, or Slam
  return true;
}

export function canStrike(enemy, playerPos) {
  if (['mirror', 'carapace', 'grub', 'brute'].includes(enemy.type)) return false;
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
    } else if (e.type === 'scribbler' || e.type === 'mirror') {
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
    if (b.broken || b.kind === 'kill' || b.kind === 'barrier') continue;
    if (p.x > b.min[0] && p.x < b.max[0] && p.y > b.min[1] && p.y < b.max[1] && p.z > b.min[2] && p.z < b.max[2]) return true;
  }
  return false;
}

const angleDeg = (a, b) => {
  const la = Math.hypot(a.x, a.y, a.z) || 1, lb = Math.hypot(b.x, b.y, b.z) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb)))) * 180 / Math.PI;
};

/**
 * Move projectiles in place; drop ones that hit walls or expire.
 * deflect = { active, forward, enemies }: while active, a shot that reaches you is caught. If you face
 * roughly toward its shooter it flies back, homing, and kills it; otherwise it just shatters.
 * Returns { hitPlayer, kills: enemies killed by returned shots, parried: positions of shattered shots,
 *   caught: how many shots the deflect caught this step (sent back or shattered) }.
 */
export function updateProjectiles(list, playerPos, blocks, h, deflect = null) {
  let hitPlayer = false;
  const kills = [], parried = []; let caught = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const pr = list[i];
    if (pr.friendly) continue;   // your own ink shots (Inkstorm) move themselves
    if (pr.reflected) {
      const t = pr.target;
      if (!t || !t.alive) { list.splice(i, 1); continue; }
      const d = { x: t.pos.x - pr.pos.x, y: t.pos.y - pr.pos.y, z: t.pos.z - pr.pos.z }, dl = Math.hypot(d.x, d.y, d.z);
      if (dl <= Math.max(0.9, TUNE.deflectSpeed * h)) { t.alive = false; kills.push(t); list.splice(i, 1); continue; }
      pr.vel = { x: d.x / dl * TUNE.deflectSpeed, y: d.y / dl * TUNE.deflectSpeed, z: d.z / dl * TUNE.deflectSpeed };
      pr.pos.x += pr.vel.x * h; pr.pos.y += pr.vel.y * h; pr.pos.z += pr.vel.z * h; pr.age += h;
      if (pr.age > 5) list.splice(i, 1);
      continue;
    }
    pr.pos.x += pr.vel.x * h; pr.pos.y += pr.vel.y * h; pr.pos.z += pr.vel.z * h; pr.age += h;
    if (deflect && deflect.active) {
      const cy = Math.max(playerPos.y - 0.6, Math.min(playerPos.y + 0.6, pr.pos.y));
      if (Math.hypot(pr.pos.x - playerPos.x, pr.pos.y - cy, pr.pos.z - playerPos.z) <= TUNE.deflectRadius) {
        const shooter = (deflect.enemies || []).find(e => e.id === pr.from && e.alive);
        const aim = shooter && { x: shooter.pos.x - playerPos.x, y: shooter.pos.y - playerPos.y, z: shooter.pos.z - playerPos.z };
        caught++;
        if (shooter && angleDeg(deflect.forward, aim) <= TUNE.deflectConeDeg) { pr.reflected = true; pr.target = shooter; pr.age = 0; }
        else { parried.push({ ...pr.pos }); list.splice(i, 1); }
        continue;
      }
    }
    // distance to the player's body segment (center ± 0.6 m vertically)
    const cy = Math.max(playerPos.y - 0.6, Math.min(playerPos.y + 0.6, pr.pos.y));
    if (Math.hypot(pr.pos.x - playerPos.x, pr.pos.y - cy, pr.pos.z - playerPos.z) <= 0.5) { hitPlayer = true; list.splice(i, 1); continue; }
    if (pr.age > 5 || insideBlock(pr.pos, blocks)) list.splice(i, 1);
  }
  return { hitPlayer, kills, parried, caught };
}
