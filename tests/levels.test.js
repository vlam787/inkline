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

test('no enemy is buried inside a block, and every level has some bonus targets', () => {
  for (const l of LEVELS) {
    for (const e of l.enemies) {
      const [x, y, z] = e.pos;
      const inside = l.blocks.find(b => b.kind !== 'kill' && x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2]);
      assert.equal(inside, undefined, `${l.id}: enemy at ${e.pos} inside ${inside && inside.id}`);
    }
    assert.ok(l.enemies.filter(e => e.bonus).length >= 3, `${l.id} bonus count`);
  }
});
