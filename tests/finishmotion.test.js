import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISH_MOTION, FINISH_ANIM } from '../src/finishmotion.js';
import { itemById, itemsIn } from '../src/cosmetics.js';

test('Newsprint is an Epic now, under the same id', () => {
  assert.equal(itemById('newsprint').tier, 'epic');
});

test('every Epic and Legendary weapon finish moves on its own', () => {
  for (const it of itemsIn('finish').filter(i => i.tier === 'epic' || i.tier === 'legendary')) assert.ok(FINISH_MOTION[it.id], `${it.id} has motion`);
  assert.deepEqual(Object.values(FINISH_ANIM).sort(), [...new Set(Object.values(FINISH_ANIM))].sort(), 'each animation is its own');
  for (const id of Object.keys(FINISH_ANIM)) assert.ok(FINISH_MOTION[id], id);
});
