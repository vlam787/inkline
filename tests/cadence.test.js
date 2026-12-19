import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/tracks.js';
import { makeChart, createRun, stepRun, laneX, JUDGE, gradeOf, loadCadenceBest, saveCadenceBest, NOTE_TYPES } from '../src/sim/cadence.js';

const idle = (o = {}) => ({ move: { x: 0, z: 0 }, leftPressed: false, rightPressed: false, strikeHeld: false, strikePressed: false, jumpPressed: false, dashPressed: false, slamPressed: false, deflectPressed: false, grapplePressed: false, grappleHeld: false, ...o });
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

/** play a chart with a perfect bot: in the right lane early, a jump just before a high orb, each strike exactly on time */
function autoplay(chart, { offset = 0, lanes = true, dash = false } = {}) {
  const run = createRun(chart), dt = 1 / 240, evs = [];
  let hold = null;
  for (let t = 0; t < chart.length + 1.5 && !run.over; t += dt) {
    const next = run.notes.find(n => !n.done && n.type !== 'barrier' && n.t >= t - 0.02);
    const want = next ? next.lane : 0, odd = Math.round(t / dt) % 2;   // one tap per lane, on alternate frames
    const steer = { leftPressed: lanes && odd && want < run.lane, rightPressed: lanes && odd && want > run.lane };
    const due = run.notes.filter(n => !n.done && n.type !== 'barrier' && Math.abs(n.t + offset - t) < dt / 2);
    const i = idle(steer);
    for (const n of due) { if (n.type === 'slam') i.slamPressed = true; else i.strikePressed = true; if (n.type === 'hold') hold = n; }
    if (hold && t < hold.t + hold.dur) i.strikeHeld = true; else hold = null;
    if (i.strikePressed) i.strikeHeld = true;
    // a high orb: jump a moment before it, then strike in the air
    if (run.notes.some(n => n.type === 'air' && !n.done && Math.abs(n.t + offset - 0.2 - t) < dt / 2)) i.jumpPressed = true;
    // a barrier: hop it, or dash through it
    if (run.notes.some(n => n.type === 'barrier' && !n.done && Math.abs(n.t - 0.12 - t) < dt / 2)) i[dash ? 'dashPressed' : 'jumpPressed'] = true;
    evs.push(...stepRun(run, i, t + dt, dt));
  }
  return { run, evs };
}

test('a chart comes from the song: on its beat grid, inside the song, never two notes closer than an eighth', () => {
  for (const tr of TRACKS) {
    const c = makeChart(tr), beat = 60 / tr.bpm;
    assert.ok(c.notes.length > 100, `${tr.id}: ${c.notes.length} notes`); assert.ok(c.length >= 100);
    assert.ok(c.length > 60 && c.notes.at(-1).t <= c.length);
    for (let i = 1; i < c.notes.length; i++) assert.ok(c.notes[i].t - c.notes[i - 1].t >= beat / 2 - 1e-6, `${tr.id} spacing at ${i}`);
    for (const n of c.notes) { assert.ok(Math.abs(n.t / (beat / 2) - Math.round(n.t / (beat / 2))) < 1e-4, 'on the grid'); assert.ok([-1, 0, 1].includes(n.lane)); assert.ok(NOTE_TYPES.includes(n.type)); }
    assert.deepEqual(makeChart(tr), c, 'the same every time');
  }
});

test('drops are busier than intros and breaks, and every kind of note turns up', () => {
  const tr = TRACKS[0], c = makeChart(tr), bar = 4 * 60 / tr.bpm * 8;
  const inSec = name => { let n = 0, secs = 0; tr.song.forEach((s, k) => { if (s.name.startsWith(name)) { secs++; n += c.notes.filter(x => x.t >= k * bar && x.t < (k + 1) * bar).length; } }); return n / Math.max(1, secs); };
  assert.ok(inSec('drop') > inSec('intro') * 1.8, `${inSec('drop')} vs ${inSec('intro')}`);
  assert.ok(inSec('drop') > inSec('break'));
  for (const type of NOTE_TYPES) assert.ok(c.notes.some(n => n.type === type), type);
  // a hold has nothing else on top of it
  for (const h of c.notes.filter(n => n.type === 'hold')) assert.ok(!c.notes.some(n => n !== h && n.t > h.t - 1e-6 && n.t < h.t + h.dur + 1e-6));
});

