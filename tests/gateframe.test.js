import test from 'node:test';
import assert from 'node:assert/strict';
import { gateFrame } from '../src/view/gateframe.js';
import { LEVELS } from '../src/sim/levels.js';

test('every exit gate is drawn the same size', () => {
  const sizes = LEVELS.map(l => gateFrame(l.gate)).map(f => `${f.width.toFixed(1)}x${f.height.toFixed(1)}`);
  assert.deepEqual([...new Set(sizes)], [sizes[0]], sizes.join(' '));
  assert.ok(gateFrame(LEVELS[0].gate).width >= 9);
});

test('every exit gate faces the way you run into it', () => {
  for (const l of LEVELS) {
    const f = gateFrame(l.gate);
    // the side of the gate its EXIT sign faces is the side you come from: the gate's own heading, reversed
    const nx = Math.sin(f.angle), nz = Math.cos(f.angle);
    assert.ok(Math.abs(nx * l.gate.face[0] + nz * l.gate.face[1] + 1) < 1e-9, `${l.id}: sign faces ${nx.toFixed(2)},${nz.toFixed(2)}`);
    // and the gate stands across the way: the sign's facing lies along the gate's thin side
    const thinX = l.gate.max[0] - l.gate.min[0] < l.gate.max[2] - l.gate.min[2];
    assert.ok(thinX ? Math.abs(nx) > 0.99 : Math.abs(nz) > 0.99, l.id);
  }
});
