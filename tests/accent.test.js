import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENT_DEFAULT, normHex, hexToNum, hexToRgb, hsvToHex, hexToHsv, wheelPick, loadAccent, saveAccent, accent, setAccent, onAccent } from '../src/accent.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('the default accent is the original red', () => {
  assert.equal(ACCENT_DEFAULT, '#e0301e');
  assert.equal(hexToNum('#e0301e'), 0xe0301e);
  assert.deepEqual(hexToRgb('#e0301e'), [224, 48, 30]);
});

test('colours are tidied to #rrggbb, and nonsense is refused', () => {
  assert.equal(normHex('#E0301E'), '#e0301e');
  assert.equal(normHex('0af'), '#00aaff');
  assert.equal(normHex('#12345'), null);
  assert.equal(normHex('red'), null);
  assert.equal(normHex(undefined), null);
});

test('hue, saturation and brightness turn into a colour and back', () => {
  assert.equal(hsvToHex(0, 1, 1), '#ff0000');
  assert.equal(hsvToHex(120, 1, 1), '#00ff00');
  assert.equal(hsvToHex(240, 1, 0.5), '#000080');
  assert.equal(hsvToHex(0, 0, 1), '#ffffff');
  for (const h of ['#e0301e', '#1e90ff', '#7fff00', '#663399']) { const [H, S, V] = hexToHsv(h); assert.equal(hsvToHex(H, S, V), h); }
});

test('a point on the colour wheel: the angle is the hue, the distance out is the saturation', () => {
  // the wheel's centre is white, its rim the pure hues; 0° (red) is to the right, angles run clockwise on screen
  assert.deepEqual(wheelPick(0, 0, 100).map(v => +v.toFixed(3)), [0, 0]);
  assert.deepEqual(wheelPick(100, 0, 100).map(v => +v.toFixed(3)), [0, 1]);
  assert.deepEqual(wheelPick(0, 50, 100).map(v => +v.toFixed(3)), [90, 0.5]);
  assert.deepEqual(wheelPick(-300, 0, 100).map(v => +v.toFixed(3)), [180, 1], 'outside the rim clamps to it');
});

test('the chosen accent is saved between visits; a broken save falls back to red', () => {
  const s = mem();
  assert.equal(loadAccent(s), ACCENT_DEFAULT);
  saveAccent('#1E90FF', s); assert.equal(loadAccent(s), '#1e90ff');
  s.setItem('inkline.accent', 'garbage'); assert.equal(loadAccent(s), ACCENT_DEFAULT);
  assert.equal(loadAccent(null), ACCENT_DEFAULT);
});

test('setting the accent tells everyone who listens, with the old colour so they can repaint it', () => {
  const seen = [];
  const off = onAccent((now, was) => seen.push([now, was]));
  setAccent('#1e90ff'); setAccent('#1e90ff'); setAccent('nope'); setAccent(ACCENT_DEFAULT);
  off();
  assert.deepEqual(seen, [['#1e90ff', '#e0301e'], ['#e0301e', '#1e90ff']]);
  assert.equal(accent.hex, '#e0301e'); assert.equal(accent.num, 0xe0301e); assert.equal(accent.rgb, '224,48,30');
});
