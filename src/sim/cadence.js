// Cadence (in development): a rhythm run. You run forward on your own down a three-lane ink road, in time with
// one of the game's songs. Notes come at you on the beat, and each wants a move, made on time and in its lane:
//   tap     an orb: strike it (click)
//   air     a high orb: jump, and strike it while you are in the air
//   slam    a ground ring: slam onto it (C or right-click), straight from the road, no jump needed
//   hold    a long note: strike it and keep the button held to its end
//   barrier an ink wall: dash through it, jump over it, or be out of its lane when it reaches you
// Three fixed lanes: each left/right press moves you exactly one. Pure: no audio, no three.js. The chart comes from the song itself (its
// tempo and its sections), so drops are busy and intros and breaks are light, and it is the same every time.

export const NOTE_TYPES = ['tap', 'air', 'slam', 'hold', 'barrier'];
export const LANE_W = 3;
export const laneX = lane => lane * LANE_W;
export const LANE_SLIDE = 28;     // how fast you slide across into a new lane (1/s)
export const AIR = 0.55;          // s a jump keeps you off the road
export const DASH = 0.3;          // s a dash carries you through walls
export const JUDGE = { perfect: 0.06, great: 0.11, good: 0.17 };
const POINTS = { perfect: 300, great: 200, good: 100 };
const HURT = { miss: 6, bump: 15, drop: 3 };
const BARS = 8;
const MIN_LENGTH = 100;   // s: a short looping song goes round until at least this long
const ENERGY = { intro: 0.2, build: 0.5, dropA: 1, dropA2: 1, break: 0.3, dropB: 1, groove: 0.7, groove2: 0.75, bridge: 0.4, final: 1, final2: 1, strip: 0.25 };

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
  const length = r3(plan.length * BARS * barT);
  return { bpm: track.bpm, length, notes: notes.filter(n => n.t + (n.dur || 0) <= length) };
}

export function createRun(chart) {
  return { chart, notes: chart.notes.map(n => ({ ...n, done: false })), length: chart.length, lane: 0, x: 0, airT: 0, dashT: 0, hp: 100, score: 0,
    combo: 0, maxCombo: 0, counts: { perfect: 0, great: 0, good: 0, miss: 0 }, holding: null, over: false, finished: false, failed: false };
}

// you are in a lane the moment you press for it; the slide across is only for show
const inLane = (run, n) => n.lane === run.lane;

/** Advance to song time t (s). Returns events: judge {grade}, miss, bump, dodge, holdDone, holdDrop, fail, finish. */
export function stepRun(run, input, t, dt) {
  const out = [];
  if (run.over) return out;
  if (input.leftPressed) run.lane = Math.max(-1, run.lane - 1);
  if (input.rightPressed) run.lane = Math.min(1, run.lane + 1);
  run.x += (laneX(run.lane) - run.x) * Math.min(1, dt * LANE_SLIDE);
  run.airT = Math.max(0, run.airT - dt);
  run.dashT = Math.max(0, run.dashT - dt);
  if (input.jumpPressed) run.airT = AIR;
  if (input.dashPressed) run.dashT = DASH;
  const hurt = k => { run.hp = Math.max(0, run.hp - HURT[k]); };
  const hit = (n, grade) => {
    n.done = true; run.counts[grade]++; run.combo++; run.maxCombo = Math.max(run.maxCombo, run.combo);
    run.score += Math.round(POINTS[grade] * (1 + Math.min(run.combo, 100) / 100));
    out.push({ type: 'judge', grade, note: n });
  };
  // each press goes to the nearest note it can take, in reach and in your lane
  // a press is judged at the moment it was made (input.at, in song time), not when the frame came round
  const take = (ok, kind) => {
    const tp = input.at?.[kind] ?? t;
    let best = null, bd = JUDGE.good + 1e-9;
    for (const n of run.notes) {
      if (n.t > tp + JUDGE.good) break;
      if (n.done || !ok(n)) continue;
      const d = Math.abs(tp - n.t);
      if (d <= bd && inLane(run, n)) { best = n; bd = d; }
    }
    if (best) hit(best, bd <= JUDGE.perfect ? 'perfect' : bd <= JUDGE.great ? 'great' : 'good');
    return best;
  };
  // a strike: an orb, a long note (then keep holding), or a high orb while you are in the air
  if (input.strikePressed) { const n = take(n => n.type === 'tap' || n.type === 'hold' || (n.type === 'air' && run.airT > 0), 'strike'); if (n?.type === 'hold') run.holding = n; }
  // a slam (C, or right-click): a ground ring, straight from the road
  if (input.slamPressed || input.deflectPressed) take(n => n.type === 'slam', input.slamPressed ? 'slam' : 'deflect');
  const H = run.holding;
  if (H) {
    // done at its end however long you keep holding after; letting go in the last stretch counts too
    const end = H.t + H.dur, grace = Math.max(0.15, H.dur * 0.25);
    const done = () => { run.holding = null; run.score += 150; out.push({ type: 'holdDone', note: H }); };
    if (t >= end) done();
    else if (!input.strikeHeld && t > H.t + 0.08) {
      if (t >= end - grace) done();
      else { run.holding = null; run.combo = 0; hurt('drop'); out.push({ type: 'holdDrop', note: H }); }
    }
  }
  // notes gone by: misses; barriers reaching you: a bump, or a dodge
  for (const n of run.notes) {
    if (n.done) continue;
    if (n.t > t + 0.001) break;
    if (n.type === 'barrier') {
      n.done = true;
      if (inLane(run, n) && run.airT <= 0 && run.dashT <= 0) { run.combo = 0; hurt('bump'); out.push({ type: 'bump', note: n }); }
      else { run.score += 50; out.push({ type: 'dodge', note: n }); }
    } else if (t > n.t + JUDGE.good) { n.done = true; run.counts.miss++; run.combo = 0; hurt('miss'); out.push({ type: 'miss', note: n }); }
  }
  if (run.hp <= 0) { run.over = true; run.failed = true; out.push({ type: 'fail' }); }
  else if (t >= run.length + 0.5 || (run.notes.every(n => n.done) && !run.holding && t > (run.notes.at(-1)?.t ?? 0) + 1)) {
    run.over = true; run.finished = true; out.push({ type: 'finish' });
  }
  return out;
}

/** how well you played, 0..1: Perfect counts in full, Great 0.7, Good 0.4, a miss nothing */
export function accuracyOf(run) {
  const c = run.counts, n = c.perfect + c.great + c.good + c.miss;
  return n ? (c.perfect + 0.7 * c.great + 0.4 * c.good) / n : 0;
}
export function gradeOf(run) {
  const a = accuracyOf(run);
  return a >= 0.95 ? 'S' : a >= 0.85 ? 'A' : a >= 0.7 ? 'B' : a >= 0.5 ? 'C' : 'D';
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
