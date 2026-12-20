// Cadence (in development): a two-button rhythm run along a path, in first person. Each song lays its own winding road
// through the sky (straights, corners and ramps, from the song's own tempo and sections), and you run it on your own at
// a steady pace: you only steer. Notes wait along the road, one per note of the song, each with a ring closing in on it:
// a blot you slash (left-click), or an ink orb you deflect (right-click). Hit when the ring is just around it: how close
// it is to the edge (before or past) says Perfect, Great, Good or Bad, and one you let go by is a Miss. The wrong button
// does nothing. No jumping, dashing, hooking or slamming here, and slashes never dash you. Pure: no audio, no three.js.
import { TUNE } from './config.js';
import { course } from './course.js';

const HY = TUNE.bodyHalf.y;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // N E S W, as the course builder has them

export const CAD = {
  run: TUNE.groundSpeed,       // m/s: the pace you run at, always
  half: 2.6,                   // m: half the road's width
  corner: 6,                   // m: a corner pad's side
  edge: 0.62,                  // m: an enemy's edge (its ink body and outline)
  open: 4,                     // the ring starts this many times the edge
  leadBeats: 2, leadMin: 0.9,  // the ring takes 2 beats to close (at least 0.9 s)
  reach: 15, reachY: 3, assistAhead: 7,        // how far a slash reaches (and how far up or down)
  ahead: 9,                    // m: on its beat a note is this far in front of you, so you hit it as you come up to it
  spacing: 1, calmSpacing: 2, minGap: 0.5,   // beats between notes (busy parts, calm parts), and never closer than this (s)
  cone: 100,                   // degrees either side of where you look: anything not behind you (round a corner too)
  judge: { perfect: 0.07, great: 0.13, good: 0.2, bad: 0.28 },
  // the health bar: every hit fills it back up, misses drain it, and each miss in a row drains more than the last
  // (from full, about six misses in a row ends the run); a hit stops the streak
  hp: 100, hurt: { miss: 8, missStep: 4, bad: 3, fall: 15 }, heal: { perfect: 5, great: 4, good: 2 },
  low: 1.3,                    // m above the road: a slash note
  orb: 1.8,                    // m above the road: a deflect note
  gap: 5,
  sOff: 6,                     // m of road behind where you start
  catchUp: 4,                  // m/s at most that keeping to the song adds or takes off
  holdDeflect: 0.35,           // this share of hold notes are deflect holds (the rest slash holds)
  letGo: 0.2,                  // s: letting go of a hold this close to its end still finishes it
  holdMin: 0.75,               // s: a hold lasts at least this long (a beat at a fast tempo is too short to feel or see)
};
const POINTS = { perfect: 300, great: 200, good: 100, bad: 30 };
const BARS = 8;
const MIN_LENGTH = 100;   // s: a short looping song goes round until at least this long
const ENERGY = { intro: 0.2, build: 0.5, dropA: 1, dropA2: 1, break: 0.3, dropB: 1, groove: 0.7, groove2: 0.75, bridge: 0.4, final: 1, final2: 1, strip: 0.25 };
const ACC = { perfect: 1, great: 0.7, good: 0.4, bad: 0.15, miss: 0 };

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const r3 = v => Math.round(v * 1e6) / 1e6;

