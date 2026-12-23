import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageMap, stageFacts } from '../src/stagemap.js';
import { LEVELS } from '../src/sim/levels.js';
import { PUZZLES } from '../src/sim/puzzles.js';

const W = 300, H = 150, PAD = 12;
const inside = q => q[0] >= PAD - 1e-6 && q[0] <= W - PAD + 1e-6 && q[1] >= PAD - 1e-6 && q[1] <= H - PAD + 1e-6;

test('every stage and puzzle maps inside the preview box, one shape per block and ramp', () => {
  for (const l of [...LEVELS, ...PUZZLES]) {
    const m = stageMap(l, W, H, PAD);
    assert.equal(m.shapes.length, l.blocks.length + (l.ramps || []).length, l.id);
    assert.equal(m.enemies.length, l.enemies.length, l.id);
    for (const s of m.shapes) for (const q of [...s.body, ...s.top]) assert.ok(inside(q) && Number.isFinite(q[0] + q[1]), `${l.id} ${q}`);
    for (const q of [m.spawn, ...m.gate, ...m.anchors, ...m.enemies.map(e => e.at)]) assert.ok(inside(q), `${l.id} point ${q}`);
  }
});

test('the course reads left to right: the gate is never left of the spawn', () => {
  for (const l of LEVELS) {
    const m = stageMap(l, W, H, PAD);
    assert.ok(m.spawn[0] <= m.gate[0][0] + 1e-6, l.id);
  }
});

test('stageMap does not change the level', () => {
  const l = LEVELS[8], before = JSON.stringify(l);
  stageMap(l, W, H);
  assert.equal(JSON.stringify(l), before);
});

test('stage facts count enemies, bonus ones apart', () => {
  const l = { enemies: [{}, {}, { bonus: true }], anchors: [{}], startInk: 2 };
  assert.equal(stageFacts(l), '2 enemies · 1 bonus · 1 hook point · 2 Ink');
});
