// Inkstorm (in development): a horde mode. Left-click is a melee swing in an arc in front of you (no lunge),
// the Dash runs on a cooldown, and kills fill ink charges that right-click fires as piercing ink shots.
// Kills give XP; each level pauses on a pick of three upgrades. A Brute walks in every so often: killing it
// drops a chest, which is a free pick. Hearts, not one-hit deaths: a touch costs one, then a moment of grace.
import { TUNE } from './config.js';
import { rng } from './survival.js';

const HY = TUNE.bodyHalf.y;

export const STORM = {
  hp: 5, grace: 1.0, knock: 9,
  swing: { reach: 3.4, arc: 75, cooldown: 0.34, dy: 2.6 },
  dashCooldown: 1.4,
  dashScale: 0.7,        // a Dash here is this much as fast (so as far) as in the stages
  killsPerCharge: 4, charges: 4,
  shot: { speed: 42, life: 0.9, radius: 1.1, pierce: 3 },
  grub: { speed0: 3.4, speedMax: 7, ramp: 0.02, sep: 1.3 },
  brute: { hp: 14, speed: 2.6, every: 75, size: 1.6 },
};

/** XP needed to go from level n to n+1 */
export const xpFor = n => 5 + 6 * (n - 1);
/** How many grubs should be up t seconds in */
export const hordeAt = t => Math.min(110, 8 + Math.floor(t / 2) + Math.floor(t * t / 600));

export const UPGRADES = {
  reach: { name: 'Long Reach', text: 'Swings reach 0.8 m further.', apply: S => { S.reach += 0.8; } },
  arc: { name: 'Wide Arc', text: 'Swings cover 25° more.', apply: S => { S.arc = Math.min(180, S.arc + 25); } },
  haste: { name: 'Quick Hands', text: 'Swing 20% more often.', apply: S => { S.swingCd *= 0.8; } },
  blink: { name: 'Short Fuse', text: 'Dash comes back 25% sooner.', apply: S => { S.dashCd *= 0.75; } },
  quill: { name: 'Sharp Quill', text: 'Shots pass through 2 more, and you hold 1 more charge.', apply: S => { S.pierce += 2; S.maxCharges += 1; } },
  well: { name: 'Deep Well', text: 'A charge every kill fewer.', apply: S => { S.perCharge = Math.max(2, S.perCharge - 1); } },
  hide: { name: 'Thick Hide', text: '+1 heart, and heal 1.', apply: S => { S.maxHp += 1; S.hp = Math.min(S.maxHp, S.hp + 1); } },
  mend: { name: 'Mend', text: 'Heal to full.', apply: S => { S.hp = S.maxHp; } },
};

const box = (id, x0, y0, z0, x1, y1, z1) => ({ id, kind: 'solid', min: [x0, y0, z0], max: [x1, y1, z1] });
export const STORMS = [
  (() => {
    const blocks = [box('field', -60, -2, -60, 60, 0, 60)];
    // a few low ruins to jump on and swing around
    for (const [x, z, w, d, hgt] of [[-20, -18, 6, 3, 1.5], [22, -10, 3, 8, 2], [-14, 24, 8, 3, 1.2], [18, 26, 4, 4, 3], [0, -34, 10, 2, 1.6]]) blocks.push(box(`ruin${x}${z}`, x - w / 2, 0, z - d / 2, x + w / 2, hgt, z + d / 2));
    const enemies = [];
    for (let i = 0; i < 110; i++) enemies.push({ type: 'grub', pos: [0, -300, 0] });
    for (let i = 0; i < 3; i++) enemies.push({ type: 'brute', pos: [0, -300, 0] });
    return { id: 'is-field', name: 'The Blotted Field', startInk: 0, killY: -25, spawn: [0, HY, 0],
      hint: 'Left-click swings. Kills charge your ink; right-click fires it. Level up, pick upgrades, kill the Brutes for chests.',
      blocks, enemies, anchors: [], route: [], shortcuts: [],
      gate: { min: [-1, -600, -1], max: [1, -598, 1] }, medals: { bronze: 999, silver: 999, gold: 999, ace: 999 },
      inkstorm: { seed: 11 } };
  })(),
];

export function initStorm(world) {
  const l = world.level;
  world.storm = {
    t: 0, rand: rng(l.inkstorm.seed), hp: STORM.hp, maxHp: STORM.hp, grace: 0,
    reach: STORM.swing.reach, arc: STORM.swing.arc, swingCd: STORM.swing.cooldown, swingT: 0,
    dashCd: STORM.dashCooldown, dashT: 0, topUp: false,
    perCharge: STORM.killsPerCharge, toCharge: 0, maxCharges: STORM.charges, pierce: STORM.shot.pierce,
    kills: 0, xp: 0, level: 1, picking: null, picks: [], nextBrute: STORM.brute.every, noSpawn: false,
  };
  for (const e of world.enemies) { e.alive = false; e.hp = 1; e.vel = { x: 0, y: 0, z: 0 }; }
  world.player.ink = 0;
  world.gateOpen = false;
}

