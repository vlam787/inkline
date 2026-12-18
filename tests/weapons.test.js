import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, WEAPON_DEFAULT, weaponById, loadLoadout, saveLoadout, loadWeaponColours, saveWeaponColours, colourFor } from '../src/weapons.js';

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('nine weapons to pick from, the standard blade first', () => {
  assert.equal(WEAPONS.length, 9);
  assert.equal(WEAPONS[0].id, WEAPON_DEFAULT);
  for (const id of ['blade', 'claws', 'scythe', 'karambit', 'lightblade', 'kunai', 'fists', 'mace', 'bat']) assert.ok(weaponById(id), id);
  assert.equal(new Set(WEAPONS.map(w => w.id)).size, 9);
  for (const w of WEAPONS) assert.ok(w.name && w.name.length < 16, w.id);
  assert.equal(weaponById('nope'), null);
});

test('each hand starts with the standard blade', () => {
  assert.deepEqual(loadLoadout(mem()), { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT });
  assert.deepEqual(loadLoadout(null), { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT });
});

test('each hand keeps its own choice between visits', () => {
  const s = mem();
  saveLoadout({ L: 'claws', R: 'lightblade' }, s);
  assert.deepEqual(loadLoadout(s), { L: 'claws', R: 'lightblade' });
});

test('a broken or unknown saved choice falls back to the standard blade for that hand only', () => {
  assert.deepEqual(loadLoadout(mem({ 'inkline.weapons': '{"L":"fists","R":"bazooka"}' })), { L: 'fists', R: WEAPON_DEFAULT });
  assert.deepEqual(loadLoadout(mem({ 'inkline.weapons': 'not json' })), { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT });
  const throws = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(loadLoadout(throws), { L: WEAPON_DEFAULT, R: WEAPON_DEFAULT });
  saveLoadout({ L: 'claws', R: 'claws' }, throws);   // does not throw
});

test('each weapon follows the game accent until given its own colour; each hand on its own', () => {
  const s = mem();
  assert.deepEqual(loadWeaponColours(s), { L: null, R: null });
  assert.equal(colourFor(null, '#e0301e'), '#e0301e');
  saveWeaponColours({ L: '#1E90FF', R: null }, s);
  const c = loadWeaponColours(s);
  assert.deepEqual(c, { L: '#1e90ff', R: null });
  assert.equal(colourFor(c.L, '#e0301e'), '#1e90ff');
  assert.equal(colourFor(c.R, '#e0301e'), '#e0301e');
  assert.deepEqual(loadWeaponColours(mem({ 'inkline.weaponColours': '{"L":"purple","R":"#abc"}' })), { L: null, R: '#aabbcc' });
  assert.deepEqual(loadWeaponColours(mem({ 'inkline.weaponColours': 'nope' })), { L: null, R: null });
});
