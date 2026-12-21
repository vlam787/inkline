import { TUNE } from './config.js';
import { lineOfSight } from './targeting.js';
import { v, sub, len, norm, scale } from './vec.js';

/** facing angle a looks along (sin a, 0, cos a) — same convention as the player. */
export function createEnemy(def, id) {
  const pos = v(def.pos[0], def.pos[1], def.pos[2]);
  return { id, type: def.type, pos, base: { ...pos }, alive: true, facing: def.facing ?? 0, fireT: 0, t: 0, bonus: !!def.bonus,
    charge: 0, beat: def.beat ?? 0, waves: [] };
}

/** Which attacks can kill this enemy: a mirror turret only falls to its own shot deflected back. */
export function killableBy(enemy, via) {
  if (['mite', 'spitter', 'charger', 'splitter', 'hunter'].includes(enemy.type)) return via !== 'stomp';   // survival: landing on one is touching it
  if (enemy.type === 'grub' || enemy.type === 'brute') return false;     // Inkstorm's horde dies to swings and shots only
  if (enemy.type === 'mirror') return via === 'deflect';
  if (enemy.type === 'carapace') return via === 'stomp' || via === 'slam';   // armoured: land on its crown, or Slam
  if (enemy.type === 'watcher' || enemy.type === 'drummer') return via !== 'stomp';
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

// Puzzle hazards you can't parry, only move out of.
// A watcher ignores you on the ground. In the air, in its sight, it locks on and fires a bolt too fast to
// outrun and too heavy to deflect, aimed where your fall will carry you: Slam and you drop out of its aim.
// A drummer beats its floor: a ring runs out along it, and anyone standing on that floor when it passes dies.
export const HAZARD = {
  watchRange: 40, watchCharge: 0.4, watchRest: 0.5, boltSpeed: 80,
  drumPeriod: 1.6, drumSpeed: 14, drumRange: 24, drumBand: 0.7, drumFeet: 0.4,
};

/** where a body on a ballistic arc (or mid-Slam) will be in t seconds */
function ahead(pos, vel, slamming, t) {
  return slamming ? { x: pos.x, y: pos.y - TUNE.slamSpeed * t, z: pos.z }
    : { x: pos.x + vel.x * t, y: pos.y + vel.y * t - TUNE.gravity * t * t / 2, z: pos.z + vel.z * t };
}

/** Advance watchers and drummers. player: { body: { pos, vel, onGround }, slamming }.
 *  Returns { shots: new bolts, hit: 'wave' if a drummer's ring caught you, else null,
 *    beats: drummers that beat this step, locks: watchers that began locking on this step }. */
export function updateHazards(enemies, player, blocks, h) {
  const shots = [], beats = [], locks = []; let hit = null;
  const b = player.body, pos = b.pos;
  for (const e of enemies) {
    if (e.type === 'drummer') {
      if (!e.alive) { e.waves.length = 0; continue; }
      e.beat += h;
      if (e.beat >= HAZARD.drumPeriod - 1e-9) { e.beat -= HAZARD.drumPeriod; e.waves.push({ r: 0 }); beats.push(e); }
      const floorY = e.pos.y - TUNE.bodyHalf.y, feet = pos.y - TUNE.bodyHalf.y;
      const d = Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z);
      for (const w of e.waves) {
        const r0 = w.r; w.r += HAZARD.drumSpeed * h;
        // the ring swept over you this step, and you were standing on its floor
        if (b.onGround && Math.abs(feet - floorY) < HAZARD.drumFeet && d >= r0 - HAZARD.drumBand && d <= w.r + HAZARD.drumBand) hit = 'wave';
      }
      e.waves = e.waves.filter(w => w.r <= HAZARD.drumRange);
    } else if (e.type === 'watcher' && e.alive) {
      e.t += h;
      if (e.charge < 0) { e.charge = Math.min(0, e.charge + h); continue; }   // resting after a shot
      // it can't follow a Slam: one under way breaks its lock
      const sees = !b.onGround && !player.slamming && len(sub(pos, e.pos)) <= HAZARD.watchRange && lineOfSight(e.pos, pos, blocks);
      if (!sees) { e.charge = 0; continue; }
      if (e.charge === 0) locks.push(e);
      e.charge += h;
      if (e.charge >= HAZARD.watchCharge - 1e-9) {
        e.charge = -HAZARD.watchRest;
        let t = len(sub(pos, e.pos)) / HAZARD.boltSpeed, aim = pos;
        for (let k = 0; k < 4; k++) { aim = ahead(pos, b.vel, player.slamming, t); t = len(sub(aim, e.pos)) / HAZARD.boltSpeed; }
        shots.push({ pos: { ...e.pos }, vel: scale(norm(sub(aim, e.pos)), HAZARD.boltSpeed), age: 0, from: e.id, heavy: true });
      }
    }
  }
  return { shots, hit, beats, locks };
}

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
    } else if (e.type === 'mirror') {
      // fires in bursts: soon after it first sees you, then mirrorBurst shots mirrorGap apart, then a rest.
      // Once one of its shots is on its way back it is broken and holds fire.
      if (e.doomed || len(sub(playerPos, e.pos)) > TUNE.scribblerRange || !lineOfSight(e.pos, playerPos, blocks)) continue;
      e.fireT += h;
      const need = e.burstLeft > 0 ? TUNE.mirrorGap : e.fired ? TUNE.mirrorRest : TUNE.mirrorFirst;
      if (e.fireT >= need - 1e-9) {
        e.fireT -= need;
        e.burstLeft = (e.burstLeft > 0 ? e.burstLeft : TUNE.mirrorBurst) - 1; e.fired = true;
        shots.push({ pos: { ...e.pos }, vel: scale(norm(sub(playerPos, e.pos)), TUNE.projectileSpeed), age: 0, from: e.id });
      }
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
    if (deflect && deflect.active && !pr.heavy) {
      const cy = Math.max(playerPos.y - 0.6, Math.min(playerPos.y + 0.6, pr.pos.y));
      if (Math.hypot(pr.pos.x - playerPos.x, pr.pos.y - cy, pr.pos.z - playerPos.z) <= TUNE.deflectRadius) {
        const shooter = (deflect.enemies || []).find(e => e.id === pr.from && e.alive);
        const aim = shooter && { x: shooter.pos.x - playerPos.x, y: shooter.pos.y - playerPos.y, z: shooter.pos.z - playerPos.z };
        caught++;
        if (shooter && angleDeg(deflect.forward, aim) <= TUNE.deflectConeDeg) {
          pr.reflected = true; pr.target = shooter; pr.age = 0;
          if (shooter.type === 'mirror') shooter.doomed = true;
        }
        else { parried.push({ ...pr.pos }); list.splice(i, 1); }
        continue;
      }
    }
    // distance to the player's body segment (center ± 0.6 m vertically)
    const cy = Math.max(playerPos.y - 0.6, Math.min(playerPos.y + 0.6, pr.pos.y));
    if (Math.hypot(pr.pos.x - playerPos.x, pr.pos.y - cy, pr.pos.z - playerPos.z) <= 0.5) { hitPlayer = true; list.splice(i, 1); continue; }
    if (pr.age > 5 || insideBlock(pr.pos, blocks)) list.splice(i, 1);
  }
  // a mirror with a shot on its way back is broken: the rest of its burst shatters in the air
  const doomed = new Set((deflect?.enemies || []).filter(e => e.doomed).map(e => e.id));
  if (doomed.size) for (let i = list.length - 1; i >= 0; i--) {
    const pr = list[i];
    if (!pr.reflected && !pr.friendly && doomed.has(pr.from)) { parried.push({ ...pr.pos }); list.splice(i, 1); }
  }
  return { hitPlayer, kills, parried, caught };
}
