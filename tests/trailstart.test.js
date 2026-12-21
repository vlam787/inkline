import test from 'node:test';
import assert from 'node:assert/strict';
import { trailLag } from '../src/trailstart.js';

test('your own Ink Dragon trail starts well behind you, so it stays out of your first-person view', () => {
  assert.ok(trailLag('x-dragon', 'you') >= 2, 'at least 2 m back');
});

test('on a ghost (seen from outside) the trail still starts at the runner', () => {
  assert.equal(trailLag('x-dragon', 'ghost'), 0);
});

test('narrow trails are left where they were', () => {
  for (const id of ['comet', 'ribbon', 'wake', 'hatching']) assert.equal(trailLag(id, 'you'), 0, id);
});
