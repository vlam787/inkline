// Survival: one big arena, swarms you cannot kill, and only movement to stay alive. Jump, Slam, Dash and
// the hook still work; strikes and deflects don't. Landing on an enemy from above (or slamming onto it)
// bounces you high and stuns it for a moment; touching one any other way is death. Dashes recharge on a
// timer instead of coming from kills. The hook lets go on its own after a while and then needs to recharge.
// Waves wake enemies from a fixed pool, faster and thicker the longer you last; spitters shoot from range.
import { TUNE } from './config.js';

const HY = TUNE.bodyHalf.y;

export const SURV = {
  dashCharges: 2,        // Ink here is Dash charges: this many at most
  dashRecharge: 2.6,     // s to refill one
  hookMax: 1.5,          // s the hook holds before it lets go by itself
  hookCooldown: 3,       // s before it fires again
  bounce: 12,            // m/s up off an enemy's head
  slamBounce: 17,        // ... off a Slam onto one
  stun: 0.9,             // s an enemy you bounced on stays dazed (harmless) and sinks
  touch: 1.0,            // m: how close counts as touching (sideways)
  mite: { speed0: 4.6, speedMax: 9, ramp: 0.045, sep: 1.6 },
  spitter: { keep: 20, speed: 3.5, period: 2.4, shot: 18, from: 25 },
};

// a small seeded generator, so a run is the same for the same inputs (and tests are repeatable)
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** How many enemies of each kind should be awake t seconds in. */
export function waveAt(t) {
  return {
    mite: Math.min(36, 3 + Math.floor(t / 4) + Math.floor(t * t / 900)),
    spitter: t < 20 ? 0 : Math.min(8, 1 + Math.floor((t - 20) / 15)),
  };
}

// ---------- the arena ----------
const box = (id, x0, y0, z0, x1, y1, z1, extra = {}) => ({ id, kind: 'solid', min: [x0, y0, z0], max: [x1, y1, z1], ...extra });
function inkwell() {
  const B = [];
  B.push(box('floor', -40, -2, -40, 40, 0, 40));
  // four corner plateaus, a central tower to hook, and low cover to break lines of fire
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    B.push(box(`plat${sx}${sz}`, sx * 22 - 6, 0, sz * 22 - 6, sx * 22 + 6, 4, sz * 22 + 6));
    B.push(box(`cov${sx}${sz}`, sx * 10 - 3, 0, sz * 30 - 0.6, sx * 10 + 3, 1.6, sz * 30 + 0.6));
  }
  B.push(box('tower', -3, 0, -3, 3, 16, 3));
  // moving platforms: lifts at the edges of the tower, and two high sliders across the arena
  const lift = (id, x, z, phase) => box(id, x - 3, 0, z - 3, x + 3, 1, z + 3, { move: { axis: [0, 1, 0], amp: 4.5, period: 7, phase, base: 4.5 } });
  B.push(lift('liftN', 0, -12, 0), lift('liftS', 0, 12, Math.PI), lift('liftE', 12, 0, Math.PI / 2), lift('liftW', -12, 0, -Math.PI / 2));
  B.push(box('slideA', -4, 9, -26, 4, 10, -18, { move: { axis: [1, 0, 0], amp: 22, period: 12, phase: 0 } }));
  B.push(box('slideB', -26, 9, 18, -18, 10, 26, { move: { axis: [0, 0, 1], amp: 22, period: 14, phase: Math.PI / 2 } }));
  B.push(box('slideC', 18, 12, -4, 26, 13, 4, { move: { axis: [0, 1, 0], amp: 5, period: 9, phase: 1, base: 0 } }));
  const enemies = [];
  for (let i = 0; i < 36; i++) enemies.push({ type: 'mite', pos: [0, -300, 0] });
  for (let i = 0; i < 8; i++) enemies.push({ type: 'spitter', pos: [0, -300, 0] });
  return { blocks: B, enemies };
}

