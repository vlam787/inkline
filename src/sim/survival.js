// Survival: one big arena and waves that never stop. Everything works here, but Strike and Deflect each have a
// cooldown, so you cannot cut through a crowd the way you would in a stage. Only a Slam onto an enemy bounces you
// off it (high, and it is dazed); touching one any other way, landing on it included, is the end. Slam, Dashes and
// the hook recharge on timers.
// Waves trickle in, each a little bigger and quicker than the last, with new kinds joining as you go:
// spitters (shoot from range), chargers (wind up, then charge in a line), splitters (burst into two small mites)
// and hunters (head for where you are going). A breather after each wave. About once a minute something happens
// (a blackout, low gravity, a hunt); stand still too long and the swarm speeds up. And the floor is tiles: random
// tiles and platforms crack, warn you, and fall away, different every run.
import { TUNE } from './config.js';

const HY = TUNE.bodyHalf.y;

export const SURV = {
  dashCharges: 2,        // Ink here is Dash charges: this many at most
  dashRecharge: 2.6,     // s to refill one
  dashScale: 0.7,        // a Dash here is this much as fast (so as far) as in the stages
  runScale: 0.72,        // and you run this much as fast (about 10 m/s): you can't just outrun the swarm round the edge
  hookMax: 1.5,          // s the hook holds before it lets go by itself
  hookCooldown: 3,       // s before it fires again
  slamBounce: 17,        // m/s up off a Slam onto one (the only way to bounce)
  slamCooldown: 3.5,     // s after a Slam before the next
  strikeCooldown: 1.0,   // s after a strike (hit or miss) before the next
  deflectCooldown: 1.6,  // s after a deflect before the next
  killGrace: 0.25,       // s after a kill when touching another does not count (you are mid-cut)
  stun: 0.9,             // s an enemy you bounced on stays dazed (harmless) and sinks
  touch: 1.0,            // m: how close counts as touching (sideways)
  rest: 4,               // s of breather between waves
  campTime: 7,           // s within campRadius before the swarm is set on you
  campRadius: 6,
  campBoost: 1.5,        // how much faster they get while you camp
  eventEvery: 60,        // s between events
  eventTime: 12,         // s an event lasts
  crackWarn: 1.8,        // s a tile shakes before it falls
  crackFirst: 8,         // s before the first tile cracks
  keepTiles: 14,         // never fewer floor tiles than this
  mite: { speed0: 8.6, speedMax: 13.4, sep: 1.6, lead: 0.7 },   // lead: s ahead of you they aim, so circling gets cut off
  spitter: { keep: 20, speed: 6.5, period: 1.9, shot: 21 },
  charger: { speed: 7, range: 15, wind: 0.6, dash: 28, dashTime: 0.7, tired: 0.9 },
  splitter: { speed: 0.7, touch: 1.5 },
  hunter: { speed: 1.3, lead: 0.9, hover: 1.5 },
};
export const EVENTS = ['blackout', 'lowGravity', 'hunt'];

// a small seeded generator, so a run is the same for the same seed (and tests are repeatable)
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Wave n (from 1): how many come, how often, how many at once, how fast, and which kinds (weights). */
export function waveSpec(n) {
  return {
    quota: 5 + 3 * n + Math.floor(n * n / 6),
    interval: Math.max(0.4, 1.4 - 0.07 * (n - 1)),
    cap: Math.min(40, 6 + 2 * n),
    speedMul: Math.min(1.6, 1 + 0.05 * (n - 1)),
    long: 40 + 4 * n,   // s: if a wave drags on this long, the next starts anyway
    mix: {
      mite: 1,
      spitter: n >= 2 ? Math.min(0.5, 0.15 + 0.02 * n) : 0,
      charger: n >= 3 ? 0.18 : 0,
      splitter: n >= 4 ? 0.14 : 0,
      hunter: n >= 6 ? 0.14 : 0,
    },
  };
}

