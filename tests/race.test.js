import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, validateLevel } from '../src/sim/levels.js';
import { createWorld } from '../src/sim/world.js';
import { runRoute } from './helpers/bot.js';

const race = LEVELS.find(l => l.id === 'one-line');

test('One Line: a pure race with no enemies, 3 Ink to spend and the gate open from the start', () => {
  assert.ok(race, 'exists');
  assert.equal(race.name, 'One Line');
  assert.equal(race.race, true);
  assert.equal(race.enemies.length, 0);
  assert.equal(race.startInk, 3);
  assert.deepEqual(validateLevel(race), []);
  const w = createWorld(structuredClone(race));
  assert.equal(w.gateOpen, true);
  assert.equal(w.player.ink, 3);
});

test('One Line is long: the route bot (no tricks beyond what the course asks) takes well over 10 s, and it fits the streets', () => {
  const r = runRoute(structuredClone(race), race.route, { maxTime: 60 });
  assert.ok(r.finished, 'the bot reaches the gate');
  assert.ok(r.time >= 12 && r.time <= 30, `bot time ${r.time}`);
  for (const b of race.blocks) assert.ok(Math.abs(b.min[0]) < 60 && Math.abs(b.max[0]) < 60, `block ${b.id} inside |x| < 60`);
});

test('One Line comes after every stage in the level data, so stage numbers and boards stay as they were', () => {
  assert.equal(LEVELS[LEVELS.length - 1].id, 'one-line');
  assert.equal(LEVELS.filter(l => l.race).length, 1);
});