export const ARENAS = [
  (() => {
    const A = inkwell();
    return { id: 'sv-inkwell', name: 'The Inkwell', startInk: SURV.dashCharges, killY: -25, spawn: [0, HY, 30],
      hint: 'Survive. You cannot kill them: land on their heads to bounce, Slam onto them to launch. Dashes recharge.',
      blocks: A.blocks, enemies: A.enemies, anchors: [], route: [], shortcuts: [],
      gate: { min: [-1, -600, -1], max: [1, -598, 1] }, medals: { bronze: 999, silver: 999, gold: 999, ace: 999 },
      survival: { rules: { strike: 0, deflect: 0 }, seed: 7 } };
  })(),
];

// ---------- state and stepping ----------
export function initSurvival(world) {
  const l = world.level;
  world.surv = { t: 0, rand: rng(l.survival.seed), hookT: 0, hookCd: 0, hadHook: false, spawnT: 0 };
  for (const b of world.blocks) {
    const d = l.blocks.find(x => x.id === b.id);
    if (d && d.move) { b.move = d.move; b.home = { min: [...d.min], max: [...d.max] }; b.off = [0, 0, 0]; placeMover(b, 0); }
  }
  for (const e of world.enemies) { e.alive = false; e.stun = 0; e.vel = { x: 0, y: 0, z: 0 }; }
  world.gateOpen = false;
}

function moverOffset(m, t) { const s = Math.sin(2 * Math.PI * t / m.period + m.phase) * m.amp + (m.base || 0); return [m.axis[0] * s, m.axis[1] * s, m.axis[2] * s]; }
function placeMover(b, t) {
  const o = moverOffset(b.move, t), d = [o[0] - b.off[0], o[1] - b.off[1], o[2] - b.off[2]];
  for (let k = 0; k < 3; k++) { b.min[k] = b.home.min[k] + o[k]; b.max[k] = b.home.max[k] + o[k]; }
  b.off = o; return d;
}

/** Before the player moves: platforms move (carrying you), the hook's limits apply. Returns events. */
export function survivalBefore(world, stepIn, h) {
  const S = world.surv, P = world.player, b = P.body, evs = [];
  S.t += h;
  for (const blk of world.blocks) {
    if (!blk.move) continue;
    const d = placeMover(blk, S.t);
    if (b.onGround && b.groundBlock === blk) { b.pos.x += d[0]; b.pos.y += d[1]; b.pos.z += d[2]; }
  }
  S.hookCd = Math.max(0, S.hookCd - h);
  if (stepIn.grapplePressed && !P.grapple && S.hookCd > 0) { stepIn.grapplePressed = false; evs.push({ type: 'hookWait' }); }
  return evs;
}