/** The chart for a track: { bpm, length (s), notes: [{ t, type, lane, dur? }] } in time order. */
export function makeChart(track) {
  const r = rng(hash(track.id || 'x')), beat = 60 / track.bpm, eighth = beat / 2, barT = beat * 4;
  const notes = [];
  let prev = null, busyUntil = 0;
  const pickType = e => { const x = r(); return x < 0.52 ? 'tap' : x < 0.68 ? 'air' : x < 0.78 ? 'slam' : x < 0.88 && e >= 0.4 ? 'hold' : x < 0.88 ? 'tap' : 'barrier'; };
  // the song as the music plays it: through once, then round again from its loop point, until it has lasted a while
  const plan = [...track.song];
  for (let k = track.loopFrom ?? 0; plan.length * BARS * barT < MIN_LENGTH; k = k + 1 >= track.song.length ? (track.loopFrom ?? 0) : k + 1) plan.push(track.song[k]);
  plan.forEach((sec, k) => {
    const e = ENERGY[sec.name] ?? 0.5;
    for (let b = 0; b < BARS; b++) {
      const bar = k * BARS + b;
      if (bar < 2) continue;   // a two-bar run-up
      const n = Math.max(1, Math.min(7, Math.round(1 + e * 5 + (r() - 0.5))));
      // downbeats first, then the backbeat, then the offbeats; a little shuffle inside each tier
      const tiers = [[0, 4], [2, 6], [3, 7, 1, 5]].map(t => t.sort(() => r() - 0.5));
      const slots = tiers.flat().slice(0, n).sort((a, z) => a - z);
      for (const s of slots) {
        const t = r3(bar * barT + s * eighth);
        if (t < busyUntil - 1e-9) continue;
        const type = pickType(e);
        const gap = prev ? t - prev.t : 99;
        let lane = prev ? prev.lane : 0;
        if (gap >= 2 * beat - 1e-9) lane = Math.floor(r() * 3) - 1;
        else if (gap >= beat - 1e-9 && r() < 0.6) lane = Math.max(-1, Math.min(1, lane + (r() < 0.5 ? -1 : 1)));
        const note = { t, type, lane };
        if (type === 'hold') { note.dur = r3(beat * (r() < 0.5 ? 1 : 2)); busyUntil = t + note.dur + eighth; }
        notes.push(note); prev = note;
      }
    }
  });
  // a barrier never sits in the lane of a note just before or after it, so there is always a way round
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i]; if (n.type !== 'barrier') continue;
    const near = notes.filter((m, j) => j !== i && m.type !== 'barrier' && Math.abs(m.t - n.t) < 1.5 * beat).map(m => m.lane);
    const free = [-1, 0, 1].filter(l => !near.includes(l));
    if (free.length) n.lane = free[Math.floor(r() * free.length)]; else n.type = 'tap';
  }
  const length = r3(Math.min(plan.length * BARS * barT, track.duration ?? Infinity));
  return { bpm: track.bpm, length, energies: plan.map(sec => ENERGY[sec.name] ?? 0.5), notes: notes.filter(n => n.t + (n.dur || 0) <= length) };
}


/** the grade for a slash `d` seconds off the beat (early or late), or null when it is too far off to count */
export function gradeFor(d) {
  const a = Math.abs(d), J = CAD.judge;
  return a <= J.perfect ? 'perfect' : a <= J.great ? 'great' : a <= J.good ? 'good' : a <= J.bad ? 'bad' : null;
}
/** the ring's radius at time `now` for a note on beat `t`: wide at first, on the enemy's edge on the beat, inside it after; null when not shown */
export function ringRadius(t, now, lead) {
  if (now < t - lead || now > t + CAD.judge.bad) return null;
  const r = CAD.edge * (1 + (CAD.open - 1) * (t - now) / lead);
  return Math.max(CAD.edge * 0.15, r);
}

/** the point `s` metres along the road (its centre line): { x, z, top, d } */
export function pathAt(C, s) {
  const segs = C.segs;
  let lo = 0, hi = segs.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].s0 <= s) lo = m; else hi = m - 1; }
  const g = segs[lo], u = Math.max(0, Math.min(g.len, s - g.s0)), [dx, dz] = DIRS[g.d];
  return { x: g.x + dx * u, z: g.z + dz * u, top: g.top0 + (g.top1 - g.top0) * (g.len ? u / g.len : 0), d: g.d };
}

/** how far along the road a point is: the nearest point of the road within `win` metres of `near` */
export function progressOf(C, pos, near, win = 18) {
  let best = near, bd = Infinity;
  for (const g of C.segs) {
    if (g.s0 > near + win || g.s0 + g.len < near - win) continue;
    const [dx, dz] = DIRS[g.d], u = Math.max(0, Math.min(g.len, (pos.x - g.x) * dx + (pos.z - g.z) * dz));
    const px = g.x + dx * u, pz = g.z + dz * u, d = Math.hypot(pos.x - px, pos.z - pz);
    if (d < bd) { bd = d; best = g.s0 + u; }
  }
  return best;
}

