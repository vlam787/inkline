import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, MASTERY, SLOTS, TIERS, itemById, itemsIn, loadCosmetics, saveCosmetics, equip, finishFor } from '../src/cosmetics.js';
import { WEAPONS } from '../src/weapons.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('37 items across eight slots, ids unique, every tier known', () => {
  assert.equal(ITEMS.length, 37);
  assert.deepEqual(Object.keys(SLOTS).sort(), ['burst', 'finish', 'gate', 'ghost', 'sound', 'theme', 'title', 'trail']);
  assert.equal(new Set([...ITEMS, ...MASTERY].map(i => i.id)).size, ITEMS.length + MASTERY.length);
  for (const it of ITEMS) { assert.ok(TIERS.includes(it.tier), it.id); assert.ok(SLOTS[it.slot], it.id); }
  assert.deepEqual(TIERS.map(t => ITEMS.filter(i => i.tier === t).length), [9, 11, 10, 7]);
  assert.equal(itemsIn('finish').length, 9);
});

test('one mastery finish for every weapon', () => {
  assert.deepEqual(MASTERY.map(m => m.weapon).sort(), WEAPONS.map(w => w.id).sort());
});

test('a new player has nothing equipped; the loadout keeps what was equipped', () => {
  const s = mem();
  const L0 = loadCosmetics(s);
  assert.equal(L0.finish, null); assert.equal(L0.burst, null);
  let L = equip(L0, 'cranes'); L = equip(L, 'm-mace');
  saveCosmetics(L, s);
  const back = loadCosmetics(s);
  assert.equal(back.burst, 'cranes'); assert.equal(back.mastery.mace, 'm-mace');
  assert.equal(L0.finish, null, 'equip returns a new loadout');
});

test('unknown items, or items in the wrong slot, are dropped on load', () => {
  const s = mem(); s.setItem('inkline.cosmetics', JSON.stringify({ finish: 'cranes', burst: 'nope', trail: 'comet', mastery: { mace: 'm-bat' } }));
  const L = loadCosmetics(s);
  assert.equal(L.finish, null); assert.equal(L.burst, null); assert.equal(L.trail, 'comet'); assert.equal(L.mastery.mace, undefined);
  s.setItem('inkline.cosmetics', '{broken'); assert.equal(loadCosmetics(s).trail, null);
});

test('clearing a slot, and a mastery look shows on its own weapon only', () => {
  let L = equip(loadCosmetics(mem()), 'm-bat');
  assert.equal(finishFor(L, 'bat'), 'm-bat'); assert.equal(finishFor(L, 'blade'), null);
  L = equip(L, 'bat', null);
  assert.equal(finishFor(L, 'bat'), null); assert.equal(itemById('chalk').name, 'Chalk');
});

test('a Mastery and a weapon finish take each other off', () => {
  let L = equip(loadCosmetics(mem()), 'chalk');
  L = equip(L, 'm-mace'); assert.equal(L.finish, null); assert.deepEqual(L.mastery, { mace: 'm-mace' });
  L = equip(L, 'goldleaf'); assert.equal(L.finish, 'goldleaf'); assert.deepEqual(L.mastery, {});
});

test('only one Mastery at a time, also from an older save that had several', async () => {
  const { masteryWeapon } = await import('../src/cosmetics.js');
  let L = equip(equip(loadCosmetics(mem()), 'm-mace'), 'm-bat');
  assert.deepEqual(L.mastery, { bat: 'm-bat' }); assert.equal(masteryWeapon(L), 'bat');
  const s = mem(); s.setItem('inkline.cosmetics', JSON.stringify({ mastery: { mace: 'm-mace', bat: 'm-bat' } }));
  assert.equal(Object.keys(loadCosmetics(s).mastery).length, 1);
  assert.equal(masteryWeapon(loadCosmetics(mem())), null);
});