/** Before the player moves: swing, shoot, and the Dash's cooldown. Strips the presses it handles. */
export function stormBefore(world, stepIn, h) {
  const S = world.storm, P = world.player, b = P.body, evs = [];
  S.t += h; S.swingT = Math.max(0, S.swingT - h); S.dashT = Math.max(0, S.dashT - h); S.grace = Math.max(0, S.grace - h);
  // the swing: everything in the arc in front of you, no lunge
  if (stepIn.strikePressed) {
    stepIn.strikePressed = false;
    if (S.swingT <= 0) {
      S.swingT = S.swingCd;
      const f = stepIn.forward, fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl, cos = Math.cos(S.arc * Math.PI / 180);
      const hit = [];
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, d = Math.hypot(dx, dz);
        const r = S.reach + (e.type === 'brute' ? STORM.brute.size * 0.6 : 0);
        if (d > r || Math.abs(e.pos.y - b.pos.y) > STORM.swing.dy) continue;
        if (d > 0.8 && (dx * fx + dz * fz) / d < cos) continue;
        hit.push(e);
      }
      if (!hit.length) evs.push({ type: 'whiff' });
      for (const e of hit) damage(world, e, 1, 'melee', evs, e !== hit[0]);
    }
  }
  // right-click: an ink shot, if you have a charge
  if (stepIn.deflectPressed) {
    stepIn.deflectPressed = false;
    if (P.ink >= 1) {
      P.ink -= 1;
      const f = stepIn.forward, fl = Math.hypot(f.x, f.y, f.z) || 1, v = STORM.shot.speed;
      world.projectiles.push({ friendly: true, pos: { x: b.pos.x, y: b.pos.y + 0.4, z: b.pos.z }, vel: { x: f.x / fl * v, y: f.y / fl * v, z: f.z / fl * v }, age: 0, left: S.pierce, hit: [] });
      evs.push({ type: 'inkShot' });
    } else evs.push({ type: 'noInk' });
  }
  // the Dash: free, on a cooldown (the player code spends an Ink on it, so lend one and take it back)
  if (stepIn.dashPressed) {
    if (S.dashT > 0 || P.lunge) { stepIn.dashPressed = false; evs.push({ type: 'dashWait' }); }
    else { P.ink += 1; S.topUp = true; }
  }
  return evs;
}

