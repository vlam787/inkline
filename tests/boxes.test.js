import test from 'node:test';
import assert from 'node:assert/strict';
import { BOX_ODDS, PITY, DUPE_COINS, rollTier, openBox, openAll, batchTier, revealOrder } from '../src/boxes.js';
import { ITEMS, MYTHIC, itemById } from '../src/cosmetics.js';

// a fixed sequence of "random" numbers, repeated
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const wallet = (n = 1, kind = 'ink') => ({ coins: 0, stars: 0, streak: 0, lastClaim: null, boxes: Array.from({ length: n }, (_, i) => ({ id: `b${i}`, kind, got: '2026-12-20', opened: false })) });

test('the agreed odds: Ink C72 R21.5 E5.5 L1, Gilded R70 E25 L5, each adding to 100', () => {
  assert.deepEqual(BOX_ODDS.ink, { common: 72, rare: 21.5, epic: 5.5, legendary: 1 });
  assert.deepEqual(BOX_ODDS.gilded, { rare: 70, epic: 25, legendary: 5 });
  for (const o of Object.values(BOX_ODDS)) assert.equal(Object.values(o).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(PITY, { epic: 15, legendary: 60 });
  assert.deepEqual(DUPE_COINS, { common: 25, rare: 75, epic: 250, legendary: 750 });
});

test('rollTier follows the odds by where the roll lands', () => {
  assert.equal(rollTier('ink', 0), 'common');
  assert.equal(rollTier('ink', 0.719), 'common');
  assert.equal(rollTier('ink', 0.72), 'rare');
  assert.equal(rollTier('ink', 0.94), 'epic');
  assert.equal(rollTier('ink', 0.995), 'legendary');
  assert.equal(rollTier('gilded', 0), 'rare');
  assert.equal(rollTier('gilded', 0.99), 'legendary');
});

test('a share of 100,000 Ink rolls lands near each tier\'s odds', () => {
  let s = 12345; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = {}; for (let i = 0; i < 100000; i++) { const t = rollTier('ink', rng()); n[t] = (n[t] || 0) + 1; }
  assert.ok(Math.abs(n.common / 1000 - 72) < 1); assert.ok(Math.abs(n.legendary / 1000 - 1) < 0.3);
});

test('opening takes the box out, gives an item of the rolled tier, and the player owns it', () => {
  const w = wallet(2), owned = new Set();
  const r = openBox(w, owned, 'b0', seq(0.5, 0.0, 0.9));   // tier roll 0.5 = common, item pick 0, no Mythic (0.9)
  assert.equal(r.tier, 'common'); assert.equal(itemById(r.item).tier, 'common');
  assert.ok(owned.has(r.item)); assert.equal(r.dupe, false); assert.equal(r.coins, 0);
  assert.deepEqual(w.boxes.map(b => b.id), ['b1']);
});

test('a box that is not in the wallet opens nothing', () => {
  const w = wallet(1); assert.equal(openBox(w, new Set(), 'nope', Math.random), null); assert.equal(w.boxes.length, 1);
});

test('a duplicate turns into coins for its tier', () => {
  const w = wallet(1), first = ITEMS.find(i => i.tier === 'rare'), owned = new Set([first.id]);
  const r = openBox(w, owned, 'b0', seq(0.8, 0.0, 0.9));   // rare, first rare item
  assert.equal(r.item, first.id); assert.equal(r.dupe, true); assert.equal(r.coins, 75); assert.equal(w.coins, 75);
});

test('pity: the 15th box without an Epic is at least Epic; the 60th without a Legendary is Legendary', () => {
  const w = wallet(80), owned = new Set(), commons = seq(0.1, 0.0, 0.9);
  for (let i = 0; i < 14; i++) assert.equal(openBox(w, owned, w.boxes[0].id, commons).tier, 'common');
  assert.equal(openBox(w, owned, w.boxes[0].id, commons).tier, 'epic', '15th');
  for (let i = 0; i < 14; i++) openBox(w, owned, w.boxes[0].id, commons);
  assert.equal(openBox(w, owned, w.boxes[0].id, commons).tier, 'epic', 'epic pity counts again from the last Epic');
  let tiers = []; for (let i = 0; i < 30; i++) tiers.push(openBox(w, owned, w.boxes[0].id, commons).tier);
  assert.equal(tiers.indexOf('legendary'), 29, 'the 60th box overall is Legendary');
  assert.deepEqual(w.pity, { epic: 0, legendary: 0 });
});

test('a natural Legendary resets both pity counters', () => {
  const w = wallet(3), owned = new Set();
  openBox(w, owned, 'b0', seq(0.1, 0, 0.9)); openBox(w, owned, 'b1', seq(0.999, 0, 0.9));
  assert.deepEqual(w.pity, { epic: 0, legendary: 0 });
});

test('the hidden Mythic extra comes on top of the normal item, and only one the player lacks', () => {
  const w = wallet(1), owned = new Set(MYTHIC.slice(0, 4).map(m => m.id));
  const r = openBox(w, owned, 'b0', seq(0.1, 0.0, 0.00001, 0.0));
  assert.ok(r.item && itemById(r.item).tier === 'common');
  assert.equal(r.mythic, MYTHIC[4].id); assert.ok(owned.has(MYTHIC[4].id));
  const v = wallet(1); assert.equal(openBox(v, new Set(), 'b0', seq(0.1, 0.0, 0.5)).mythic, null);
});

test('crates never drop items from a hidden slot (the Cadence hit sounds)', async () => {
  const { HIDDEN_SLOTS } = await import('../src/cosmetics.js');
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const w = wallet(400);
  for (let i = 0; i < 400; i++) {
    const r = openBox(w, new Set(), w.boxes[0].id, rng);
    assert.ok(!HIDDEN_SLOTS.includes(itemById(r.item).slot), r.item);
  }
});

test('openAll opens every box at once, in order, and keeps each one\'s own result', () => {
  const w = wallet(3); w.boxes[2].kind = 'gilded';
  const owned = new Set(), rs = openAll(w, owned, seq(0.1, 0.5, 0.5));
  assert.equal(rs.length, 3); assert.equal(w.boxes.length, 0);
  assert.deepEqual(rs.map(r => r.kind), ['ink', 'ink', 'gilded']);
  for (const r of rs) assert.ok(owned.has(r.item));
  assert.deepEqual(openAll(wallet(0), new Set()), []);
});

test('a batch glows in its best tier, and a Mythic hiding in it does not give itself away', () => {
  const r = tier => ({ tier, mythic: null });
  assert.equal(batchTier([r('common'), r('epic'), r('rare')]), 'epic');
  assert.equal(batchTier([r('common'), { tier: 'rare', mythic: 'x-void' }]), 'rare');
  assert.equal(batchTier([r('legendary'), r('common')]), 'legendary');
  assert.equal(batchTier([]), null);
});

test('a batch reveals from the lowest tier up, so the best card comes last', () => {
  const rs = [{ tier: 'epic', item: 'a' }, { tier: 'common', item: 'b' }, { tier: 'legendary', item: 'c' }, { tier: 'common', item: 'd' }, { tier: 'rare', item: 'e' }];
  assert.deepEqual(revealOrder(rs).map(r => r.item), ['b', 'd', 'e', 'a', 'c']);
  assert.equal(rs[0].item, 'a', 'the results it was given are left as they were');
});

test('openAll can open just one kind, leaving the other kind shut', () => {
  const w = wallet(4); w.boxes[1].kind = 'gilded'; w.boxes[3].kind = 'gilded';
  const rs = openAll(w, new Set(), seq(0.3, 0.6), 'ink');
  assert.deepEqual(rs.map(r => r.kind), ['ink', 'ink']);
  assert.deepEqual(w.boxes.map(b => [b.id, b.kind]), [['b1', 'gilded'], ['b3', 'gilded']]);
  assert.deepEqual(openAll(w, new Set(), seq(0.3), 'gilded').map(r => r.kind), ['gilded', 'gilded']);
  assert.equal(w.boxes.length, 0);
});