test('five kinds of note: orbs you strike, high orbs you jump and strike, rings you slam, long notes you click and hold, walls you dash or jump through', () => {
  assert.deepEqual(NOTE_TYPES, ['tap', 'air', 'slam', 'hold', 'barrier']);
  for (const tr of TRACKS) assert.ok(makeChart(tr).notes.every(n => NOTE_TYPES.includes(n.type)), tr.id);
});

test('a high orb needs you in the air: striking it from the ground does nothing, jumping alone does nothing', () => {
  const c = { bpm: 60, length: 4, notes: [{ t: 1, type: 'air', lane: 0 }, { t: 2, type: 'air', lane: 0 }, { t: 3, type: 'air', lane: 0 }] };
  const run = createRun(c), dt = 1 / 240;
  for (let t = 0; t < 3.6; t += dt) {
    const near = x => Math.abs(t - x) < dt / 2;
    stepRun(run, idle({ strikePressed: near(1) || near(3), jumpPressed: near(1.8) || near(2.8) }), t, dt);
  }
  assert.equal(run.counts.perfect, 1); assert.equal(run.counts.miss, 2);
});

test('a slam ring is hit straight from the ground, by the slam key or right-click, with no jump', () => {
  const c = { bpm: 60, length: 3, notes: [{ t: 1, type: 'slam', lane: 0 }, { t: 2, type: 'slam', lane: 0 }] };
  const run = createRun(c), dt = 1 / 240;
  for (let t = 0; t < 2.6; t += dt) stepRun(run, idle({ slamPressed: Math.abs(t - 1) < dt / 2, deflectPressed: Math.abs(t - 2) < dt / 2 }), t, dt);
  assert.equal(run.counts.perfect, 2); assert.equal(run.airT, 0);
});

test('a dash takes you through a wall', () => {
  const { run, evs } = autoplay(makeChart(TRACKS[1]), { dash: true });
  assert.ok(!evs.some(e => e.type === 'bump')); assert.ok(evs.some(e => e.type === 'dodge')); assert.equal(run.hp, 100);
});

test('a perfect player gets every note Perfect, an S, and never takes a hit', () => {
  const c = makeChart(TRACKS[1]), { run, evs } = autoplay(c);
  assert.equal(run.counts.miss, 0); assert.equal(run.counts.good + run.counts.great, 0);
  assert.equal(run.hp, 100); assert.ok(!evs.some(e => e.type === 'bump'));
  assert.equal(gradeOf(run), 'S'); assert.ok(run.finished); assert.equal(run.maxCombo, run.counts.perfect);
});

test('late presses score lower: great, then good, then nothing', () => {
  const c = { bpm: 60, length: 10, notes: [1, 2, 3, 4, 5, 6, 7, 8].map(t => ({ t, type: 'tap', lane: 0 })) };
  const at = off => autoplay(c, { offset: off }).run.counts;
  assert.ok(at(JUDGE.perfect + 0.01).great > 0);
  assert.ok(at(JUDGE.great + 0.01).good > 0);
  const late = at(JUDGE.good + 0.03); assert.equal(late.perfect + late.great + late.good, 0);
});

test('you have to be in the note\'s lane to hit it', () => {
  const c = makeChart(TRACKS[0]), { run } = autoplay(c, { lanes: false });
  const off = c.notes.filter(n => n.type !== 'barrier' && n.lane !== 0).length;
  assert.ok(run.counts.miss >= Math.min(off, 1)); assert.ok(run.counts.miss > 10);
});

test('doing nothing misses everything and the run fails; mashing is not an S', () => {
  const c = makeChart(TRACKS[0]), run = createRun(c), evs = [];
  for (let t = 0; t < c.length && !run.over; t += 1 / 120) evs.push(...stepRun(run, idle(), t, 1 / 120));
  assert.ok(run.failed); assert.ok(evs.some(e => e.type === 'fail'));
  const r2 = createRun(c);
  for (let t = 0, k = 0; t < c.length + 1 && !r2.over; t += 1 / 120, k++) stepRun(r2, idle({ strikePressed: true, jumpPressed: k % 2 === 0, slamPressed: k % 3 === 0 }), t, 1 / 120);
  assert.notEqual(gradeOf(r2), 'S');
});

