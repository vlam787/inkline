import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, DEFAULT_BINDS, loadBinds, saveBinds, rebind, keyLabel, actionFor, canBind } from '../src/keybinds.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('defaults cover every action and match the old controls', () => {
  for (const a of ACTIONS) assert.ok(DEFAULT_BINDS[a.id]?.length, a.id);
  assert.deepEqual(DEFAULT_BINDS.jump, ['Space']);
  assert.deepEqual(DEFAULT_BINDS.grapple, ['KeyE']);
  assert.deepEqual(DEFAULT_BINDS.strike, ['Mouse0']);
  assert.deepEqual(DEFAULT_BINDS.deflect, ['Mouse2']);
  assert.deepEqual(DEFAULT_BINDS.dash, ['ShiftLeft', 'ShiftRight']);
});

test('rebinding takes the key from whatever had it and hands that action your old key (a swap)', () => {
  const b = rebind(DEFAULT_BINDS, 'grapple', 'KeyC');      // C was Slam
  assert.deepEqual(b.grapple, ['KeyC']);
  assert.deepEqual(b.slam, ['KeyE']);
  assert.deepEqual(DEFAULT_BINDS.grapple, ['KeyE'], 'defaults untouched');
});

test('a mouse button can be bound, and actionFor finds the action for a code', () => {
  const b = rebind(DEFAULT_BINDS, 'dash', 'Mouse4');
  assert.equal(actionFor(b, 'Mouse4'), 'dash');
  assert.equal(actionFor(b, 'ShiftLeft'), null);
  assert.equal(actionFor(DEFAULT_BINDS, 'KeyW'), 'forward');
});

test('Escape is kept for pause and cannot be bound', () => {
  assert.equal(canBind('Escape'), false);
  assert.equal(canBind('KeyQ'), true);
  assert.deepEqual(rebind(DEFAULT_BINDS, 'jump', 'Escape'), DEFAULT_BINDS);
});

test('saved binds load back; junk or unknown entries fall back to the defaults', () => {
  const s = mem();
  saveBinds(rebind(DEFAULT_BINDS, 'jump', 'KeyF'), s);
  assert.deepEqual(loadBinds(s).jump, ['KeyF']);
  assert.deepEqual(loadBinds(s).dash, DEFAULT_BINDS.dash);
  s.setItem('inkline.keys', '{"jump":[42],"bogus":["KeyQ"],"slam":["Escape"]}');
  const l = loadBinds(s);
  assert.deepEqual(l.jump, DEFAULT_BINDS.jump); assert.deepEqual(l.slam, DEFAULT_BINDS.slam); assert.equal(l.bogus, undefined);
  s.setItem('inkline.keys', 'not json');
  assert.deepEqual(loadBinds(s), DEFAULT_BINDS);
});

test('labels read like the keys on the keyboard', () => {
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('Digit3'), '3');
  assert.equal(keyLabel('Space'), 'Space');
  assert.equal(keyLabel('ShiftLeft'), 'Shift');
  assert.equal(keyLabel('Mouse0'), 'Click');
  assert.equal(keyLabel('Mouse2'), 'Right-click');
  assert.equal(keyLabel('Mouse4'), 'Mouse 5');
  assert.equal(keyLabel('ArrowUp'), '↑');
});