/** The road for a song, as a level the game world can run. */
export function makeCadenceLevel(track) {
  const chart = makeChart(track), r = rng(hash(`${track.id}/road`)), beat = 60 / track.bpm, barT = beat * 4, R = CAD.run;
  const lead = Math.max(CAD.leadMin, CAD.leadBeats * beat);
  const B = course(`cd-${track.id}-`), segs = [], segOf = {}, gaps = [];
  let s = 0, turns = 0;
  const cur = () => B.cursor;
  const mark = (len, top1) => { const c = cur(); segs.push({ s0: s, len, x: c.x, z: c.z, d: c.d, top0: c.top, top1: top1 ?? c.top }); s += len; };
  const tag = from => { for (let i = from; i < B.done().blocks.length; i++) segOf[B.done().blocks[i].id] = segs.length; };
  const piece = (len, fn, top1) => { const n0 = B.done().blocks.length; tag(n0); mark(len, top1); fn(); tag(n0); };
  // a gap goes where a wall note is: on the flat, clear of corners and the start
  const sOfT = t => CAD.sOff + R * t;
  const walls = [];   // no gaps: there is no jumping in Cadence
  const flat = (len, w0) => {
    // a straight stretch from s to s+len, cut by any wall notes that fall in it
    let a = 0;
    for (const wl of walls) {
      const at = wl.s - s;
      if (wl.used || at < a + 4 || at > len - 4) continue;
      if (at - CAD.gap / 2 - a > 0.01) piece(at - CAD.gap / 2 - a, () => B.pad(at - CAD.gap / 2 - a, { w: w0 }));
      piece(CAD.gap, () => B.gap(CAD.gap));
      wl.used = true; gaps.push({ t: wl.t, s: wl.s }); a = at + CAD.gap / 2;
    }
    if (len - a > 0.01) piece(len - a, () => B.pad(len - a, { w: w0 }));
  };
  const total = sOfT(chart.length) + 2;
  piece(CAD.sOff, () => B.pad(CAD.sOff, { w: CAD.half }));
  let bar = 0, lastTurnS = -99;
  const energyAt = t => { return chart.energies[Math.floor(t / (barT * 8))] ?? 0.5; };
  while (s < total) {
    const t = (s - CAD.sOff) / R, e = energyAt(t), len = Math.min(R * barT, total - s + 0.01), c = cur();
    const canTurn = bar >= 2 && s - lastTurnS >= 12 && len > CAD.corner + 4;
    const x = r();
    if (canTurn && (c.d !== 0 || x < 0.35 + 0.35 * e)) {
      // a corner: from north, off east or west; from east or west, always back north (so the road never folds over itself)
      const side = c.d === 1 ? 'left' : c.d === 3 ? 'right' : r() < 0.5 ? 'left' : 'right';
      const half = CAD.corner / 2;
      const n0 = B.done().blocks.length; tag(n0);
      mark(half); B.turn(side, { size: CAD.corner, far: false });
      // the turn moved the cursor to the far side: the second half of the corner runs along the new heading
      const after = cur(); s -= 0; segs.push({ s0: s, len: half, x: after.x - DIRS[after.d][0] * half, z: after.z - DIRS[after.d][1] * half, d: after.d, top0: after.top, top1: after.top }); s += half;
      tag(n0); turns++; lastTurnS = s;
      flat(len - CAD.corner, CAD.half);
    } else if (bar >= 2 && x > 0.72 && len >= R * barT * 0.99) {
      // a ramp over the bar, up or down, keeping the road within a band of heights
      const rise = c.top > 8 ? -3 : c.top < -4 ? 3 : r() < 0.5 ? 3 : -3;
      piece(len, () => B.ramp(len, rise, { w: CAD.half }), c.top + rise);
    } else flat(len, CAD.half);
    bar++;
  }
  const gateAt = cur();
  mark(16); B.gate(16);   // the last stretch, through the gate, is part of the road too
  const stop = s - 6;     // where the run comes to rest, just short of the gate's arch
  const L = B.done();
  // the notes: one each, along the road where you will be on its beat. Orbs, slams and walls in the song are deflects; the rest are slashes
  const notes = [], enemies = [];
  let side = 1;
  let lastT = -9;
  for (const n of chart.notes) {
    // room to breathe: a beat between notes where the song is busy, two where it is calm
    const e = chart.energies[Math.floor(n.t / (barT * 8))] ?? 0.5;
    if (n.t - lastT < Math.max(CAD.minGap, beat * (e >= 0.7 ? CAD.spacing : CAD.calmSpacing)) - 1e-6) continue;
    let hold = n.type === 'hold' ? Math.max(n.dur, CAD.holdMin) : 0;
    if (hold && n.t + hold > chart.length) hold = 0;   // no hold runs past the end of the song
    lastT = n.t + hold;   // nothing else comes until a hold is over
    const kind = n.type === 'air' || n.type === 'slam' || n.type === 'barrier' || (hold && r() < CAD.holdDeflect) ? 'deflect' : 'slash';
    const at = pathAt({ segs }, sOfT(n.t) + CAD.ahead);
    side = -side;
    const [rx, rz] = DIRS[(at.d + 1) % 4], off = kind === 'deflect' ? 0 : side * 0.9;
    const pos = [at.x + rx * off, at.top + (kind === 'deflect' ? CAD.orb : CAD.low), at.z + rz * off];
    const note = { t: n.t, kind };
    if (hold) { note.hold = hold; note.off = off; note.y = pos[1] - at.top; }   // a hold: its length (s), and where its line runs beside the road
    notes.push(note); enemies.push({ type: kind === 'deflect' ? 'floater' : 'blot', pos });
  }
  const lowTop = Math.min(...segs.map(g => Math.min(g.top0, g.top1)));
  const start = pathAt({ segs }, CAD.sOff);
  return {
    id: `cadence-${track.id}`, name: track.name, startInk: 0, killY: lowTop - 30,
    spawn: [start.x, start.top + HY, start.z], hint: '',
    blocks: L.blocks, ramps: L.ramps, enemies, anchors: [], route: [], shortcuts: [],
    gate: L.gate, medals: { bronze: 9999, silver: 9998, gold: 9997, ace: 9996 },
    cadence: { track: track.id, bpm: track.bpm, length: chart.length, lead, segs, segOf, gaps, notes, turns, sOff: CAD.sOff, end: gateAt, stop },
  };
}