test('running into a barrier costs health and the combo; jumping over or stepping round it does not', () => {
  const c = { bpm: 120, length: 4, notes: [{ t: 1, type: 'barrier', lane: 0 }, { t: 2, type: 'barrier', lane: 0 }, { t: 3, type: 'barrier', lane: 0 }] };
  const run = createRun(c), evs = [];
  for (let t = 0; t < 3.5; t += 1 / 240) {
    const i = idle();
    if (Math.abs(t - 1.85) < 1 / 480) i.jumpPressed = true;            // hop the second
    if (Math.abs(t - 2.4) < 1 / 480) i.rightPressed = true;            // side-step the third
    evs.push(...stepRun(run, i, t, 1 / 240));
  }
  assert.equal(evs.filter(e => e.type === 'bump').length, 1);
  assert.equal(evs.filter(e => e.type === 'dodge').length, 2);
  assert.ok(run.hp < 100);
});

test('a hold has to be held to its end', () => {
  const c = { bpm: 120, length: 4, notes: [{ t: 1, type: 'hold', lane: 0, dur: 1 }] };
  const play = (until, key = 'strike') => { const run = createRun(c), evs = []; for (let t = 0; t < 3; t += 1 / 240) evs.push(...stepRun(run, idle({ [`${key}Pressed`]: Math.abs(t - 1) < 1 / 480, [`${key}Held`]: t >= 1 - 1 / 480 && t < until }), t, 1 / 240)); return evs; };
  assert.ok(play(2.1).some(e => e.type === 'holdDone'));
  assert.ok(play(1.4).some(e => e.type === 'holdDrop'));
  // holding well past the end is fine, and so is letting go just before it
  const long = play(2.9); assert.equal(long.filter(e => e.type === 'holdDone').length, 1); assert.ok(!long.some(e => e.type === 'holdDrop'));
  assert.ok(play(1.88).some(e => e.type === 'holdDone'), 'a slightly early release still counts');
  // the hook no longer plays any part
  assert.ok(!play(2.1, 'grapple').some(e => e.type === 'judge' || e.type === 'holdDone'));
});

test('three fixed lanes: each press moves exactly one lane, never off the road', () => {
  const run = createRun({ bpm: 60, length: 9, notes: [] }), dt = 1 / 120;
  const press = k => stepRun(run, idle({ [k]: true }), 0, dt);
  assert.equal(run.lane, 0);
  press('rightPressed'); assert.equal(run.lane, 1);
  press('rightPressed'); assert.equal(run.lane, 1);
  press('leftPressed'); press('leftPressed'); press('leftPressed'); assert.equal(run.lane, -1);
  for (let k = 0; k < 60; k++) stepRun(run, idle(), 0, dt);
  assert.ok(Math.abs(run.x - laneX(-1)) < 0.01, 'slides into the lane');
});

test('a note counts as soon as you are in its lane, mid-slide included', () => {
  const run = createRun({ bpm: 60, length: 3, notes: [{ t: 1, type: 'tap', lane: 1 }] });
  stepRun(run, idle(), 0.9, 1 / 120);
  stepRun(run, idle({ rightPressed: true, strikePressed: true }), 1, 1 / 120);
  assert.equal(run.counts.perfect, 1);
});

test('a press is judged at the moment it was made, not when the frame came round', () => {
  const run = createRun({ bpm: 60, length: 3, notes: [{ t: 1, type: 'tap', lane: 0 }] });
  stepRun(run, idle({ strikePressed: true, at: { strike: 1.005 } }), 1.04, 1 / 25);   // a slow frame, 35 ms late
  assert.equal(run.counts.perfect, 1);
});

test('grades and bests', () => {
  const r = (p, g, o, m) => ({ counts: { perfect: p, great: g, good: o, miss: m } });
  assert.equal(gradeOf(r(100, 0, 0, 0)), 'S'); assert.equal(gradeOf(r(80, 20, 0, 0)), 'A');
  assert.equal(gradeOf(r(50, 20, 10, 20)), 'C'); assert.equal(gradeOf(r(0, 0, 0, 10)), 'D');
  const s = mem();
  assert.equal(loadCadenceBest('wet-ink', s), null);
  assert.equal(saveCadenceBest('wet-ink', { score: 5000, acc: 0.9, grade: 'A' }, s), true);
  assert.equal(saveCadenceBest('wet-ink', { score: 4000, acc: 0.95, grade: 'S' }, s), false);
  assert.equal(loadCadenceBest('wet-ink', s).score, 5000);
});
