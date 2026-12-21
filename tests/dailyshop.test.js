import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_PRICE, SHOP_SLOTS, REROLL_COST, todaysShop, buyFromShop, rerollShop, rerollPrice } from '../src/dailyshop.js';
import { itemById, HIDDEN_SLOTS, SHOWN_ITEMS } from '../src/cosmetics.js';

const D = new Date(2026, 11, 21, 15), D2 = new Date(2026, 11, 22, 9);
const wallet = (coins = 0, sid = 'player-a') => ({ coins, stars: 0, boxes: [], sid });
const tiers = s => s.items.map(id => itemById(id).tier);

test('four items a day: slot 1 is Rare or Epic, never a Legendary, never a hidden slot, no repeats', () => {
  for (let i = 0; i < 300; i++) {
    const s = todaysShop(wallet(0, 'p' + i), new Set(), D);
    assert.equal(s.items.length, SHOP_SLOTS);
    assert.ok(['rare', 'epic'].includes(tiers(s)[0]), tiers(s)[0]);
    for (const id of s.items) { const it = itemById(id); assert.notEqual(it.tier, 'legendary'); assert.ok(!HIDDEN_SLOTS.includes(it.slot)); assert.ok(it.slot !== 'mastery' && it.slot !== 'mythic'); }
    assert.equal(new Set(s.items).size, SHOP_SLOTS);
  }
});

test('the shop stays the same all day, differs between players, and changes the next day', () => {
  const a = wallet(0, 'a');
  const day1 = todaysShop(a, new Set(), D).items.join();
  assert.equal(todaysShop(a, new Set(), new Date(2026, 11, 21, 23)).items.join(), day1);
  let differs = false;
  for (let i = 0; i < 20 && !differs; i++) differs = todaysShop(wallet(0, 'x' + i), new Set(), D).items.join() !== day1;
  assert.ok(differs, 'players get their own shops');
  assert.notEqual(todaysShop(a, new Set(), D2).items.join(), day1);
});

test('buying takes the price, gives the item and marks its slot bought; not twice, not without the coins', () => {
  const w = wallet(5000), owned = new Set(), s = todaysShop(w, owned, D), id = s.items[0], price = SHOP_PRICE[itemById(id).tier];
  assert.equal(buyFromShop(w, owned, 0, D), true);
  assert.equal(w.coins, 5000 - price); assert.ok(owned.has(id)); assert.equal(w.shop.bought[0], true);
  assert.equal(buyFromShop(w, owned, 0, D), false, 'a slot sells once');
  const poor = wallet(10); assert.equal(buyFromShop(poor, new Set(), 1, D), false); assert.equal(poor.coins, 10);
});

test('prices: Common 250, Rare 700, Epic 1,800', () => {
  assert.deepEqual(SHOP_PRICE, { common: 250, rare: 700, epic: 1800 });
});

test('one free reroll, then one for coins, then none; each rerolls all four, bought or not', () => {
  const w = wallet(REROLL_COST + 2000), owned = new Set();
  const first = todaysShop(w, owned, D).items.join();
  buyFromShop(w, owned, 2, D);
  assert.equal(rerollPrice(w, D), 0);
  const c0 = w.coins;
  assert.equal(rerollShop(w, owned, D), true); assert.equal(w.coins, c0, 'the first is free');
  assert.notEqual(w.shop.items.join(), first);
  assert.deepEqual(w.shop.bought, [false, false, false, false], 'every slot is for sale again');
  assert.equal(rerollPrice(w, D), REROLL_COST);
  assert.equal(rerollShop(w, owned, D), true); assert.equal(w.coins, c0 - REROLL_COST);
  assert.equal(rerollPrice(w, D), null);
  assert.equal(rerollShop(w, owned, D), false, 'two rerolls a day');
  todaysShop(w, owned, D2); assert.equal(rerollPrice(w, D2), 0, 'rerolls come back the next day');
});

test('the paid reroll needs the coins', () => {
  const w = wallet(REROLL_COST - 1), owned = new Set();
  todaysShop(w, owned, D); rerollShop(w, owned, D);
  assert.equal(rerollShop(w, owned, D), false); assert.equal(w.coins, REROLL_COST - 1);
});

test('things you own are not offered while there are others; a slot can be empty once you own everything', () => {
  const s0 = todaysShop(wallet(0, 'q'), new Set(), D);
  const owned = new Set(s0.items), s = todaysShop(wallet(0, 'q'), owned, D);
  for (const id of s.items) assert.ok(!owned.has(id));
  const all = new Set(SHOWN_ITEMS.map(i => i.id));
  const full = todaysShop(wallet(0, 'r'), all, D);
  assert.deepEqual(full.items, [null, null, null, null]);
});

test('a player gets a lasting id the first time', () => {
  const w = { coins: 0, stars: 0, boxes: [] }; todaysShop(w, new Set(), D);
  assert.ok(typeof w.sid === 'string' && w.sid.length >= 8);
  const sid = w.sid; todaysShop(w, new Set(), D2); assert.equal(w.sid, sid);
});

test('world themes are box rewards only: the daily shop never offers one', () => {
  for (let i = 0; i < 300; i++) {
    const s = todaysShop(wallet(0, `p${i}`), new Set(), D);
    for (const id of s.items) if (id) assert.notEqual(itemById(id).slot, 'theme', id);
  }
});