// ---- the run: hooks the world calls around each step ----
/** a judged hit (a press, or a hold held to its end): counts, combo, health, score */
function tally(K, grade) {
  K.counts[grade]++;
  if (grade === 'bad') { K.combo = 0; K.hp = Math.max(0, K.hp - CAD.hurt.bad); }
  else { K.combo++; K.maxCombo = Math.max(K.maxCombo, K.combo); K.hp = Math.min(CAD.hp, K.hp + CAD.heal[grade]); }
  K.missRun = 0;
  K.score += Math.round(POINTS[grade] * (1 + Math.min(K.combo, 100) / 100));
}
/** a miss: misses in a row cost more and more */
function missOne(K) {
  K.counts.miss++; K.combo = 0;
  K.hp = Math.max(0, K.hp - (CAD.hurt.miss + CAD.hurt.missStep * K.missRun)); K.missRun++;
}
export function initCadence(world) {
  const C = world.level.cadence;
  world.cad = { C, t: 0, started: false, hp: CAD.hp, score: 0, combo: 0, maxCombo: 0, counts: { perfect: 0, great: 0, good: 0, bad: 0, miss: 0 },
    next: 0, failed: false, done: false, assist: false, missRun: 0, hold: null };   // hold: the hold note being held { i, kind, end }   // assist: set before the song starts (the start card's switch)
  world.player.ink = 0;
  world.gateOpen = true;
}

