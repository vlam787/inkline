import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { course } from '../src/sim/course.js';
import { createPlayer, updatePlayer } from '../src/sim/player.js';
import { LEVELS } from '../src/sim/levels.js';
import { PUZZLES } from '../src/sim/puzzles.js';
const ALL = [...LEVELS, ...PUZZLES];

const h = 1 / 120, HY = TUNE.bodyHalf.y;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const hs = p => Math.hypot(p.body.vel.x, p.body.vel.z);

// a flat run-up, a ramp climbing 3 m over 14 m (north, -z), and a pad at the top
const L = course('r').pad(20).ramp(14, 3).pad(20).done();
const ctx = { blocks: L.blocks.map(b => ({ ...b })), enemies: [], anchors: [] };
const north = { move: { x: 0, z: -1 } };

/** run north from the start at `speed`, `secs` long; `dashAt` (z) starts a dash there */
function climb({ speed, dashAt = null, secs = 3 }) {
  const p = createPlayer([0, HY, -12], 3); p.body.vel.z = -speed;
  for (let i = 0; i < 10; i++) updatePlayer(p, inp(north), ctx, h);
  let onRamp = null, top = null, dashed = false, lands = 0;
  for (let t = 0; t < secs; t += h) {
    const dash = dashAt !== null && !dashed && p.body.pos.z < dashAt;
    if (dash) dashed = true;
    const evs = updatePlayer(p, inp({ ...north, dashPressed: dash }), ctx, h);
    lands += evs.filter(e => e.type === 'land').length;
    if (onRamp === null && p.body.groundBlock?.ramp) onRamp = hs(p);
    if (top === null && p.body.pos.z < -16 - 14 + 1) top = { speed: hs(p), y: p.body.pos.y };
  }
  return { onRamp, top, lands, p };
}

test('the builder lays a ramp, not stairs: thin slices that rise evenly, tagged with the way up', () => {
  const ramp = L.blocks.filter(b => b.ramp);
  assert.ok(ramp.length >= 25, `${ramp.length} slices`);
  const tops = ramp.map(b => b.max[1]).sort((a, z) => a - z);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] - tops[i - 1] <= 0.12 + 1e-9, 'each slice a small rise');
  assert.ok(Math.abs(tops.at(-1) - 3) < 1e-9);
  assert.deepEqual(ramp[0].rampDir, [0, -1]);
  assert.equal(L.ramps.length, 1); assert.equal(L.ramps[0].y1 - L.ramps[0].y0, 3);
});

test('running up a ramp bleeds off momentum', () => {
  const { onRamp, top } = climb({ speed: 24 });
  assert.ok(onRamp > 18, `came onto it fast (${onRamp})`);
  assert.ok(top, 'reached the top'); assert.ok(Math.abs(top.y - (3 + HY)) < 0.15);
  assert.ok(top.speed <= TUNE.groundSpeed * TUNE.rampSlow + 0.5, `slowed to ${top.speed}`);
});

test('a dash up a ramp keeps its speed', () => {
  const slow = climb({ speed: 12 }).top, fast = climb({ speed: 12, dashAt: -19 }).top;
  assert.ok(fast.speed > slow.speed + 5, `${fast.speed} vs ${slow.speed}`);
});

test('running down a ramp keeps you on it: no landing on every slice', () => {
  const p = createPlayer([0, 3 + HY, -40], 0);
  for (let i = 0; i < 10; i++) updatePlayer(p, inp(), ctx, h);
  let lands = 0, airborne = 0;
  for (let t = 0; t < 2.2; t += h) {
    const evs = updatePlayer(p, inp({ move: { x: 0, z: 1 } }), ctx, h);
    lands += evs.filter(e => e.type === 'land').length;
    if (p.body.pos.z > -34 && p.body.pos.z < -22 && !p.body.onGround) airborne++;
  }
  assert.ok(p.body.pos.z > -16, 'got down'); assert.equal(lands, 0); assert.ok(airborne <= 2, `${airborne} steps in the air`);
});

test('no stairs are left in any stage or puzzle: every climb is a ramp', () => {
  for (const f of ['stages.js', 'puzzles.js', 'course.js']) {
    const src = readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8');
    assert.ok(!/\.stairs\(|stairs\(len/.test(src), `${f} still builds stairs`);
  }
  assert.ok(ALL.filter(l => l.blocks.some(b => b.ramp)).length >= 8, 'ramps are in the stages');
});
