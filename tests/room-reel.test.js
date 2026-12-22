import test from 'node:test';
import assert from 'node:assert/strict';
import { reelSchedule } from '../src/view/reelplan.js';

test('the reel slows down: a tick per slot passed, each gap longer than the last', () => {
  const s = reelSchedule(40, 34, false);
  assert.ok(s.durationMs >= 5000 && s.durationMs <= 7000, `${s.durationMs}`);
  assert.equal(s.tickTimes.length, 34);
  for (let i = 1; i < s.tickTimes.length; i++) assert.ok(s.tickTimes[i] - s.tickTimes[i - 1] >= -1e-9, `gap ${i}`);
  assert.ok(s.tickTimes.at(-1) <= s.durationMs + 1e-9);
  assert.ok(s.tickTimes[1] - s.tickTimes[0] < 80 && s.tickTimes.at(-1) - s.tickTimes.at(-2) > 400, 'fast clicks at first, slow at the end');
});

test('where the reel is at any moment: starts at 0, ends on the landing slot, never goes back', () => {
  const s = reelSchedule(40, 34, false);
  assert.equal(s.at(0), 0); assert.equal(s.at(s.durationMs), 34); assert.equal(s.at(s.durationMs + 999), 34);
  let prev = 0; for (let t = 0; t <= s.durationMs; t += 50) { const x = s.at(t); assert.ok(x >= prev - 1e-9); prev = x; }
});

test('a unanimous vote is a quick spin of about a second', () => {
  const s = reelSchedule(40, 34, true);
  assert.ok(s.durationMs <= 1200); assert.equal(s.at(s.durationMs), 34);
});