// ---------- the arena ----------
const box = (id, x0, y0, z0, x1, y1, z1, extra = {}) => ({ id, kind: 'solid', min: [x0, y0, z0], max: [x1, y1, z1], ...extra });
const TILE = 8, SPAN = 40;   // the floor: 10 x 10 tiles of 8 m
const POOL = { mite: 48, spitter: 10, charger: 10, splitter: 8, hunter: 8 };
function inkwell() {
  const B = [];
  for (let i = 0; i < (2 * SPAN) / TILE; i++) for (let j = 0; j < (2 * SPAN) / TILE; j++) {
    const x = -SPAN + i * TILE, z = -SPAN + j * TILE;
    B.push(box(`tile${i}_${j}`, x, -2, z, x + TILE, 0, z + TILE, { crumble: true }));
  }
  // four corner plateaus, a central tower to hook (it never falls), and low cover to break lines of fire
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    B.push(box(`plat${sx}${sz}`, sx * 22 - 6, 0, sz * 22 - 6, sx * 22 + 6, 4, sz * 22 + 6, { crumble: true }));
    B.push(box(`cov${sx}${sz}`, sx * 10 - 3, 0, sz * 30 - 0.6, sx * 10 + 3, 1.6, sz * 30 + 0.6, { crumble: true }));
  }
  B.push(box('tower', -3, 0, -3, 3, 16, 3));
  // moving platforms: lifts at the edges of the tower, and high sliders across the arena
  const lift = (id, x, z, phase) => box(id, x - 3, 0, z - 3, x + 3, 1, z + 3, { move: { axis: [0, 1, 0], amp: 4.5, period: 7, phase, base: 4.5 }, crumble: true });
  B.push(lift('liftN', 0, -12, 0), lift('liftS', 0, 12, Math.PI), lift('liftE', 12, 0, Math.PI / 2), lift('liftW', -12, 0, -Math.PI / 2));
  B.push(box('slideA', -4, 9, -26, 4, 10, -18, { move: { axis: [1, 0, 0], amp: 22, period: 12, phase: 0 }, crumble: true }));
  B.push(box('slideB', -26, 9, 18, -18, 10, 26, { move: { axis: [0, 0, 1], amp: 22, period: 14, phase: Math.PI / 2 }, crumble: true }));
  B.push(box('slideC', 18, 12, -4, 26, 13, 4, { move: { axis: [0, 1, 0], amp: 5, period: 9, phase: 1, base: 0 }, crumble: true }));
  const enemies = [];
  for (const [type, n] of Object.entries(POOL)) for (let i = 0; i < n; i++) enemies.push({ type, pos: [0, -300, 0] });
  return { blocks: B, enemies };
}

export const ARENAS = [
  (() => {
    const A = inkwell();
    return { id: 'sv-inkwell', name: 'The Inkwell', startInk: SURV.dashCharges, killY: -25, spawn: [0, HY, 30],
      hint: 'Survive the waves. Strike and Deflect have cooldowns; only a Slam bounces you off one. The floor falls away.',
      blocks: A.blocks, enemies: A.enemies, anchors: [], route: [], shortcuts: [],
      gate: { min: [-1, -600, -1], max: [1, -598, 1] }, medals: { bronze: 999, silver: 999, gold: 999, ace: 999 },
      survival: {} };   // no seed: every run is different (tests pass one)
  })(),
];

