import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, loadTheme, saveTheme, themeById, needsReload, themeUnlocked, resetThemeOnce } from '../src/theme.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('Theme 1 is the original and the default; Theme 2, Night and Concrete Jungle follow, GRASSLINE comes last', () => {
  assert.deepEqual(THEMES.map(t => t.name), ['Theme 1', 'Theme 2', 'Night', 'Concrete Jungle', 'GRASSLINE']);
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

const lum = c => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

test('every theme paints everything: the world, enemies, sky, haze and sea', () => {
  const keys = Object.keys(THEMES[0].col);
  for (const t of THEMES) {
    for (const k of keys) assert.ok(Number.isInteger(t.col[k]), `${t.id}: col.${k}`);
    assert.equal(t.sky.length, 5, `${t.id}: sky`); assert.equal(t.sea.length, 3, `${t.id}: sea`);
    assert.ok(t.enemy.tint !== undefined && t.enemy.rim !== undefined, `${t.id}: enemies`);
    // enemies and platforms must stand out from the haze around them, whatever the theme
    // in the forest they are seen against trees more than haze, so either backdrop may carry the contrast
    const behind = Math.max(Math.abs(lum(t.enemy.tint) - lum(t.col.fog)), t.world === 'forest' ? Math.abs(lum(t.enemy.tint) - lum(t.col.spire)) : 0);
    assert.ok(behind > 0.44, `${t.id}: enemies against what is behind them`);
    assert.ok(Math.abs(lum(t.enemy.tint) - lum(t.col.top)) > 0.2, `${t.id}: enemies against the platforms`);
    assert.ok(Math.abs(lum(t.col.top) - lum(t.col.fog)) > 0.08 || Math.abs(lum(t.col.side) - lum(t.col.fog)) > 0.3, `${t.id}: platforms against the haze`);
  }
});

test('no theme is in development any more; GRASSLINE renames the game and changes its sound', () => {
  assert.ok(!themeById('grassline').dev); assert.ok(!themeById('concrete').dev);
  assert.ok(!themeById('night').dev && !themeById('classic').dev);
  const g = themeById('grassline');
  assert.equal(g.title.text.join(''), 'GRASSLINE'); assert.equal(g.world, 'forest'); assert.equal(g.sfx, 'grass'); assert.equal(g.music, 'organic');
});

test('Night turns it over: a dark world with pale ink', () => {
  const n = themeById('night');
  assert.ok(lum(n.col.fog) < 0.15 && lum(n.col.ink) > 0.85);
});

test('switching between Theme 1 and 2 is live; to a theme with other colours reloads', () => {
  assert.equal(needsReload('classic', 'enhanced'), false);
  assert.equal(needsReload('classic', 'night'), true);
  assert.equal(needsReload('grassline', 'grassline'), false);
});

test('Theme 1 and 2 are free; Night, Concrete Jungle and GRASSLINE need their item from a box (a tester has them all)', () => {
  assert.deepEqual(THEMES.map(t => t.item || null), [null, null, 'th-night', 'th-concrete', 'th-grassline']);
  const owned = new Set(['th-night']);
  assert.ok(themeUnlocked('classic', owned) && themeUnlocked('enhanced', owned) && themeUnlocked('night', owned));
  assert.ok(!themeUnlocked('concrete', owned) && !themeUnlocked('grassline', owned));
  assert.ok(themeUnlocked('grassline', new Set(), true));
});

test('a saved theme you do not own opens as Theme 1', () => {
  const s = mem(); saveTheme('grassline', s);
  assert.equal(loadTheme(s, new Set()), 'classic');
  assert.equal(loadTheme(s, new Set(['th-grassline'])), 'grassline');
  assert.equal(loadTheme(s, new Set(), true), 'grassline');
});

test('everyone is moved back to Theme 1 once; a theme picked after that is kept', () => {
  const s = mem(); saveTheme('enhanced', s);
  assert.equal(resetThemeOnce(s), true); assert.equal(loadTheme(s), 'classic');
  saveTheme('enhanced', s);
  assert.equal(resetThemeOnce(s), false); assert.equal(loadTheme(s), 'enhanced');
});
