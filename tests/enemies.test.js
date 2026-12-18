import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnemy, canStrike, updateEnemies, updateProjectiles } from '../src/sim/enemies.js';

const h = 1 / 120;
// shield facing +z (facing angle 0 → looks toward +z)
const shield = () => createEnemy({ type: 'shield', pos: [0, 1, 0], facing: 0 }, 's');

test('shield blocks front strike', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 1, z: 5 }), false);
});
test('shield allows strike from behind (>90°)', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 1, z: -5 }), true);
  assert.equal(canStrike(shield(), { x: 5, y: 1, z: -0.5 }), true);
  assert.equal(canStrike(shield(), { x: 5, y: 1, z: 0.5 }), false);
});
test('shield allows strike from above (≥1 m)', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 2, z: 3 }), true);
  assert.equal(canStrike(shield(), { x: 0, y: 1.9, z: 3 }), false);
});
test('blot is always strikeable', () => {
  assert.equal(canStrike(createEnemy({ type: 'blot', pos: [0, 1, 0] }, 'b'), { x: 0, y: 1, z: 5 }), true);
});

function fireTimes(playerPos, blocks = []) {
  const e = createEnemy({ type: 'scribbler', pos: [0, 1, 0] }, 'sc');
  const times = [];
  for (let i = 1; i <= Math.round(4.5 / h); i++) {
    const shots = updateEnemies([e], playerPos, blocks, h);
    if (shots.length) times.push(+(i * h).toFixed(3));
  }
  return times;
}
test('scribbler fires every 2 s in range', () => {
  const t = fireTimes({ x: 0, y: 1, z: 20 });
  assert.equal(t.length, 2);
  assert.ok(Math.abs(t[0] - 2) < 0.02 && Math.abs(t[1] - 4) < 0.02, JSON.stringify(t));
  assert.equal(fireTimes({ x: 0, y: 1, z: 35 }).length, 0);
});
test('scribbler holds fire without line of sight', () => {
  const wall = { min: [-3, -1, 5], max: [3, 5, 6], kind: 'solid', id: 'w' };
  assert.equal(fireTimes({ x: 0, y: 1, z: 20 }, [wall]).length, 0);
});
test('projectile hits player', () => {
  const e = createEnemy({ type: 'scribbler', pos: [0, 1, 0] }, 'sc');
  e.fireT = 2 - h;
  const list = updateEnemies([e], { x: 0, y: 1, z: 5 }, [], h);
  assert.equal(list.length, 1);
  let hit = false;
  for (let i = 0; i < 120 && !hit; i++) hit = updateProjectiles(list, { x: 0, y: 1, z: 5 }, [], h).hitPlayer;
  assert.equal(hit, true);
});
test('projectile removed on wall', () => {
  const list = [{ pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 9 }, age: 0 }];
  const wall = { min: [-3, -1, 2], max: [3, 5, 3], kind: 'solid', id: 'w' };
  for (let i = 0; i < 60; i++) updateProjectiles(list, { x: 0, y: 1, z: 20 }, [wall], h);
  assert.equal(list.length, 0);
});
test('shield turns toward player slowly', () => {
  const s = shield();
  updateEnemies([s], { x: 0, y: 1, z: -5 }, [], 0.5);
  assert.ok(Math.abs(s.facing) > 0.7 && Math.abs(s.facing) < 0.8, `facing ${s.facing}`);
});