/** After the player moves: charges, the hook timer, spawning, the swarm, touching. Returns events. */
export function survivalAfter(world, evs, h) {
  const S = world.surv, P = world.player, b = P.body, out = [];
  // Slams and Up Strokes are free here: only Dashes spend a charge
  for (const e of evs) if (e.type === 'slam' || e.type === 'airJump') P.ink += 1;
  P.ink = Math.min(SURV.dashCharges, P.ink + h / SURV.dashRecharge);
  // the hook lets go on its own, then needs to recharge
  if (P.grapple) { S.hookT += h; if (S.hookT >= SURV.hookMax) { P.grapple = null; out.push({ type: 'hookSnap' }); } }
  if (!P.grapple && S.hadHook) { S.hookCd = SURV.hookCooldown; S.hookT = 0; }
  S.hadHook = !!P.grapple;
  // wake enemies to match the wave (noSpawn: tests looking at one thing at a time)
  const want = waveAt(S.t);
  if (!S.noSpawn) for (const type of ['mite', 'spitter']) {
    let awake = world.enemies.filter(e => e.type === type && e.alive).length;
    for (const e of world.enemies) {
      if (awake >= want[type]) break;
      if (e.type !== type || e.alive) continue;
      spawn(world, e); awake++; out.push({ type: 'spawn', enemy: e });
    }
  }
  // move them
  const p = b.pos, M = SURV.mite, speed = Math.min(M.speedMax, M.speed0 + M.ramp * S.t);
  for (const e of world.enemies) {
    if (!e.alive) continue;
    e.t += h;
    if (e.stun > 0) { e.stun -= h; e.pos.y -= 1.2 * h; continue; }
    if (e.type === 'mite') {
      const dx = p.x - e.pos.x, dy = p.y + 0.2 - e.pos.y, dz = p.z - e.pos.z, d = Math.hypot(dx, dy, dz) || 1;
      let vx = dx / d * speed, vy = dy / d * speed * 0.7, vz = dz / d * speed;
      for (const o of world.enemies) {   // keep apart, so they come as a crowd, not one point
        if (o === e || !o.alive || o.type !== 'mite') continue;
        const ox = e.pos.x - o.pos.x, oy = e.pos.y - o.pos.y, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oy, oz);
        if (od > 0 && od < M.sep) { const k = (M.sep - od) / od * 3; vx += ox * k; vy += oy * k; vz += oz * k; }
      }
      e.pos.x += vx * h; e.pos.y = Math.max(0.6, e.pos.y + vy * h); e.pos.z += vz * h;
    } else if (e.type === 'spitter') {
      const T = SURV.spitter, dx = p.x - e.pos.x, dz = p.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
      const k = d > T.keep + 3 ? 1 : d < T.keep - 3 ? -1 : 0;      // hold its range, and circle
      e.pos.x += (dx / d * k - dz / d * 0.6) * T.speed * h; e.pos.z += (dz / d * k + dx / d * 0.6) * T.speed * h;
      e.pos.y = e.base.y + Math.sin(e.t * 1.3) * 0.6;
      e.fireT += h;
      if (e.fireT >= T.period) {
        e.fireT = 0;
        const fx = p.x - e.pos.x, fy = p.y - e.pos.y, fz = p.z - e.pos.z, fd = Math.hypot(fx, fy, fz) || 1;
        world.projectiles.push({ pos: { ...e.pos }, vel: { x: fx / fd * T.shot, y: fy / fd * T.shot, z: fz / fd * T.shot }, age: 0, from: e.id });
        out.push({ type: 'spit', enemy: e });
      }
    }
  }
  // touching: from above it is a bounce, otherwise it is the end
  const feet = p.y - HY;
  for (const e of world.enemies) {
    if (!e.alive || e.stun > 0) continue;
    if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > SURV.touch + (P.slamming ? 0.6 : 0)) continue;
    if (Math.abs(e.pos.y - p.y) > 1.3) continue;
    if ((b.vel.y <= 1 || P.slamming) && feet > e.pos.y - 0.1) {
      const big = P.slamming;
      b.vel.y = big ? SURV.slamBounce : SURV.bounce; b.onGround = false;
      P.slamming = false; P.jumped = false; P.airStrokeUsed = false; P.dash = null;
      e.stun = SURV.stun;
      out.push({ type: 'bounce', enemy: e, big });
      if (big) for (const o of world.enemies) if (o.alive && o !== e && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 4) o.stun = SURV.stun;
    } else { P.dead = true; out.push({ type: 'caught', enemy: e }); break; }
  }
  return out;
}

function spawn(world, e) {
  const r = world.surv.rand, p = world.player.body.pos;
  e.alive = true; e.stun = 0; e.fireT = 0; e.t = 0;
  // from the arena's rim, on the far side of you
  for (let k = 0; k < 8; k++) {
    const a = r() * Math.PI * 2, R = 34 + r() * 4;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    if (Math.hypot(x - p.x, z - p.z) > 22 || k === 7) {
      e.pos.x = x; e.pos.z = z; e.pos.y = e.type === 'spitter' ? 7 + r() * 4 : 1.5 + r() * 3;
      e.base = { ...e.pos };
      return;
    }
  }
}

/** best time survived in an arena, kept on this device */
const key = id => `inkline.survival.${id}`;
export function loadSurvivalBest(id, storage) { try { const v = Number(storage?.getItem(key(id))); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; } }
export function saveSurvivalBest(id, t, storage) { const was = loadSurvivalBest(id, storage); if (t <= was) return false; try { storage?.setItem(key(id), String(Math.round(t * 100) / 100)); } catch { /* blocked */ } return true; }
