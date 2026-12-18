import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTarget, pickAnchor, lineOfSight } from '../src/sim/targeting.js';
import { TUNE } from '../src/sim/config.js';

const O = { x: 0, y: 0, z: 0 }, F = { x: 0, y: 0, z: -1 };
const en = (x, y, z, alive = true) => ({ id: `${x},${z}`, pos: { x, y, z }, alive });

test('picks nearest enemy in cone', () => {
  const a = en(0, 0, -5), b = en(0, 0, -8);
  assert.equal(pickTarget(O, F, [b, a], []), a);
});
test('ignores enemy outside cone', () => {
  assert.equal(pickTarget(O, F, [en(5, 0, -5)], []), null);
});
test('ignores enemy beyond range', () => {
  assert.equal(pickTarget(O, F, [en(0, 0, -(TUNE.strikeRange + 0.5))], []), null);
});
test('ignores enemy behind wall', () => {
  const wall = { min: [-2, -2, -3.2], max: [2, 2, -3], kind: 'solid', id: 'w' };
  assert.equal(lineOfSight(O, { x: 0, y: 0, z: -5 }, [wall]), false);
  assert.equal(pickTarget(O, F, [en(0, 0, -5)], [wall]), null);
});
test('ignores dead enemy', () => {
  assert.equal(pickTarget(O, F, [en(0, 0, -5, false)], []), null);
});
test('picks anchor in range', () => {
  const a = { id: 'a1', pos: { x: 0, y: 5, z: -20 } };
  const fwd = { x: 0, y: 5 / Math.hypot(5, 20), z: -20 / Math.hypot(5, 20) };
  assert.equal(pickAnchor(O, fwd, [a], []), a);
  const far = { id: 'a2', pos: { x: 0, y: 0, z: -(TUNE.grappleRange + 1) } };
  assert.equal(pickAnchor(O, F, [far], []), null);
});

import { rayHit } from '../src/sim/targeting.js';
test('rayHit returns the nearest hit fraction or null', () => {
  const wall = { min: [-2, -2, 3], max: [2, 2, 4], kind: 'solid', id: 'w' };
  const near = { min: [-2, -2, 1], max: [2, 2, 1.5], kind: 'solid', id: 'n' };
  const t = rayHit({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, [wall, near]);
  assert.ok(Math.abs(t - 0.1) < 1e-9, `t ${t}`);
  assert.equal(rayHit({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, [wall]), null);
});
