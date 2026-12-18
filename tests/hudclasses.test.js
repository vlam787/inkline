import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Browser extensions inject styles for generic class names: one in the wild pins anything with class "pop"
// to the middle of the screen (position:fixed; z-index:9999999). The HUD's animation classes must be unique.
test('the HUD never uses the generic "pop" class that extensions restyle', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('../src/view/hud.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /\.pop\b/, 'index.html styles a .pop class');
  assert.doesNotMatch(hud, /['"]pop['"]/, 'hud.js adds a "pop" class');
});