test('changing a hand off the Mastery\'s weapon takes the Mastery off; holding it in both keeps it', async () => {
  const { fitMastery } = await import('../src/cosmetics.js');
  const L = equip(loadCosmetics(mem()), 'm-mace');
  assert.equal(fitMastery(L, { L: 'mace', R: 'mace' }), L, 'unchanged');
  assert.deepEqual(fitMastery(L, { L: 'mace', R: 'bat' }).mastery, {});
  assert.deepEqual(fitMastery(L, { L: 'blade', R: 'mace' }).mastery, {});
  const plain = equip(loadCosmetics(mem()), 'chalk');
  assert.equal(fitMastery(plain, { L: 'bat', R: 'blade' }), plain);
});

import { MYTHIC, MYTHIC_CHANCE, rollMythicBonus, collection, loadOwned, saveOwned, ALL_IDS, worn } from '../src/cosmetics.js';

test('five Mythics, with the hidden chance per crate', () => {
  assert.equal(MYTHIC.length, 5);
  assert.equal(MYTHIC_CHANCE.gilded, 0.001);
  assert.equal(MYTHIC_CHANCE.ink, 0.0001);
});

test('the Mythic roll pays only under the crate chance, and only items not owned', () => {
  const seq = (...v) => () => v.shift();
  assert.equal(rollMythicBonus('gilded', seq(0.00099, 0)), 'x-dragon');
  assert.equal(rollMythicBonus('gilded', seq(0.001, 0)), null);
  assert.equal(rollMythicBonus('ink', seq(0.000099, 0)), 'x-dragon');
  assert.equal(rollMythicBonus('ink', seq(0.0002, 0)), null);
  const owned = new Set(['x-dragon', 'x-night']);
  assert.equal(rollMythicBonus('gilded', seq(0, 0), owned), 'x-storm');
  assert.equal(rollMythicBonus('gilded', seq(0, 0), new Set(MYTHIC.map(m => m.id))), null);
  let hits = 0; const r = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 200000; i++) if (rollMythicBonus('gilded', r)) hits++;
  assert.ok(hits > 120 && hits < 290, `about 200 in 200,000 gilded crates, got ${hits}`);
});

test('the Collection hides Mythics until one is owned', () => {
  const none = collection(new Set());
  assert.equal(none.length, 46);
  assert.ok(!none.some(i => i.tier === 'mythic'));
  const one = collection(new Set(['x-void', 'goldleaf']));
  assert.equal(one.length, 47);
  assert.ok(one.find(i => i.id === 'x-void').owned);
  assert.ok(one.find(i => i.id === 'goldleaf').owned);
  assert.ok(!one.find(i => i.id === 'living').owned);
});

test('owned items save and load, unknown ids dropped; a tester owns everything', () => {
  const st = new Map(), storage = { getItem: k => st.get(k) ?? null, setItem: (k, v) => st.set(k, v) };
  saveOwned(new Set(['chalk', 'x-night']), storage);
  st.set('inkline.owned', JSON.stringify([...JSON.parse(st.get('inkline.owned')), 'bogus']));
  assert.deepEqual([...loadOwned(storage)].sort(), ['chalk', 'x-night']);
  assert.equal(ALL_IDS().size, 51);
});

test('equipping a Mythic takes off what it covers: finish, kill burst, speed trail, title and Mastery finishes', () => {
  let L = equip(equip(equip(equip(loadCosmetics(null), 'goldleaf'), 'cranes'), 'm-bat'), 't-last');
  const trail = ITEMS.find(i => i.slot === 'trail').id; L = equip(L, trail);
  L = equip(L, 'x-storm');
  assert.deepEqual([L.finish, L.burst, L.trail, L.title, L.mythic], [null, null, null, null, 'x-storm']);
  assert.deepEqual(L.mastery, {});
  assert.equal(finishFor(L, 'bat'), 'x-storm');
  assert.deepEqual(worn(L), { burst: 'x-storm', trail: 'x-storm', title: 'x-storm' });
});

