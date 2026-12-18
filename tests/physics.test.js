import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { createBody, stepBody, fixedSteps, resetAccumulator } from '../src/sim/physics.js';

const h = 1 / 120;
const floor = { min: [-50, -1, -5], max: [50, 0, 5], kind: 'solid', id: 'floor' };
const wall = { min: [2, 0, -5], max: [2.3, 5, 5], kind: 'solid', id: 'wall' };
const run = (body, blocks, secs, onStep) => {
  for (let i = 0; i < Math.round(secs / h); i++) { const r = stepBody(body, blocks, h); onStep && onStep(r); }
};

test('body falls and lands on floor', () => {
  const b = createBody({ x: 0, y: 3, z: 0 });
  run(b, [floor], 2);
  assert.equal(b.onGround, true);
  assert.ok(Math.abs(b.pos.y - TUNE.bodyHalf.y) < 1e-6, `y=${b.pos.y}`);
});

test('wall stops horizontal motion', () => {
  const b = createBody({ x: 0, y: TUNE.bodyHalf.y, z: 0 });
  b.vel.x = 10;
  let hit = false;
  run(b, [floor, wall], 1, r => { hit = hit || r.hitWall; b.vel.x = 10; });
  assert.ok(b.pos.x <= 2 - TUNE.bodyHalf.x + 1e-6, `x=${b.pos.x}`);
  assert.equal(hit, true);
});

test('fast body does not tunnel through thin wall', () => {
  const b = createBody({ x: 0, y: TUNE.bodyHalf.y, z: 0 });
  let max = -Infinity;
  run(b, [floor, wall], 0.5, () => { b.vel.x = 25; max = Math.max(max, b.pos.x); });
  assert.ok(max <= 2 - TUNE.bodyHalf.x + 1e-6, `max x=${max}`);
});

test('kill block is reported not solid', () => {
  const kill = { min: [-5, -10, -5], max: [5, -2, 5], kind: 'kill', id: 'k' };
  const b = createBody({ x: 0, y: 0, z: 0 });
  let touched = false;
  run(b, [kill], 1, r => { touched = touched || r.touchedKill; });
  assert.equal(touched, true);
  assert.ok(b.pos.y < -2, `y=${b.pos.y}`);
});

test('broken scribble block is ignored', () => {
  const s = { min: [-5, -1, -5], max: [5, 0, 5], kind: 'scribble', id: 's', broken: true };
  const b = createBody({ x: 0, y: 2, z: 0 });
  run(b, [s], 1);
  assert.ok(b.pos.y < -1, `y=${b.pos.y}`);
});

test('fixedSteps clamps and splits', () => {
  resetAccumulator();
  const a = fixedSteps(5);
  assert.equal(a.n, 6);
  assert.equal(a.h, 1 / 120);
  resetAccumulator();
  const n = fixedSteps(1 / 240).n + fixedSteps(1 / 240).n;
  assert.equal(n, 1);
});

test('body with gravity off stays grounded and knows its ground block', () => {
  const b = createBody({ x: 0, y: TUNE.bodyHalf.y, z: 0 });
  b.gravityScale = 0;
  stepBody(b, [floor], h);
  assert.equal(b.onGround, true);
  assert.equal(b.groundBlock, floor);
});