/** After the player moves: the horde, shots, touches, levels. */
export function stormAfter(world, evs, h) {
  const S = world.storm, P = world.player, b = P.body, p = b.pos, out = [];
  if (S.topUp) { S.topUp = false; P.ink -= 1; if (evs.some(e => e.type === 'dash')) S.dashT = S.dashCd; }
  for (const e of evs) if (e.type === 'slam' || e.type === 'airJump') P.ink += 1;   // free here
  P.ink = Math.max(0, Math.min(S.maxCharges, P.ink));
  // the Brute
  if (S.t >= S.nextBrute && !S.noSpawn) {
    S.nextBrute += STORM.brute.every;
    const br = world.enemies.find(e => e.type === 'brute' && !e.alive);
    if (br) { spawn(world, br); br.hp = STORM.brute.hp + Math.floor(S.t / 60) * 4; out.push({ type: 'bruteSpawn', enemy: br }); }
  }
  // keep the horde up
  if (!S.noSpawn) {
    let up = world.enemies.filter(e => e.type === 'grub' && e.alive).length;
    const want = hordeAt(S.t);
    for (const e of world.enemies) { if (up >= want) break; if (e.type === 'grub' && !e.alive) { spawn(world, e); up++; } }
  }
  // walk at you, keeping apart
  const G = STORM.grub, sp = Math.min(G.speedMax, G.speed0 + G.ramp * S.t);
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const s = e.type === 'brute' ? STORM.brute.speed : sp;
    const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
    let vx = dx / d * s, vz = dz / d * s;
    for (const o of world.enemies) {
      if (o === e || !o.alive) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oz), sep = (e.type === 'brute' || o.type === 'brute') ? 2.2 : G.sep;
      if (od > 0 && od < sep) { const k = (sep - od) / od * 4; vx += ox * k; vz += oz * k; }
    }
    e.pos.x += vx * h; e.pos.z += vz * h; e.t += h;
    e.pos.y = (e.type === 'brute' ? STORM.brute.size : 0.55) + Math.abs(Math.sin(e.t * 7)) * 0.12;
  }
  // your shots
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const s = world.projectiles[i];
    if (!s.friendly) continue;
    s.pos.x += s.vel.x * h; s.pos.y += s.vel.y * h; s.pos.z += s.vel.z * h; s.age += h;
    for (const e of world.enemies) {
      if (!e.alive || s.hit.includes(e)) continue;
      const r = STORM.shot.radius + (e.type === 'brute' ? 0.8 : 0);
      if (Math.hypot(e.pos.x - s.pos.x, e.pos.y - s.pos.y, e.pos.z - s.pos.z) > r) continue;
      s.hit.push(e); damage(world, e, e.type === 'brute' ? 3 : 1, 'shot', out, s.hit.length > 1);
      if (--s.left < 0) { s.age = 99; break; }
    }
    if (s.age > STORM.shot.life || s.pos.y < -1) world.projectiles.splice(i, 1);
  }
  // touches cost a heart, then a moment of grace
  if (S.grace <= 0) for (const e of world.enemies) {
    if (!e.alive) continue;
    const r = e.type === 'brute' ? 1.9 : 1.0;
    if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > r || Math.abs(e.pos.y - p.y) > 1.6) continue;
    S.hp -= 1; S.grace = STORM.grace;
    const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
    b.vel.x = dx / d * STORM.knock; b.vel.z = dz / d * STORM.knock; b.vel.y = 5; b.onGround = false;
    out.push({ type: 'hurt', hp: S.hp });
    if (S.hp <= 0) { P.dead = true; out.push({ type: 'overrun' }); }
    break;
  }
  // kills this step → charges, XP, levels
  for (const e of [...evs, ...out]) {
    if (e.type !== 'kill') continue;
    S.kills++; S.xp++;
    if (++S.toCharge >= S.perCharge) { S.toCharge = 0; if (P.ink < S.maxCharges) { P.ink = Math.min(S.maxCharges, P.ink + 1); out.push({ type: 'charge' }); } }
    if (e.enemy.type === 'brute') { S.picks.push('chest'); out.push({ type: 'chest' }); }
  }
  while (S.xp >= xpFor(S.level)) { S.xp -= xpFor(S.level); S.level++; S.picks.push('level'); out.push({ type: 'levelUp', level: S.level }); }
  if (!S.picking && S.picks.length && !P.dead) { const why = S.picks.shift(); S.picking = { why, options: offer(S) }; out.push({ type: 'pick', ...S.picking }); }
  return out;
}

function damage(world, e, n, via, evs, quiet) {
  e.hp -= n;
  if (e.hp > 0) { evs.push({ type: 'hitBrute', enemy: e }); return; }
  e.alive = false;
  evs.push({ type: 'kill', enemy: e, via, quiet });
}

/** three different upgrades to choose from */
function offer(S) {
  const ids = Object.keys(UPGRADES).filter(id => !(id === 'mend' && S.hp >= S.maxHp)), out = [];
  while (out.length < 3 && ids.length) out.push(ids.splice(Math.floor(S.rand() * ids.length), 1)[0]);
  return out;
}
/** take one of the offered upgrades; the run carries on */
export function pickUpgrade(world, id) {
  const S = world.storm;
  if (!S.picking || !S.picking.options.includes(id)) return false;
  UPGRADES[id].apply(S); S.picking = null; return true;
}

function spawn(world, e) {
  const r = world.storm.rand, p = world.player.body.pos;
  const a = r() * Math.PI * 2, R = 26 + r() * 10;
  e.pos.x = Math.max(-58, Math.min(58, p.x + Math.cos(a) * R)); e.pos.z = Math.max(-58, Math.min(58, p.z + Math.sin(a) * R));
  e.pos.y = e.type === 'brute' ? STORM.brute.size : 0.55; e.base = { ...e.pos };
  e.alive = true; e.hp = e.type === 'brute' ? STORM.brute.hp : 1; e.t = r() * 3;
}

const key = id => `inkline.inkstorm.${id}`;
export function loadStormBest(id, storage) { try { const v = JSON.parse(storage?.getItem(key(id)) || 'null'); return v && Number.isFinite(v.time) ? v : null; } catch { return null; } }
export function saveStormBest(id, run, storage) {
  const was = loadStormBest(id, storage);
  if (was && was.time >= run.time) return false;
  try { storage?.setItem(key(id), JSON.stringify({ time: Math.round(run.time * 100) / 100, kills: run.kills, level: run.level })); } catch { /* blocked */ }
  return true;
}
