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

test('a wider aim cone picks a target the default cone misses', () => {
  const e = [en(6, 0, -8)]; // ~37 degrees off the crosshair
  assert.equal(pickTarget(O, F, e, []), null);
  assert.equal(pickTarget(O, F, e, [], { coneDeg: 45, range: 14 })?.id, e[0].id);
});

test('prefers the enemy nearest the crosshair over a slightly closer one off to the side', () => {
  const side = en(3, 0, -6), centre = en(0, 0, -8);
  assert.equal(pickTarget(O, F, [side, centre], []).id, centre.id);
});

test('keeps the current target while it stays inside a wider sticky cone', () => {
  const prev = en(5.5, 0, -10); // ~29 deg: inside the cone
  const nearer = en(-1, 0, -9);
  const sticky = { coneDeg: 32, range: 14, keep: prev };
  assert.equal(pickTarget(O, F, [prev, nearer], [], sticky).id, prev.id);
  const gone = en(9, 0, -9); // 45 deg: outside even the sticky cone
  assert.equal(pickTarget(O, F, [gone, nearer], [], { ...sticky, keep: gone }).id, nearer.id);
});
