import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_CAP, earnRun, earnCadence, earnSurvive, wellLeft } from '../src/earn.js';

const w0 = () => ({ coins: 0, stars: 0, boxes: [] });
const d = s => new Date(`${s}T12:00:00`);
const D1 = d('2026-12-21'), D2 = d('2026-12-22');

test('the daily cap is 600 coins from play', () => { assert.equal(DAY_CAP, 600); assert.equal(wellLeft(w0(), D1), 600); });

test('a run pays its gold time in coins, and each replay of that course the same day pays 85% of the one before', () => {
  const w = w0(), pays = [];
  for (let i = 0; i < 8; i++) pays.push(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins);
  assert.deepEqual(pays, [40, 34, 28, 24, 20, 17, 15, 12]);
  assert.equal(earnRun(w, { course: 'folio', gold: 9, time: 12, prev: 10 }, D1).coins, 9, 'another course pays in full');
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins, 10, 'playing another course in between does not reset it');
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D2).coins, 40, 'a new day starts again');
});

test('a course runs dry for the day after about 6 times its first run', () => {
  const w = w0(); let total = 0, last = -1;
  for (let i = 0; i < 40; i++) { last = earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins; total += last; }
  assert.equal(total, 248); assert.equal(last, 0);
});

test('a personal best at least 0.1 s faster adds 25, at most 3 times a course a day', () => {
  const w = w0();
  const r = earnRun(w, { course: 'kerning', gold: 40, time: 44.85, prev: 45 }, D1);
  assert.equal(r.coins, 65); assert.deepEqual(r.parts.map(p => p.what), ['run', 'best']);
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 44.8, prev: 44.85 }, D1).coins, 34, 'only 0.05 s faster (the second run pays 85%)');
  earnRun(w, { course: 'kerning', gold: 40, time: 44, prev: 44.8 }, D1); earnRun(w, { course: 'kerning', gold: 40, time: 43, prev: 44 }, D1);
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 42, prev: 43 }, D1).parts.some(p => p.what === 'best'), false, 'a 4th best that day pays no bonus');
  assert.equal(earnRun(w0(), { course: 'kerning', gold: 40, time: 50, prev: null }, D1).parts.some(p => p.what === 'best'), false, 'a first clear is paid as a one-time reward instead');
});

test('everything from play stops at 600 a day, and says so', () => {
  const w = w0(); let last;
  for (let i = 0; i < 30; i++) last = earnRun(w, { course: `c${i}`, gold: 60, time: 70, prev: 65 }, D1);
  assert.equal(w.coins, 600); assert.equal(last.coins, 0); assert.equal(last.capped, true);
  assert.equal(wellLeft(w, D1), 0); assert.equal(wellLeft(w, D2), 600);
});

test('a run that crosses the cap pays only up to it', () => {
  const w = w0(); for (let i = 0; i < 9; i++) earnRun(w, { course: `c${i}`, gold: 60, time: 70, prev: 65 }, D1);   // 540
  const r = earnRun(w, { course: 'x', gold: 80, time: 90, prev: 85 }, D1);
  assert.equal(r.coins, 60); assert.equal(r.capped, true); assert.equal(w.coins, 600);
});

test('Cadence: D20 C35 B50 A75 S100; each replay of a song the same day pays 85% of the one before; fail pays 0; assist halves', () => {
  assert.deepEqual(['D', 'C', 'B', 'A', 'S'].map(g => earnCadence(w0(), { song: 's', grade: g }, D1).coins), [20, 35, 50, 75, 100]);
  const w = w0();
  assert.deepEqual([1, 2, 3].map(() => earnCadence(w, { song: 'wet-ink', grade: 'S' }, D1).coins), [100, 85, 72]);
  assert.equal(earnCadence(w0(), { song: 's', grade: 'F', failed: true }, D1).coins, 0);
  assert.equal(earnCadence(w0(), { song: 's', grade: 'A', assist: true }, D1).coins, 37);
  const v = w0(); earnCadence(v, { song: 's', grade: 'F', failed: true }, D1);
  assert.equal(earnCadence(v, { song: 's', grade: 'S' }, D1).coins, 100, 'a failed play does not use up the full pay');
});

test('Survival and Inkstorm: 1 coin per 2 s after the first 20 s; only the day\'s best run in each mode pays (the difference)', () => {
  const w = w0();
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 19 }, D1).coins, 0);
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 80 }, D1).coins, 30);
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 60 }, D1).coins, 0, 'not the best today');
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 105 }, D1).coins, 12, 'beats it: pays the extra 25 s');
  assert.equal(earnSurvive(w, { mode: 'inkstorm', secs: 80 }, D1).coins, 30, 'each mode on its own');
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 80 }, D2).coins, 30, 'a new day');
});
