import test from 'node:test';
import assert from 'node:assert/strict';
import { GHOST_HZ, createRecorder, recordGhost, finishGhost, ghostAt, ghostProgress, loadGhost, saveGhost } from '../src/sim/ghost.js';
import { LEVELS } from '../src/sim/levels.js';
import { runRoute } from './helpers/bot.js';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
/** a straight run along -z at 10 m/s for `secs`, clock == elapsed */
function straight(secs) {
  const r = createRecorder();
  for (let t = 0; t <= secs + 1e-9; t += 1 / 120) recordGhost(r, t, t, { x: 0, y: 1, z: -10 * t });
  return finishGhost(r, secs);
}

test('recorder samples at GHOST_HZ, not every sim step', () => {
  const g = straight(2);
  assert.ok(Math.abs(g.n - 2 * GHOST_HZ) <= 2, `n ${g.n}`);
  assert.equal(g.time, 2);
});

test('ghostAt interpolates between samples and holds the last one at the end', () => {
  const g = straight(2);
  const p = ghostAt(g, 1.0 + 0.5 / GHOST_HZ);
  assert.ok(Math.abs(p.z - -10 * (1 + 0.5 / GHOST_HZ)) < 0.05, `z ${p.z}`);
  assert.equal(p.done, false);
  const end = ghostAt(g, 9);
  assert.ok(Math.abs(end.z - -20) < 0.4, `end ${end.z}`);
  assert.equal(end.done, true);
});

test('progress: being further along than the ghost at a time reads as ahead (negative delta)', () => {
  const g = straight(3);
  // you reach z=-15 at clock 1.2; the ghost got there at 1.5
  const pr = ghostProgress(g, { x: 0, y: 1, z: -15 }, 1.2);
  assert.ok(Math.abs(pr.delta - -0.3) < 0.05, `delta ${pr.delta}`);
  const behind = ghostProgress(g, { x: 0, y: 1, z: -15 }, 1.9, pr.idx);
  assert.ok(Math.abs(behind.delta - 0.4) < 0.05, `delta ${behind.delta}`);
});

test('ghost saves only when it beats the stored one, and round-trips through storage', () => {
  const s = mem();
  assert.equal(loadGhost('lv', s), null);
  assert.equal(saveGhost('lv', straight(2), s), true);
  assert.equal(saveGhost('lv', straight(3), s), false, 'slower run does not overwrite');
  const g = loadGhost('lv', s);
  assert.equal(g.time, 2);
  assert.ok(Math.abs(ghostAt(g, 1).z - -10) < 0.05);
  s.setItem('inkline.ghost.lv', '{broken');
  assert.equal(loadGhost('lv', s), null);
});

test('finishing a level records a ghost that follows the run and is reloaded on restart', () => {
  const s = mem();
  const l = structuredClone(LEVELS[0]);
  const r = runRoute(l, l.route, { storage: s });
  assert.ok(r.finished);
  const g = loadGhost(l.id, s);
  assert.ok(g && g.n > 100, 'ghost saved');
  assert.ok(Math.abs(g.time - r.world.time) < 1e-6);
  assert.ok(r.world.ghost && r.world.ghost.time === g.time, 'world keeps the new ghost for the next attempt');
  // the ghost's last point is at the gate
  const end = ghostAt(g, 1e9), gate = l.gate;
  assert.ok(end.z < gate.max[2] + 2 && end.z > gate.min[2] - 2, `end z ${end.z}`);
});