// ---------- state and stepping ----------
export function initSurvival(world) {
  const l = world.level;
  const seed = l.survival.seed ?? ((Math.random() * 2 ** 32) >>> 0);
  world.surv = { seed, t: 0, rand: rng(seed), hookT: 0, hookCd: 0, slamCd: 0, strikeCd: 0, deflectCd: 0, hadHook: false,
    wave: 1, toSpawn: waveSpec(1).quota, spawnT: waveSpec(1).interval * 0.5, waveT: 0, rest: 0, kills: 0, grace: 0,
    camp: { x: l.spawn[0], z: l.spawn[2], t: 0 }, camping: false, nextEvent: SURV.eventEvery, event: null, lastEvent: null,
    crackT: SURV.crackFirst };
  for (const b of world.blocks) {
    const d = l.blocks.find(x => x.id === b.id);
    b.crack = 0; b.crumble = !!d?.crumble;
    if (d && d.move) { b.move = d.move; b.home = { min: [...d.min], max: [...d.max] }; b.off = [0, 0, 0]; placeMover(b, 0); }
  }
  for (const e of world.enemies) { e.alive = false; e.stun = 0; e.vel = { x: 0, y: 0, z: 0 }; e.cs = null; e.small = false; }
  world.gateOpen = false;
}

function moverOffset(m, t) { const s = Math.sin(2 * Math.PI * t / m.period + m.phase) * m.amp + (m.base || 0); return [m.axis[0] * s, m.axis[1] * s, m.axis[2] * s]; }
function placeMover(b, t) {
  const o = moverOffset(b.move, t), d = [o[0] - b.off[0], o[1] - b.off[1], o[2] - b.off[2]];
  for (let k = 0; k < 3; k++) { b.min[k] = b.home.min[k] + o[k]; b.max[k] = b.home.max[k] + o[k]; }
  b.off = o; return d;
}

/** Before the player moves: platforms move (carrying you), cooldowns tick and hold back presses. Returns events. */
export function survivalBefore(world, stepIn, h) {
  const S = world.surv, P = world.player, b = P.body, evs = [];
  S.t += h;
  for (const blk of world.blocks) {
    if (!blk.move) continue;
    const d = placeMover(blk, S.t);
    if (b.onGround && b.groundBlock === blk) { b.pos.x += d[0]; b.pos.y += d[1]; b.pos.z += d[2]; }
  }
  for (const k of ['hookCd', 'slamCd', 'strikeCd', 'deflectCd', 'grace']) S[k] = Math.max(0, S[k] - h);
  if (stepIn.grapplePressed && !P.grapple && S.hookCd > 0) { stepIn.grapplePressed = false; evs.push({ type: 'hookWait' }); }
  if (stepIn.slamPressed && S.slamCd > 0) { stepIn.slamPressed = false; evs.push({ type: 'slamWait' }); }
  if (stepIn.strikePressed && S.strikeCd > 0 && !P.lunge) { stepIn.strikePressed = false; evs.push({ type: 'strikeWait' }); }
  if (stepIn.deflectPressed && S.deflectCd > 0) { stepIn.deflectPressed = false; evs.push({ type: 'deflectWait' }); }
  return evs;
}

const pick = (r, mix) => { let tot = 0; for (const k in mix) tot += mix[k]; let x = r() * tot; for (const k in mix) { x -= mix[k]; if (x <= 0) return k; } return 'mite'; };
const free = (world, type) => world.enemies.find(e => e.type === type && !e.alive);

