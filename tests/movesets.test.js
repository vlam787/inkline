import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/weapons.js';
import { MOVESETS, CUT_NAMES, movesetOf } from '../src/movesets.js';

test('every weapon has its own move set: cuts it swings, how fast, and its own sounds', () => {
  for (const w of WEAPONS) {
    const m = MOVESETS[w.id];
    assert.ok(m, w.id);
    assert.ok(m.cuts.length >= 3, `${w.id} has a few cuts to vary between`);
    for (const c of [...m.cuts, m.pair, m.guard]) assert.ok(CUT_NAMES.includes(c), `${w.id}: unknown cut ${c}`);
    assert.ok(m.dur >= 0.06 && m.dur <= 0.25, `${w.id} swing time ${m.dur}`);
    assert.ok(m.sound, `${w.id} sound`);
  }
});

test('no two weapons swing the same way or sound the same', () => {
  const sigs = WEAPONS.map(w => { const m = MOVESETS[w.id]; return [...m.cuts].sort().join() + '|' + m.dur; });
  assert.equal(new Set(sigs).size, WEAPONS.length, 'move sets differ');
  assert.equal(new Set(WEAPONS.map(w => MOVESETS[w.id].sound)).size, WEAPONS.length, 'sounds differ');
});

test('heavy weapons swing slower than light ones; fists are the quickest', () => {
  assert.ok(MOVESETS.scythe.dur > MOVESETS.blade.dur);
  assert.ok(MOVESETS.fists.dur <= Math.min(...WEAPONS.map(w => MOVESETS[w.id].dur)));
});

test('an unknown weapon swings like the standard blade', () => {
  assert.equal(movesetOf('bazooka'), MOVESETS.blade);
});
