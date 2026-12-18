import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, validateLevel } from '../src/sim/levels.js';

test('all levels validate', () => {
  assert.equal(LEVELS.length, 15);
  assert.deepEqual(LEVELS.slice(0, 3).map(l => l.id), ['first-line', 'ink-well', 'full-page']);
  assert.equal(new Set(LEVELS.map(l => l.id)).size, 15, 'ids unique');
  for (const l of LEVELS) assert.deepEqual(validateLevel(l), [], l.id);
});
test('the first three are tutorials, the other twelve are stages that get longer and harder', () => {
  assert.deepEqual(LEVELS.map(l => !!l.tutorial), [true, true, true, ...Array(12).fill(false)]);
  const stages = LEVELS.slice(3);
  for (const l of stages) assert.ok(l.medals.gold >= LEVELS[0].medals.gold * 0.9, `${l.id} gold ${l.medals.gold}`);
  // the back half is clearly longer than the front half
  const avg = a => a.reduce((s, l) => s + l.medals.gold, 0) / a.length;
  assert.ok(avg(stages.slice(6)) > avg(stages.slice(0, 6)) * 1.2);
  assert.ok(stages.at(-1).medals.gold >= 40, 'the final stage is a long one');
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

test('the stages fit between the city\'s buildings and none reuses an old stage id (old bests do not carry over)', () => {
  const OLD = ['margin', 'bleed', 'crosshatch', 'undertow', 'wet-edge', 'gutter', 'overprint', 'blackletter', 'long-stroke', 'smudge', 'deadline', 'final-draft'];
  for (const l of LEVELS.slice(3)) {
    assert.ok(!OLD.includes(l.id), l.id);
    const xs = l.blocks.flatMap(b => [b.min[0], b.max[0]]);
    assert.ok(Math.max(...xs.map(Math.abs)) <= 60, `${l.id} reaches |x| ${Math.max(...xs.map(Math.abs))}`);
    assert.ok(l.killY < Math.min(...l.blocks.map(b => b.max[1])) - 10, `${l.id} killY`);
  }
});
test('the stages turn, climb and have walls to break: none is a straight line', () => {
  for (const l of LEVELS.slice(3)) {
    const xs = l.blocks.flatMap(b => [b.min[0], b.max[0]]), tops = l.blocks.map(b => b.max[1]);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 30, `${l.id} barely leaves the centre line`);
    assert.ok(Math.max(...tops) - Math.min(...tops) >= 6, `${l.id} is flat`);
  }
  assert.ok(LEVELS.slice(3).filter(l => l.blocks.some(b => b.kind === 'crack')).length >= 8, 'most stages have cracked walls');
  assert.ok(LEVELS.slice(3).filter(l => l.shortcuts.length).length >= 10, 'most stages have a shortcut');
});

test('no enemy waits right at the start of a run, and no sentry can reach you there', () => {
  for (const l of LEVELS) {
    const s = l.spawn, d = e => Math.hypot(e.pos[0] - s[0], e.pos[1] - s[1], e.pos[2] - s[2]);
    for (const e of l.enemies) {
      assert.ok(d(e) >= 12, `${l.id}: a ${e.type} ${d(e).toFixed(1)} m from the start`);
      if (e.type === 'scribbler' || e.type === 'mirror') assert.ok(d(e) >= 20, `${l.id}: a ${e.type} ${d(e).toFixed(1)} m from the start`);
    }
  }
});