test('equipping a finish, kill burst, speed trail or Mastery finish takes the Mythic off', () => {
  for (const id of ['goldleaf', 'cranes', ITEMS.find(i => i.slot === 'trail').id, 'm-bat']) {
    const L = equip(equip(loadCosmetics(null), 'x-storm'), id);
    assert.equal(L.mythic, null, id);
  }
});

test('a board title can go on over a Mythic, replacing only its title; other slots are untouched', () => {
  let L = equip(equip(loadCosmetics(null), 'x-storm'), 't-last');
  assert.equal(L.mythic, 'x-storm'); assert.equal(worn(L).title, 't-last');
  L = equip(equip(L, 'mythic', null), 'goldleaf');
  const G = ITEMS.find(i => i.slot === 'gate'), S = ITEMS.find(i => i.slot === 'sound');
  L = equip(equip(equip(L, G.id), S.id), 'x-night');
  assert.equal(L[G.slot], G.id); assert.equal(L[S.slot], S.id);
});

test('only what you may wear stays on: anything else in the loadout is taken off', async () => {
  const { onlyWearable, equip, loadCosmetics } = await import('../src/cosmetics.js');
  let L = loadCosmetics(null);
  L = { ...L, finish: 'graphite', mythic: 'x-dragon', title: 't-corner', mastery: { blade: 'm-blade' } };   // a loadout saved by an older version
  const ok = new Set(['graphite', 'm-blade']);
  const W = onlyWearable(L, id => ok.has(id));
  assert.equal(W.finish, 'graphite'); assert.equal(W.mythic, null); assert.equal(W.title, null);
  assert.deepEqual(W.mastery, { blade: 'm-blade' });
});

test('three world themes are box rewards: Night Rare, Concrete Jungle Epic, GRASSLINE Legendary', () => {
  assert.deepEqual(itemsIn('theme').map(i => [i.id, i.tier, i.theme]), [['th-night', 'rare', 'night'], ['th-concrete', 'epic', 'concrete'], ['th-grassline', 'legendary', 'grassline']]);
});

test('a replay shows its runner\'s loadout, never the watcher\'s', async () => {
  const { lookOf, lookLoadout, finishFor, worn, itemsIn } = await import('../src/cosmetics.js');
  const [fin] = itemsIn('finish'), [bur] = itemsIn('burst'), [tr] = itemsIn('trail'), [gt] = itemsIn('gate'), [sk] = itemsIn('ghost');
  const mine = { finish: fin.id, burst: bur.id, trail: tr.id, ghost: sk.id, title: null, sound: null, gate: gt.id, mythic: null, mastery: { blade: 'm-blade' } };
  const look = lookOf(mine);
  assert.deepEqual(look, { skin: sk.id, trail: tr.id, burst: bur.id, finish: fin.id, gate: gt.id, mythic: null, mastery: { blade: 'm-blade' } });
  const L = lookLoadout(look);
  assert.equal(finishFor(L, 'blade'), 'm-blade'); assert.equal(finishFor(L, 'claws'), fin.id);
  assert.deepEqual(worn(L), worn(mine)); assert.equal(L.gate, gt.id); assert.equal(L.ghost, sk.id);
  // a Mythic runner's replay wears the Mythic
  assert.equal(finishFor(lookLoadout(lookOf({ ...mine, finish: null, burst: null, trail: null, mythic: 'x-night', mastery: {} })), 'blade'), 'x-night');
  // an older replay (skin and trail only) or none at all: the usual look for the rest, not the watcher's
  const old = lookLoadout({ skin: sk.id, trail: tr.id });
  assert.equal(finishFor(old, 'blade'), null); assert.equal(old.burst, null); assert.equal(old.gate, null); assert.equal(old.trail, tr.id);
  assert.equal(finishFor(lookLoadout(null), 'blade'), null);
  // unknown or wrong-slot ids are dropped
  const bad = lookLoadout({ finish: 'nope', burst: tr.id, mastery: { blade: 'm-claws' } });
  assert.equal(bad.finish, null); assert.equal(bad.burst, null); assert.deepEqual(bad.mastery, {});
});
