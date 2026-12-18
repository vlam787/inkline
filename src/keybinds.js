// Rebindable controls. A binding is a KeyboardEvent.code ('KeyE', 'Space') or a mouse button ('Mouse0' = left,
// 'Mouse2' = right, 'Mouse3'/'Mouse4' = side buttons). Pure: no DOM.
const KEY = 'inkline.keys';

/** Every rebindable action, in the order the settings list shows them. */
export const ACTIONS = [
  { id: 'forward', label: 'Move forward' },
  { id: 'back', label: 'Move back' },
  { id: 'left', label: 'Move left' },
  { id: 'right', label: 'Move right' },
  { id: 'jump', label: 'Jump / Up Stroke' },
  { id: 'strike', label: 'Dash-strike' },
  { id: 'dash', label: 'Dash Line' },
  { id: 'deflect', label: 'Deflect' },
  { id: 'slam', label: 'Slam' },
  { id: 'grapple', label: 'Grappling hook (hold)' },
  { id: 'restart', label: 'Restart' },
  { id: 'inspect', label: 'Inspect weapons' },
];
const IDS = new Set(ACTIONS.map(a => a.id));

export const DEFAULT_BINDS = Object.freeze({
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  jump: ['Space'], strike: ['Mouse0'], dash: ['ShiftLeft', 'ShiftRight'], deflect: ['Mouse2'],
  slam: ['KeyC'], grapple: ['KeyE'], restart: ['KeyR'], inspect: ['KeyI'],
});

const RESERVED = new Set(['Escape']);   // pause / give back the mouse
/** Whether a code may be bound to an action. */
export const canBind = code => typeof code === 'string' && /^(Mouse[0-4]|[A-Z][A-Za-z0-9]+)$/.test(code) && !RESERVED.has(code);

/** The action a code is bound to, or null. */
export function actionFor(binds, code) {
  for (const [a, codes] of Object.entries(binds)) if (codes.includes(code)) return a;
  return null;
}

/** New binds with `code` on `action` alone. Whatever had `code` gets this action's old key instead (a swap). */
export function rebind(binds, action, code) {
  if (!IDS.has(action) || !canBind(code)) return binds;
  const out = Object.fromEntries(Object.entries(binds).map(([a, c]) => [a, [...c]]));
  const old = out[action] || [];
  if (old.length === 1 && old[0] === code) return out;
  for (const a of Object.keys(out)) {
    if (a === action || !out[a].includes(code)) continue;
    out[a] = out[a].filter(c => c !== code);
    if (!out[a].length) out[a] = old.filter(c => actionFor(out, c) === action).slice(0, 1);
  }
  out[action] = [code];
  return out;
}

export function loadBinds(storage) {
  let raw = {};
  try { raw = JSON.parse(storage?.getItem(KEY) ?? '{}') || {}; } catch { raw = {}; }
  const out = {};
  for (const { id } of ACTIONS) {
    const v = raw[id];
    out[id] = Array.isArray(v) && v.length && v.every(canBind) ? [...v] : [...DEFAULT_BINDS[id]];
  }
  return out;
}

export function saveBinds(binds, storage) {
  try { storage?.setItem(KEY, JSON.stringify(binds)); } catch { /* storage full or blocked */ }
}

const NAMED = {
  Mouse0: 'Click', Mouse1: 'Middle-click', Mouse2: 'Right-click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl',
  AltLeft: 'Alt', AltRight: 'R-Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Enter: 'Enter', Tab: 'Tab',
  CapsLock: 'Caps', Backspace: 'Backspace',
};
/** A short readable name for a code. */
export function keyLabel(code) {
  if (NAMED[code]) return NAMED[code];
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return `Num ${m[1]}`;
  return code;
}
/** All keys for an action as one label ('Shift' for both Shifts). */
export const bindLabel = (binds, action) => [...new Set((binds[action] || []).map(c => keyLabel(c).replace(/^R-/, '')))].join(' / ');
