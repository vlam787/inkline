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

import { GF, ghostFlags } from '../src/sim/ghost.js';

test('ghost samples carry look direction and action flags; a kill between samples is not lost', () => {
  const r = createRecorder();
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    const flags = (t < 0.5 ? GF.ground : 0) | (i === 61 ? GF.kill | GF.bonus : 0) | (t > 0.7 ? GF.dash : 0);
    recordGhost(r, t, t, { x: 0, y: 1, z: -t }, 1.25, flags);
  }
  const g = finishGhost(r, 1);
  const a = ghostAt(g, 0.2), b = ghostAt(g, 0.9);
  assert.ok(Math.abs(a.yaw - 1.25) < 0.01, `yaw ${a.yaw}`);
  assert.ok(a.flags & GF.ground); assert.ok(!(a.flags & GF.dash));
  assert.ok(b.flags & GF.dash); assert.ok(!(b.flags & GF.ground));
  let kills = 0, bonus = 0;
  for (let i = 0; i < g.n; i++) { const f = ghostFlags(g, i); if (f & GF.kill) kills++; if (f & GF.bonus) bonus++; }
  assert.equal(kills, 1); assert.equal(bonus, 1);
});

test('yaw interpolates the short way round', () => {
  const r = createRecorder();
  recordGhost(r, 0, 0, { x: 0, y: 0, z: 0 }, 3.1);
  recordGhost(r, 1 / GHOST_HZ, 0, { x: 0, y: 0, z: 0 }, -3.1);
  const g = finishGhost(r, 0.1);
  const y = ghostAt(g, 0.5 / GHOST_HZ).yaw;
  assert.ok(Math.abs(Math.abs(y) - Math.PI) < 0.05, `yaw ${y}`);
});

test('old position-only ghosts still load and play', () => {
  const s = mem();
  const f = []; for (let i = 0; i < 30; i++) f.push(i / 30, i / 30, 0, 1, -i);
  s.setItem('inkline.ghost.old', JSON.stringify({ v: 1, time: 1, f }));
  const g = loadGhost('old', s);
  assert.ok(g);
  const p = ghostAt(g, 0.5);
  assert.ok(Math.abs(p.z - -15) < 0.5); assert.equal(p.flags, 0);
});

test('a real level run records ground, kill and action flags', () => {
  const s = mem();
  const l = structuredClone(LEVELS[1]);
  runRoute(l, l.route, { storage: s });
  const g = loadGhost(l.id, s);
  let seen = 0;
  for (let i = 0; i < g.n; i++) seen |= ghostFlags(g, i);
  for (const k of ['ground', 'kill', 'lunge', 'dash']) assert.ok(seen & GF[k], `never saw ${k}`);
});

import { parseGhost } from '../src/sim/ghost.js';
test('parseGhost accepts a stored or downloaded ghost and rejects anything malformed', () => {
  const f = []; for (let i = 0; i < 10; i++) f.push(i / 30, i / 30, 0, 1, -i, 0, 1);
  const g = parseGhost({ v: 2, time: 3, f });
  assert.equal(g.n, 10); assert.equal(g.stride, 7);
  for (const bad of [null, {}, { v: 2, time: 3, f: f.slice(0, 7) }, { v: 2, time: 'x', f }, { v: 9, time: 3, f }, { v: 2, time: 3, f: [...f.slice(0, 13), NaN] }])
    assert.equal(parseGhost(bad), null, JSON.stringify(bad)?.slice(0, 40));
});

test('a ghost carries its owner\'s look (ghost skin and speed trail), so others race and watch it as they wore it', () => {
  const rec = createRecorder();
  for (let i = 0; i < 10; i++) recordGhost(rec, i / 30, i / 30, { x: i, y: 1, z: 0 });
  const g = finishGhost(rec, 0.3, { skin: 'origami', trail: 'comet' });
  assert.deepEqual(g.look, { skin: 'origami', trail: 'comet', burst: null, finish: null, gate: null, mythic: null, mastery: {} });
  assert.deepEqual(parseGhost(JSON.parse(JSON.stringify(g))).look, { skin: 'origami', trail: 'comet', burst: null, finish: null, gate: null, mythic: null, mastery: {} });
  assert.deepEqual(finishGhost(rec, 0.3).look, { skin: null, trail: null, burst: null, finish: null, gate: null, mythic: null, mastery: {} }, 'wearing nothing');
  // older replays have no look; anything malformed is dropped, not the ghost
  assert.equal(parseGhost({ ...g, look: undefined }).look, null);
  assert.deepEqual(parseGhost({ ...g, look: { skin: '<b>x</b>', trail: 42 } }).look, { skin: null, trail: null, burst: null, finish: null, gate: null, mythic: null, mastery: {} });
});

test('a ghost keeps everything its runner wore that shows in a replay: finish, Mastery finishes, Mythic, kill burst, trail, gate, skin', () => {
  const rec = createRecorder();
  for (let i = 0; i < 10; i++) recordGhost(rec, i / 30, i / 30, { x: i, y: 0, z: 0 });
  const look = { skin: 'origami', trail: 'comet', burst: 'confetti', finish: 'graphite', gate: 'torii', mythic: null, mastery: { blade: 'm-blade', claws: 'm-claws' } };
  const g = finishGhost(rec, 0.3, look);
  assert.deepEqual(g.look, look);
  assert.deepEqual(parseGhost(JSON.parse(JSON.stringify(g))).look, look, 'survives the trip to the board and back');
  // an older replay's look (skin and trail only) still reads; what it never recorded is the usual look
  assert.deepEqual(parseGhost({ ...g, look: { skin: 'origami', trail: 'comet' } }).look, { skin: 'origami', trail: 'comet', burst: null, finish: null, gate: null, mythic: null, mastery: {} });
  // malformed Mastery entries are dropped, not the ghost
  assert.deepEqual(parseGhost({ ...g, look: { ...look, mastery: { blade: 'm-blade', 'x y': 'm-claws', claws: 7 } } }).look.mastery, { blade: 'm-blade' });
  assert.deepEqual(parseGhost({ ...g, look: { ...look, mastery: 'nope' } }).look.mastery, {});
});
