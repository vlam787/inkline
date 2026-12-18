import test from 'node:test';
import assert from 'node:assert/strict';

// a tiny stand-in for the browser: window, document and the game canvas are plain event targets
const win = new EventTarget();
globalThis.addEventListener = win.addEventListener.bind(win);
globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: null, hasFocus: () => true });
globalThis.HTMLElement = class {};
const { createInput } = await import('../src/input.js');
const canvas = Object.assign(new EventTarget(), { style: {} });
const input = createInput(canvas);
let paused = 0; input.onEscape(() => { paused++; });
const leave = () => { const e = new Event('mouseout'); e.relatedTarget = null; document.dispatchEvent(e); };

test('without mouse capture, the cursor leaving the window pauses the game', () => {
  input.setFree(true); paused = 0;
  leave();
  assert.equal(paused, 1);
});
test('without mouse capture, the window losing focus pauses the game', () => {
  input.setFree(true); paused = 0;
  win.dispatchEvent(new Event('blur'));
  assert.equal(paused, 1);
});
test('moving between elements inside the window does not pause', () => {
  input.setFree(true); paused = 0;
  const e = new Event('mouseout'); e.relatedTarget = {}; document.dispatchEvent(e);
  assert.equal(paused, 0);
});
test('with the mouse captured or already paused, leaving does nothing', () => {
  input.setFree(false); paused = 0;
  leave(); win.dispatchEvent(new Event('blur'));
  assert.equal(paused, 0);
});