/** Before the player moves: you run on your own and steer; a slash is judged here and never lunges. Strips what it handles. */
export function cadenceBefore(world, stepIn, h) {
  const K = world.cad, P = world.player, b = P.body, out = [];
  if (!K.started) { K.started = true; out.push({ type: 'cadStart' }); }
  const t = world.elapsed;
  // the way you look is the way you run; strafing nudges you across the road
  const want = Math.min(K.C.sOff + CAD.run * t, K.C.stop ?? Infinity), at = progressOf(K.C, b.pos, want);
  let fx, fz, mx, mz;
  if (K.assist) {
    // the assist walks you (only that: you still hit the notes): it heads for the middle of the road a few metres on
    const to = pathAt(K.C, at + CAD.assistAhead), dx = to.x - b.pos.x, dz = to.z - b.pos.z, dl = Math.hypot(dx, dz) || 1;
    fx = mx = dx / dl; fz = mz = dz / dl;
  } else {
    const f = stepIn.forward, fl = Math.hypot(f.x, f.z) || 1; fx = f.x / fl; fz = f.z / fl;
    const m = stepIn.move || { x: 0, z: 0 }, side = Math.max(-1, Math.min(1, m.x * -fz + m.z * fx));
    mx = fx + -fz * side * 0.45; mz = fz + fx * side * 0.45; const ml = Math.hypot(mx, mz); mx /= ml; mz /= ml;
  }
  stepIn.move = { x: mx, z: mz };
  // you keep to the song: a touch slower when you are ahead of where it says (say, after cutting a corner), faster when behind
  // at the end of the road you come to rest at the gate (and never run on into it)
  const pace = CAD.run + Math.max(-CAD.catchUp, Math.min(CAD.catchUp, (want - at) * 3));
  const sp = Math.min(pace, Math.max(0, ((K.C.stop ?? Infinity) - at) * 3));   // easing to a stop over the last few metres
  b.vel.x = mx * sp; b.vel.z = mz * sp;
  const press = stepIn.strikePressed ? 'slash' : stepIn.deflectPressed ? 'deflect' : null;   // hitting is always yours, assist or not
  if (K.hold) {
    // a hold: keep its button down to the end (letting go a moment early is fine); letting go sooner misses its end
    const Hd = K.hold, down = Hd.kind === 'slash' ? stepIn.strikeHeld : stepIn.deflectHeld;
    if (t >= Hd.end || (!down && t >= Hd.end - CAD.letGo)) { K.hold = null; tally(K, 'perfect'); out.push({ type: 'cadHit', grade: 'perfect', hold: 'end', i: Hd.i }); }
    else if (!down) { K.hold = null; missOne(K); out.push({ type: 'cadMiss', hold: 'end', i: Hd.i }); }
  }
  for (const k of ['jumpPressed', 'dashPressed', 'slamPressed', 'grapplePressed', 'deflectPressed', 'strikePressed']) stepIn[k] = false;
  stepIn.grappleHeld = false; stepIn.jumpHeld = false;
  if (press) {
    const cos = Math.cos(CAD.cone * Math.PI / 180), J = CAD.judge.bad;
    let best = null, bd = Infinity;
    for (let i = K.next; i < K.C.notes.length; i++) {
      const n = K.C.notes[i], e = world.enemies[i];
      if (n.t > t + J) break;
      if (!e.alive || n.kind !== press) continue;
      const d = t - n.t; if (Math.abs(d) > J) continue;
      const dx = e.pos.x - b.pos.x, dy = e.pos.y - b.pos.y, dz = e.pos.z - b.pos.z, hd = Math.hypot(dx, dz);
      if (hd > CAD.reach || Math.abs(dy) > CAD.reachY) continue;
      if (hd > 4 && (dx * fx + dz * fz) / hd < cos) continue;
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = { i, d, e }; }
    }
    if (best) {
      const grade = gradeFor(best.d), n = K.C.notes[best.i];
      best.e.alive = false; tally(K, grade);
      if (n.hold) K.hold = { i: best.i, kind: n.kind, end: n.t + n.hold };
      out.push({ type: 'cadHit', grade, off: best.d, enemy: best.e, hold: n.hold ? 'start' : undefined });
      if (press === 'deflect') out.push({ type: 'deflectSwing' });
      out.push({ type: 'kill', enemy: best.e, via: press === 'deflect' ? 'deflect' : 'cadence', quiet: true });
    } else out.push({ type: press === 'deflect' ? 'deflectSwing' : 'whiff' });
  }
  return out;
}

