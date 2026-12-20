import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, SPEC, loadSettings, saveSettings, aimFor } from '../src/settings.js';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('defaults when nothing is saved or storage is missing', () => {
  assert.deepEqual(loadSettings(mem()), DEFAULTS);
  assert.deepEqual(loadSettings(null), DEFAULTS);
});

test('saved settings round-trip', () => {
  const s = mem();
  saveSettings({ ...DEFAULTS, sensitivity: 2.5, invertY: true, aimAssist: 'high' }, s);
  const got = loadSettings(s);
  assert.equal(got.sensitivity, 2.5); assert.equal(got.invertY, true); assert.equal(got.aimAssist, 'high');
});

test('bad saved values are clamped or replaced by defaults', () => {
  const s = mem();
  s.setItem('inkline.settings', JSON.stringify({ sensitivity: 99, fov: 'wide', aimAssist: 'mega', musicVolume: -3, unknown: 1 }));
  const got = loadSettings(s);
  assert.equal(got.sensitivity, SPEC.sensitivity.max);
  assert.equal(got.fov, DEFAULTS.fov);
  assert.equal(got.aimAssist, DEFAULTS.aimAssist);
  assert.equal(got.musicVolume, 0);
  assert.ok(!('unknown' in got));
  s.setItem('inkline.settings', '{not json');
  assert.deepEqual(loadSettings(s), DEFAULTS);
});

test('aim assist levels widen the strike cone', () => {
  const cones = ['off', 'low', 'normal', 'high'].map(a => aimFor(a).coneDeg);
  for (let i = 1; i < cones.length; i++) assert.ok(cones[i] > cones[i - 1]);
});

import { mutedWhenAway } from '../src/settings.js';
test('sound mutes when the game is hidden or loses focus, unless that setting is off', () => {
  assert.equal(DEFAULTS.muteUnfocused, true);
  assert.equal(mutedWhenAway({ muteUnfocused: true }, { hidden: false, focused: true }), false);
  assert.equal(mutedWhenAway({ muteUnfocused: true }, { hidden: false, focused: false }), true);
  assert.equal(mutedWhenAway({ muteUnfocused: true }, { hidden: true, focused: true }), true);
  assert.equal(mutedWhenAway({ muteUnfocused: false }, { hidden: true, focused: false }), false);
});

test('finishers (a Mythic finish, the ribbon and the stamp) can be turned off; they are on by default', () => {
  assert.equal(SPEC.finishers.type, 'bool'); assert.equal(DEFAULTS.finishers, true);
});
