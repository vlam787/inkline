import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, validateLevel } from '../src/sim/levels.js';

test('all levels validate', () => {
  assert.equal(LEVELS.length, 3);
  assert.deepEqual(LEVELS.map(l => l.id), ['first-line', 'ink-well', 'full-page']);
  for (const l of LEVELS) assert.deepEqual(validateLevel(l), [], l.id);
});
test('validateLevel catches problems', () => {
  const bad = { ...LEVELS[0], enemies: [], medals: { bronze: 10, silver: 20, gold: 5, ace: 1 } };
  const probs = validateLevel(bad);
  assert.ok(probs.length >= 2, JSON.stringify(probs));
});
