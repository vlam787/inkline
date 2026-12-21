import test from 'node:test';
import assert from 'node:assert/strict';
import { previewKind, loopRun, gateRun, LOOP } from '../src/previewplan.js';
import { ITEMS, MASTERY, MYTHIC, itemById } from '../src/cosmetics.js';
import { GF, ghostAt, ghostFlags, parseGhost } from '../src/sim/ghost.js';

test('every item gets the preview that shows what it does', () => {
  assert.equal(previewKind(itemById('goldleaf')), 'finish');
  assert.equal(previewKind(itemById('m-blade')), 'mastery');
  assert.equal(previewKind(itemById('x-void')), 'mythic');
  assert.equal(previewKind(itemById('cranes')), 'burst');
  assert.equal(previewKind(itemById('comet')), 'trail');
  assert.equal(previewKind(itemById('origami')), 'ghost');
  assert.equal(previewKind(itemById('g-press')), 'gate');
  assert.equal(previewKind(itemById('t-thief')), 'title');
  assert.equal(previewKind(itemById('th-night')), 'theme');
  assert.equal(previewKind(null), null);
  for (const it of [...ITEMS, ...MASTERY, ...MYTHIC]) if (it.slot !== 'sound') assert.ok(previewKind(it), it.id);
});

test('the looping run is a real ghost: fast enough for a trail, with a jump and a dash every lap', () => {
  const g = loopRun();
  assert.ok(parseGhost(JSON.parse(JSON.stringify(g))), 'parses like a posted ghost');
  assert.ok(Math.abs(g.time - LOOP.laps * LOOP.lap) < 0.05);
  let fast = 0, jumps = 0, dash = 0, prev = ghostAt(g, 0), top = 0;
  for (let t = 0.05; t < g.time; t += 0.05) {
    const p = ghostAt(g, t), hs = Math.hypot(p.x - prev.x, p.z - prev.z) / 0.05;
    if (hs > 20) fast++;
    if (Math.hypot(p.x, p.z) > LOOP.r + 0.5 || Math.hypot(p.x, p.z) < LOOP.r - 0.5) assert.fail(`off the circle at ${t}`);
    top = Math.max(top, p.y); prev = p;
  }
  for (let i = 0; i < g.n; i++) { const f = ghostFlags(g, i); if (f & GF.airJump) jumps++; if (f & GF.dash) dash++; }
  assert.ok(fast > 30, `fast for most of it (${fast})`);
  assert.equal(jumps, LOOP.laps, 'one jump a lap');
  assert.ok(dash > 4, 'a dash stretch');
  assert.ok(top > 2, 'the jump leaves the ground');
});

test('the gate run goes straight through the gate (z = 0) once, at speed', () => {
  const { ghost, crossAt } = gateRun();
  const before = ghostAt(ghost, crossAt - 0.1), after = ghostAt(ghost, crossAt + 0.1);
  assert.ok(before.z < 0 && after.z > 0);
  assert.ok(Math.abs(before.x) < 0.01 && Math.abs(after.x) < 0.01);
  assert.ok(ghost.time > crossAt + 0.8, 'keeps going a moment after crossing');
});
