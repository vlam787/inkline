import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, SHOWN_MODES, MODE_DEFAULT, modeById, loadMode, saveMode, shownBoards } from '../src/modes.js';

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the menu has a tab per game mode, Stages first', () => {
  assert.deepEqual(MODES.map(m => m.id), ['stages', 'puzzle', 'survival', 'swarm', 'cadence']);
  assert.equal(MODE_DEFAULT, 'stages');
  for (const m of MODES) assert.ok(m.name && m.blurb, m.id);
  assert.equal(modeById('swarm').dev, true, 'the survivor-style mode is marked in development');
  assert.equal(modeById('cadence').dev, true, 'Cadence, the rhythm run, is marked in development');
  assert.equal(modeById('nope'), null);
});

test('the menu opens on the tab you used last', () => {
  const s = mem();
  assert.equal(loadMode(s), 'stages');
  saveMode('puzzle', s);
  assert.equal(loadMode(s), 'puzzle');
  saveMode('survival', s);
  assert.equal(loadMode(s), 'stages', 'a hidden mode opens Stages instead');
  assert.equal(loadMode(mem({ 'inkline.menuMode': 'bogus' })), 'stages');
  const throws = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadMode(throws), 'stages');
  saveMode('puzzle', throws);
});

test('only Stages and Puzzle show for now; the other modes are hidden, not removed', () => {
  assert.deepEqual(SHOWN_MODES.map(m => m.id), ['stages', 'puzzle']);
  for (const id of ['survival', 'swarm', 'cadence']) assert.equal(modeById(id).hidden, true, id);
});

test('the Leaderboards screen leaves out the boards of hidden modes', () => {
  const groups = [{ mode: 'survival', group: 'Survival', boards: [{ id: 'sv-a' }] }, { mode: 'swarm', group: 'Inkstorm', boards: [] }, { mode: 'cadence', group: 'Cadence', boards: [] }, { mode: 'stages', group: 'X', boards: [] }];
  assert.deepEqual(shownBoards(groups).map(g => g.group), ['X']);
});
