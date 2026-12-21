import test from 'node:test';
import assert from 'node:assert/strict';
import { UNLOCK_PRICE, unlockPrice, unlockWithStars } from '../src/unlock.js';
import { SHOWN_ITEMS, MASTERY, MYTHIC } from '../src/cosmetics.js';

const pick = tier => SHOWN_ITEMS.find(i => i.tier === tier && i.slot !== 'theme').id;

test('an Epic unlocks for 10 stars, a Legendary for 25; Commons, Rares, Mastery and Mythics never', () => {
  assert.deepEqual(UNLOCK_PRICE, { epic: 10, legendary: 25 });
  assert.equal(unlockPrice(pick('epic'), new Set()), 10);
  assert.equal(unlockPrice(pick('legendary'), new Set()), 25);
  assert.equal(unlockPrice(pick('rare'), new Set()), null);
  assert.equal(unlockPrice(pick('common'), new Set()), null);
  if (MASTERY.length) assert.equal(unlockPrice(MASTERY[0].id, new Set()), null);
  if (MYTHIC.length) assert.equal(unlockPrice(MYTHIC[0].id, new Set()), null);
  assert.equal(unlockPrice('no-such-item', new Set()), null);
  assert.equal(unlockPrice(pick('epic'), new Set([pick('epic')])), null);   // already yours
});

test('unlocking takes the stars and gives the item; not without the stars, not twice', () => {
  for (const [tier, cost] of [['epic', 10], ['legendary', 25]]) {
    const id = pick(tier), owned = new Set(), w = { coins: 0, stars: cost - 1, boxes: [] };
    assert.equal(unlockWithStars(w, owned, id), false);
    assert.equal(w.stars, cost - 1); assert.ok(!owned.has(id));
    w.stars = cost + 3;
    assert.equal(unlockWithStars(w, owned, id), true);
    assert.equal(w.stars, 3); assert.ok(owned.has(id));
    w.stars = 99;
    assert.equal(unlockWithStars(w, owned, id), false);
    assert.equal(w.stars, 99);
  }
  assert.equal(unlockWithStars({ stars: 99 }, new Set(), pick('rare')), false);
});

test('world themes stay box-only: stars never unlock them', () => {
  const themes = SHOWN_ITEMS.filter(i => i.slot === 'theme');
  assert.ok(themes.some(t => t.tier === 'epic' || t.tier === 'legendary'));
  for (const t of themes) assert.equal(unlockPrice(t.id, new Set()), null, t.id);
  const w = { stars: 100 }, owned = new Set();
  assert.equal(unlockWithStars(w, owned, 'th-grassline'), false);
  assert.equal(w.stars, 100); assert.equal(owned.has('th-grassline'), false);
});