/** After the player moves: cooldowns, kills, waves, events, camping, the floor, the swarm, touching. Returns events. */
export function survivalAfter(world, evs, h) {
  const S = world.surv, P = world.player, b = P.body, out = [], r = S.rand;
  // Slams and Up Strokes are free here: only Dashes spend a charge
  for (const e of evs) {
    if (e.type === 'slam' || e.type === 'airJump') P.ink += 1;
    if (e.type === 'slam') S.slamCd = SURV.slamCooldown;
    if (e.type === 'strike' || e.type === 'whiff') S.strikeCd = SURV.strikeCooldown;
    if (e.type === 'deflectSwing') S.deflectCd = SURV.deflectCooldown;
  }
  // kills: count them, and a splitter bursts into two small mites
  const killed = [];
  for (const e of evs) { if (e.type === 'kill') killed.push(e.enemy); if (e.type === 'slamLand') killed.push(...e.kills); }
  for (const k of killed) {
    S.kills++; S.grace = SURV.killGrace;
    if (k.type === 'splitter') for (const s of [-1, 1]) {
      const m = free(world, 'mite'); if (!m) break;
      m.alive = true; m.stun = 0; m.t = 0; m.small = true; m.cs = null;
      m.pos.x = k.pos.x + s * 0.9; m.pos.y = Math.max(0.8, k.pos.y); m.pos.z = k.pos.z; m.base = { ...m.pos };
      out.push({ type: 'spawn', enemy: m, split: true });
    }
  }
  P.ink = Math.min(SURV.dashCharges, P.ink + h / SURV.dashRecharge);
  // the hook lets go on its own, then needs to recharge
  if (P.grapple) { S.hookT += h; if (S.hookT >= SURV.hookMax) { P.grapple = null; out.push({ type: 'hookSnap' }); } }
  if (!P.grapple && S.hadHook) { S.hookCd = SURV.hookCooldown; S.hookT = 0; }
  S.hadHook = !!P.grapple;

  // ---- waves ----
  const W = waveSpec(S.wave), alive = world.enemies.filter(e => e.alive);
  if (S.rest > 0) {
    S.rest -= h;
    if (S.rest <= 0) { S.wave++; const N = waveSpec(S.wave); S.toSpawn = N.quota; S.spawnT = 0; S.waveT = 0; out.push({ type: 'wave', n: S.wave }); }
  } else if (!S.noSpawn) {
    S.waveT += h; S.spawnT -= h;
    if (S.toSpawn > 0 && S.spawnT <= 0 && alive.length < W.cap) {
      const e = free(world, pick(r, W.mix)) || free(world, 'mite');
      if (e) { spawn(world, e); out.push({ type: 'spawn', enemy: e }); }
      S.toSpawn--; S.spawnT = W.interval;
    }
    if (S.toSpawn <= 0 && !alive.length) { S.rest = SURV.rest; out.push({ type: 'waveClear', n: S.wave }); }
    else if (S.waveT > W.long) { S.wave++; const N = waveSpec(S.wave); S.toSpawn += N.quota; S.waveT = 0; out.push({ type: 'wave', n: S.wave }); }
  }

  // ---- events, about once a minute ----
  if (S.event) {
    S.event.t -= h;
    if (S.event.kind === 'lowGravity' && !b.onGround && !P.grapple && !P.dash && !P.slamming) b.vel.y += TUNE.gravity * 0.6 * h;
    if (S.event.t <= 0) { out.push({ type: 'surgeEnd', kind: S.event.kind }); S.event = null; }
  } else if (S.t >= S.nextEvent) {
    const kinds = EVENTS.filter(k => k !== S.lastEvent), kind = kinds[Math.floor(r() * kinds.length)];
    S.event = { kind, t: SURV.eventTime }; S.lastEvent = kind; S.nextEvent = S.t + SURV.eventEvery;
    out.push({ type: 'surge', kind });
    if (kind === 'hunt') for (let k = 0; k < 6; k++) {   // a pack, all at once, from all round you
      const e = free(world, k % 2 ? 'hunter' : 'mite'); if (!e) break;
      spawn(world, e, 18 + r() * 4); out.push({ type: 'spawn', enemy: e });
    }
  }

  // ---- camping: stay in one spot and they come faster ----
  const p = b.pos, C = S.camp;
  if (Math.hypot(p.x - C.x, p.z - C.z) > SURV.campRadius) { C.x = p.x; C.z = p.z; C.t = 0; S.camping = false; }
  else { C.t += h; if (C.t >= SURV.campTime && !S.camping) { S.camping = true; out.push({ type: 'camping' }); } }

  // ---- the floor falls away ----
  for (const blk of world.blocks) if (blk.crack > 0) {
    blk.crack -= h;
    if (blk.crack <= 0) { blk.crack = 0; blk.broken = true; out.push({ type: 'tileFall', block: blk }); }
  }
  S.crackT -= h;
  if (S.crackT <= 0) {
    S.crackT = Math.max(1.2, 5 - S.t / 20);   // a tile every 5 s at first, every 1.2 s by about 75 s in
    const can = world.blocks.filter(x => x.crumble && !x.broken && !x.crack);
    const tilesLeft = can.filter(x => x.id.startsWith('tile')).length;
    const pool = tilesLeft > SURV.keepTiles ? can : can.filter(x => !x.id.startsWith('tile'));
    if (pool.length) { const blk = pool[Math.floor(r() * pool.length)]; blk.crack = SURV.crackWarn; out.push({ type: 'tileCrack', block: blk }); }
  }

  // ---- move them ----
  const boost = (S.camping ? SURV.campBoost : 1) * W.speedMul;
  const M = SURV.mite, speed = Math.min(M.speedMax, M.speed0 * boost);
  for (const e of world.enemies) {
    if (!e.alive) continue;
    e.t += h;
    if (e.stun > 0) { e.stun -= h; e.pos.y -= 1.2 * h; continue; }
    if (e.type === 'mite' || e.type === 'splitter' || e.type === 'hunter') {
      let tx = p.x, ty = p.y + 0.2, tz = p.z, sp = speed * (e.small ? 1.15 : 1);
      if (e.type === 'mite') {   // aim where you are going, more the further away they are, so running rings round them fails
        const k = Math.min(M.lead, Math.hypot(p.x - e.pos.x, p.z - e.pos.z) / sp);
        tx = p.x + b.vel.x * k; tz = p.z + b.vel.z * k;
      }
      if (e.type === 'splitter') sp = speed * SURV.splitter.speed;
      if (e.type === 'hunter') {
        const Hn = SURV.hunter, d0 = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
        sp = speed * Hn.speed;
        if (d0 > 6) { tx = p.x + b.vel.x * Hn.lead; tz = p.z + b.vel.z * Hn.lead; ty = p.y + Hn.hover; }   // cut you off, then dive
      }
      const dx = tx - e.pos.x, dy = ty - e.pos.y, dz = tz - e.pos.z, d = Math.hypot(dx, dy, dz) || 1;
      let vx = dx / d * sp, vy = dy / d * sp * 0.7, vz = dz / d * sp;
      for (const o of world.enemies) {   // keep apart, so they come as a crowd, not one point
        if (o === e || !o.alive || o.stun > 0) continue;
        const ox = e.pos.x - o.pos.x, oy = e.pos.y - o.pos.y, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oy, oz);
        if (od > 0 && od < M.sep) { const k = (M.sep - od) / od * 3; vx += ox * k; vy += oy * k; vz += oz * k; }
      }
      e.pos.x += vx * h; e.pos.y = Math.max(0.6, e.pos.y + vy * h); e.pos.z += vz * h;
    } else if (e.type === 'charger') {
      const Cg = SURV.charger, dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
      if (!e.cs) e.cs = 'walk';
      if (e.cs === 'walk') {
        e.pos.x += dx / d * Cg.speed * boost * h; e.pos.z += dz / d * Cg.speed * boost * h;
        e.pos.y += (Math.max(1, p.y) - e.pos.y) * Math.min(1, 2 * h);
        if (d < Cg.range) { e.cs = 'wind'; e.ct = Cg.wind; }
      } else if (e.cs === 'wind') {   // the tell: it stops, shakes and glows, aiming
        e.dir = { x: dx / d, z: dz / d }; e.ct -= h;
        if (e.ct <= 0) { e.cs = 'charge'; e.ct = Cg.dashTime; out.push({ type: 'charge', enemy: e }); }
      } else if (e.cs === 'charge') {
        e.pos.x += e.dir.x * Cg.dash * h; e.pos.z += e.dir.z * Cg.dash * h; e.ct -= h;
        if (e.ct <= 0) { e.cs = 'tired'; e.ct = Cg.tired; }
      } else if (e.cs === 'tired') { e.ct -= h; if (e.ct <= 0) e.cs = 'walk'; }
    } else if (e.type === 'spitter') {
      const T = SURV.spitter, dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
      const k = d > T.keep + 3 ? 1 : d < T.keep - 3 ? -1 : 0;      // hold its range, and circle
      e.pos.x += (dx / d * k - dz / d * 0.6) * T.speed * h; e.pos.z += (dz / d * k + dx / d * 0.6) * T.speed * h;
      e.pos.y = e.base.y + Math.sin(e.t * 1.3) * 0.6;
      e.fireT += h * (S.camping ? 2 : 1);
      if (e.fireT >= T.period) {
        e.fireT = 0;
        const fx = p.x - e.pos.x, fy = p.y - e.pos.y, fz = p.z - e.pos.z, fd = Math.hypot(fx, fy, fz) || 1;
        world.projectiles.push({ pos: { ...e.pos }, vel: { x: fx / fd * T.shot, y: fy / fd * T.shot, z: fz / fd * T.shot }, age: 0, from: e.id });
        out.push({ type: 'spit', enemy: e });
      }
    }
  }

  // ---- touching: a Slam from above is a bounce; anything else (landing on one included) is the end ----
  const feet = p.y - HY;
  if (!P.lunge && S.grace <= 0) for (const e of world.enemies) {
    if (!e.alive || e.stun > 0) continue;
    const reach = (e.type === 'splitter' ? SURV.splitter.touch : SURV.touch) * (e.small ? 0.8 : 1);
    if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > reach + (P.slamming ? 0.6 : 0)) continue;
    if (Math.abs(e.pos.y - p.y) > 1.3) continue;
    if (P.slamming && feet > e.pos.y - 0.1) {
      b.vel.y = SURV.slamBounce; b.onGround = false;
      P.slamming = false; P.jumped = false; P.airStrokeUsed = false; P.dash = null;
      e.stun = SURV.stun; if (e.cs) e.cs = 'tired', e.ct = SURV.charger.tired;
      out.push({ type: 'bounce', enemy: e, big: true });
      for (const o of world.enemies) if (o.alive && o !== e && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 4) o.stun = SURV.stun;
    } else { P.dead = true; out.push({ type: 'caught', enemy: e }); break; }
  }
  return out;
}