/** After the player moves: misses, falling off (back onto the road where the song is), the end of the song. */
export function cadenceAfter(world, h) {
  const K = world.cad, C = K.C, P = world.player, b = P.body, t = world.elapsed, out = [];
  while (K.next < C.notes.length) {
    const n = C.notes[K.next], e = world.enemies[K.next];
    if (e.alive && t <= n.t + CAD.judge.bad) break;
    if (e.alive) { e.alive = false; missOne(K); if (n.hold) K.counts.miss++; out.push({ type: 'cadMiss', enemy: e }); }   // a missed hold misses its end too
    K.next++;
  }
  const songS = Math.min(C.sOff + CAD.run * t, C.stop ?? Infinity), here = pathAt(C, songS);
  if (b.pos.y < here.top - 9 || b.pos.y < world.level.killY) {
    // back on the road where you should be by now (past any gap), facing along it
    let s = Math.min(songS + 2, (C.stop ?? Infinity) - 1);
    for (const g of C.gaps) if (Math.abs(g.s - s) < CAD.gap) s = g.s + CAD.gap;
    const at = pathAt(C, s), [dx, dz] = DIRS[at.d];
    b.pos.x = at.x; b.pos.y = at.top + HY + 0.05; b.pos.z = at.z; b.vel.y = 0; b.onGround = false;
    world.prevPos = { ...b.pos };
    K.combo = 0; K.hp = Math.max(0, K.hp - CAD.hurt.fall);
    out.push({ type: 'cadFall', yaw: Math.atan2(dx, dz) });
  }
  if (K.hp <= 0 && !K.done) { K.done = true; K.failed = true; out.push({ type: 'cadFinish', failed: true }); }
  else if (!K.done && t >= C.length + 1) { K.done = true; out.push({ type: 'cadFinish', failed: false }); }
  return out;
}

/** a song's difficulty, by its tempo for now (faster songs bring notes and turns sooner) */
export const DIFFICULTIES = [{ name: 'Easy', below: 125 }, { name: 'Normal', below: 140 }, { name: 'Hard', below: 160 }, { name: 'Expert', below: Infinity }];
export const difficultyOf = track => DIFFICULTIES.find(d => track.bpm < d.below).name;

/** how well you played, 0..1: Perfect counts in full, Great 0.7, Good 0.4, Bad 0.15, a miss nothing */
export function accuracyOf(run) {
  const c = run.counts, n = c.perfect + c.great + c.good + (c.bad || 0) + c.miss;
  return n ? (c.perfect * ACC.perfect + c.great * ACC.great + c.good * ACC.good + (c.bad || 0) * ACC.bad) / n : 0;
}
export function gradeOf(run) {
  const a = accuracyOf(run);
  return a >= 0.93 ? 'S' : a >= 0.82 ? 'A' : a >= 0.67 ? 'B' : a >= 0.48 ? 'C' : 'D';
}

const key = id => `inkline.cadence.${id}`;
export function loadCadenceBest(id, storage) {
  try { const v = JSON.parse(storage?.getItem(key(id)) ?? 'null'); return v && Number.isFinite(v.score) ? v : null; } catch { return null; }
}
/** keep the higher score; returns true when it was kept */
export function saveCadenceBest(id, best, storage) {
  const was = loadCadenceBest(id, storage);
  if (was && was.score >= best.score) return false;
  try { storage?.setItem(key(id), JSON.stringify(best)); } catch { /* blocked */ }
  return true;
}
