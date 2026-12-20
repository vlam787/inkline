import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_CAP, earnRun, earnCadence, earnSurvive, wellLeft } from '../src/earn.js';

const w0 = () => ({ coins: 0, stars: 0, boxes: [] });
const d = s => new Date(`${s}T12:00:00`);
const D1 = d('2026-12-21'), D2 = d('2026-12-22');

test('the daily cap is 250 coins from play', () => { assert.equal(DAY_CAP, 250); assert.equal(wellLeft(w0(), D1), 250); });

test('a run pays half its gold time, and each replay of that course the same day pays 80% of the one before', () => {
  const w = w0(), pays = [];
  for (let i = 0; i < 8; i++) pays.push(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins);
  assert.deepEqual(pays, [20, 16, 12, 10, 8, 6, 5, 4]);
  assert.equal(earnRun(w, { course: 'folio', gold: 9, time: 12, prev: 10 }, D1).coins, 4, 'another course pays in full (9 / 2, rounded down)');
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins, 3, 'playing another course in between does not reset it');
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D2).coins, 20, 'a new day starts again');
});

test('a course runs dry for the day after about 5 times its first run', () => {
  const w = w0(); let total = 0, last = -1;
  for (let i = 0; i < 40; i++) { last = earnRun(w, { course: 'kerning', gold: 40, time: 50, prev: 45 }, D1).coins; total += last; }
  assert.equal(total, 91); assert.equal(last, 0);
});

test('a personal best at least 0.1 s faster adds 15, at most 3 times a course a day', () => {
  const w = w0();
  const r = earnRun(w, { course: 'kerning', gold: 40, time: 44.85, prev: 45 }, D1);
  assert.equal(r.coins, 35); assert.deepEqual(r.parts.map(p => p.what), ['run', 'best']);
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 44.8, prev: 44.85 }, D1).coins, 16, 'only 0.05 s faster (the second run pays 80%)');
  earnRun(w, { course: 'kerning', gold: 40, time: 44, prev: 44.8 }, D1); earnRun(w, { course: 'kerning', gold: 40, time: 43, prev: 44 }, D1);
  assert.equal(earnRun(w, { course: 'kerning', gold: 40, time: 42, prev: 43 }, D1).parts.some(p => p.what === 'best'), false, 'a 4th best that day pays no bonus');
  assert.equal(earnRun(w0(), { course: 'kerning', gold: 40, time: 50, prev: null }, D1).parts.some(p => p.what === 'best'), false, 'a first clear is paid as a one-time reward instead');
});

test('everything from play stops at 250 a day, and says so', () => {
  const w = w0(); let last;
  for (let i = 0; i < 30; i++) last = earnRun(w, { course: `c${i}`, gold: 60, time: 70, prev: 65 }, D1);
  assert.equal(w.coins, 250); assert.equal(last.coins, 0); assert.equal(last.capped, true);
  assert.equal(wellLeft(w, D1), 0); assert.equal(wellLeft(w, D2), 250);
});

test('a run that crosses the cap pays only up to it', () => {
  const w = w0(); for (let i = 0; i < 8; i++) earnRun(w, { course: `c${i}`, gold: 60, time: 70, prev: 65 }, D1);   // 240
  const r = earnRun(w, { course: 'x', gold: 60, time: 70, prev: 65 }, D1);
  assert.equal(r.coins, 10); assert.equal(r.capped, true); assert.equal(w.coins, 250);
});

test('Cadence: D10 C20 B30 A45 S60; full the first play of a song a day, half the second, then 0; fail pays 0; assist halves', () => {
  assert.deepEqual(['D', 'C', 'B', 'A', 'S'].map(g => earnCadence(w0(), { song: 's', grade: g }, D1).coins), [10, 20, 30, 45, 60]);
  const w = w0();
  assert.deepEqual([1, 2, 3].map(() => earnCadence(w, { song: 'wet-ink', grade: 'S' }, D1).coins), [60, 30, 0]);
  assert.equal(earnCadence(w0(), { song: 's', grade: 'F', failed: true }, D1).coins, 0);
  assert.equal(earnCadence(w0(), { song: 's', grade: 'A', assist: true }, D1).coins, 22);
  const v = w0(); earnCadence(v, { song: 's', grade: 'F', failed: true }, D1);
  assert.equal(earnCadence(v, { song: 's', grade: 'S' }, D1).coins, 60, 'a failed play does not use up the full pay');
});

test('Survival and Inkstorm: 1 coin per 5 s after the first 30 s; only the day\'s best run in each mode pays (the difference)', () => {
  const w = w0();
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 25 }, D1).coins, 0);
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 80 }, D1).coins, 10);
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 60 }, D1).coins, 0, 'not the best today');
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 105 }, D1).coins, 5, 'beats it: pays the extra 25 s');
  assert.equal(earnSurvive(w, { mode: 'inkstorm', secs: 80 }, D1).coins, 10, 'each mode on its own');
  assert.equal(earnSurvive(w, { mode: 'survival', secs: 80 }, D2).coins, 10, 'a new day');
});
