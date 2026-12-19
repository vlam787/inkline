import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';
import { pickTarget, lineOfSight } from '../src/sim/targeting.js';
import { LEVELS } from '../src/sim/levels.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const idle = { move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, grappleHeld: false, deflectPressed: false, forward: { x: 0, y: 0, z: -1 } };
const level = (wallH) => ({ id: 'wl', name: 'W', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '', anchors: [],
  blocks: [{ id: 'f', kind: 'solid', min: [-20, -1, -40], max: [20, 0, 20] }, { id: 'edge', kind: 'solid', min: [-10, 0, -6.6], max: [10, wallH, -6] }],
  enemies: [{ type: 'blot', pos: [0, 6, -14] }], gate: { min: [-1, 0, -39], max: [1, 3, -38] }, medals: { bronze: 90, silver: 60, gold: 45, ace: 35 } });

/** every way up we have: jump, Up Stroke, Dash, at a few timings */
function tryOver(wallH) {
  for (const t2 of [8, 20, 35, 50]) for (const plan of ['jj', 'jjd', 'jdj', 'jdd']) for (const start of [-5.6, -4.5, -2]) {
    const w = createWorld(level(wallH)); w.state = 'running'; w.player.ink = 9;
    const P = w.player.body; P.pos.z = start; w.prevPos = { ...P.pos };
    const acts = new Map(); let t = 1; for (const c of plan) { acts.set(t, c); t += t2; }
    for (let k = 0; k < 220; k++) {
      const a = acts.get(k);
      stepWorld(w, { ...idle, move: { x: 0, z: -1 }, forward: { x: 0, y: 0.2, z: -1 }, jumpPressed: a === 'j', jumpHeld: true, dashPressed: a === 'd' }, h);
      if (P.pos.z < -6.6 - 0.3) return { plan, t2, y: P.pos.y };
    }
  }
  return null;
}

test('no mix of jump, Up Stroke and Dash carries you over a thin edge wall, however tall', () => {
  for (const H of [3, 4.5]) assert.equal(tryOver(H), null, `over a ${H} m wall`);
});

test('the barrier above an edge wall is invisible to aim: you can still target an enemy over the wall', () => {
  const w = createWorld(level(3));
  const e = w.enemies[0], from = { x: 0, y: 4.5, z: -2 };
  assert.ok(lineOfSight(from, e.pos, w.blocks), 'sight passes over the wall');
  assert.equal(w.blocks.filter(b => b.kind === 'barrier').length, 1);
});

test('every stage: thin tall walls get a barrier, and the level data itself is untouched', () => {
  for (const L of LEVELS) {
    const n = L.blocks.length, w = createWorld(structuredClone(L));
    assert.equal(L.blocks.length, n);
    const thin = L.blocks.filter(b => b.kind === 'solid' && b.max[1] - b.min[1] >= 2.5 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) < 0.9).length;
    assert.equal(w.blocks.filter(b => b.kind === 'barrier').length, thin, L.id);
  }
});
