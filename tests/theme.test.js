import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, loadTheme, saveTheme, themeById } from '../src/theme.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('two looks: Theme 1 is the original and the default, Theme 2 the enhanced one', () => {
  assert.deepEqual(THEMES.map(t => t.name), ['Theme 1', 'Theme 2']);
  assert.equal(THEMES[0].id, 'classic');
  assert.equal(loadTheme(mem()), 'classic');
  assert.equal(themeById('enhanced').name, 'Theme 2');
  assert.equal(themeById('nonsense'), THEMES[0]);
});

test('the choice is saved between visits; anything unknown falls back to Theme 1', () => {
  const s = mem();
  saveTheme('enhanced', s); assert.equal(loadTheme(s), 'enhanced');
  s.setItem('inkline.theme', 'gone'); assert.equal(loadTheme(s), 'classic');
  assert.equal(saveTheme('gone', s), false); assert.equal(loadTheme(s), 'classic');
  assert.equal(loadTheme({ getItem() { throw new Error('blocked'); } }), 'classic');
});
