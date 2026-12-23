import test from 'node:test';
import assert from 'node:assert/strict';
import { masteryMoment, MASTERY_SHOWS, slashTilt } from '../src/masteryplan.js';
import { MASTERY } from '../src/cosmetics.js';

test('a mastery plays on every slash and harder on a kill, never on a deflect', () => {
  assert.equal(masteryMoment('strike', 'm-blade'), 'swing');
  assert.equal(masteryMoment('whiff', 'm-claws'), 'swing');
  assert.equal(masteryMoment('pierce', 'm-kunai'), 'swing');
  assert.equal(masteryMoment('kill', 'm-bat'), 'kill');
  assert.equal(masteryMoment('parry', 'm-bat'), null);
  assert.equal(masteryMoment('deflectSwing', 'm-bat'), null);
  assert.equal(masteryMoment('strike', 'goldleaf'), null, 'other finishes are not masteries');
  assert.equal(masteryMoment('strike', null), null);
  assert.equal(masteryMoment('dash', 'm-blade'), null);
});

test('every mastery has its own slash, kill and sound, and its text says so', () => {
  assert.deepEqual(Object.keys(MASTERY_SHOWS).sort(), MASTERY.map(m => m.id).sort());
  const seen = new Set();
  for (const m of MASTERY) {
    const s = MASTERY_SHOWS[m.id];
    for (const k of ['slash', 'kill', 'sound']) assert.ok(s[k] && !seen.has(s[k]), `${m.id} ${k} is its own`), seen.add(s[k]);
    assert.doesNotMatch(m.look, /deflect|parry/i, `${m.id} doesn't wait on a deflect`);
  }
});

test('slashes alternate sides, tilted across the view', () => {
  const a = slashTilt('R', 0.5), b = slashTilt('L', 0.5);
  assert.ok(a > 0.3 && a < 0.9 && b < -0.3 && b > -0.9);
  assert.equal(slashTilt('R', 0), slashTilt('R', 0));
});