function spawn(world, e, near = 0) {
  const r = world.surv.rand, p = world.player.body.pos;
  e.alive = true; e.stun = 0; e.fireT = 0; e.t = 0; e.cs = null; e.small = false;
  // from the arena's rim, on the far side of you (or, for a hunt, in a ring round you)
  for (let k = 0; k < 8; k++) {
    const a = r() * Math.PI * 2, R = near || 34 + r() * 4;
    const x = (near ? p.x : 0) + Math.cos(a) * R, z = (near ? p.z : 0) + Math.sin(a) * R;
    if (near || Math.hypot(x - p.x, z - p.z) > 22 || k === 7) {
      e.pos.x = x; e.pos.z = z;
      e.pos.y = e.type === 'spitter' ? 7 + r() * 4 : e.type === 'charger' ? 1 : e.type === 'hunter' ? p.y + 3 : 1.5 + r() * 3;
      e.base = { ...e.pos };
      return;
    }
  }
}

/** best time survived in an arena, kept on this device */
const key = id => `inkline.survival.${id}`;
export function loadSurvivalBest(id, storage) { try { const v = Number(storage?.getItem(key(id))); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; } }
export function saveSurvivalBest(id, t, storage) { const was = loadSurvivalBest(id, storage); if (t <= was) return false; try { storage?.setItem(key(id), String(Math.round(t * 100) / 100)); } catch { /* blocked */ } return true; }
