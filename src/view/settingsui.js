import { SPEC, DEFAULTS, clean } from '../settings.js';
import { ACTIONS, DEFAULT_BINDS, rebind, bindLabel, canBind } from '../keybinds.js';

const fmtVal = (key, v) => {
  if (key === 'fov') return `${v}°`;
  if (key === 'sensitivity') return `${v.toFixed(2)}×`;
  if (/Volume|headBob|shake|filmEffects|smoothing|motionBlur/.test(key)) return `${Math.round(v * 100)}%`;
  return String(v);
};

/** Builds the settings card from SPEC. onChange(settings) fires on every edit.
 *  keys (optional): { get(), set(binds), captureNext(fn), cancelCapture() } for the rebindable controls. */
export function createSettingsUI(settings, onChange, keys = null) {
  const $ = id => document.getElementById(id);
  const body = $('settingsBody'), card = $('settings');
  const inputs = {};
  let back = null;

  function build() {
    body.replaceChildren();
    const groups = {};
    for (const [key, s] of Object.entries(SPEC)) {
      if (!groups[s.group]) {
        const fs = document.createElement('fieldset'); const lg = document.createElement('legend');
        lg.textContent = s.group; fs.append(lg); body.append(fs); groups[s.group] = fs;
      }
      const row = document.createElement('label'); row.className = 'set';
      const name = document.createElement('span'); name.className = 'sn'; name.textContent = s.label;
      row.append(name);
      let inp;
      if (s.type === 'num') {
        inp = document.createElement('input'); inp.type = 'range'; inp.min = s.min; inp.max = s.max; inp.step = s.step;
        const out = document.createElement('output'); out.className = 'sv';
        inp.addEventListener('input', () => set(key, Number(inp.value)));
        row.append(inp, out); inp._out = out;
      } else if (s.type === 'bool') {
        inp = document.createElement('input'); inp.type = 'checkbox';
        inp.addEventListener('change', () => set(key, inp.checked));
        row.append(inp);
      } else {
        inp = document.createElement('select');
        for (const o of s.options) { const op = document.createElement('option'); op.value = o; op.textContent = o[0].toUpperCase() + o.slice(1); inp.append(op); }
        inp.addEventListener('change', () => set(key, inp.value));
        row.append(inp);
      }
      inp.id = `set-${key}`;
      inputs[key] = inp;
      groups[s.group].append(row);
    }
    if (keys) buildKeys();
    refresh();
  }
  // ---------- keys: click an action, then press the key or mouse button you want ----------
  const keyBtns = {};
  let listening = null;
  function buildKeys() {
    const fs = document.createElement('fieldset'); fs.className = 'keysSet';
    const lg = document.createElement('legend'); lg.textContent = 'Keys'; fs.append(lg);
    const tip = document.createElement('p'); tip.className = 'keyTip';
    tip.textContent = 'Click an action, then press a key or mouse button. Esc cancels. Taking a key from another action swaps them.';
    fs.append(tip);
    for (const { id, label } of ACTIONS) {
      const row = document.createElement('div'); row.className = 'set';
      const name = document.createElement('span'); name.className = 'sn'; name.textContent = label;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'bind'; b.id = `bind-${id}`;
      b.addEventListener('click', e => { e.stopPropagation(); listen(id); });
      row.append(name, document.createElement('span'), b); fs.append(row); keyBtns[id] = b;
    }
    body.append(fs);
  }
  function listen(id) {
    stopListening();
    listening = id; keyBtns[id].textContent = 'press a key…'; keyBtns[id].classList.add('wait');
    // wait for the click that opened this to finish, so it isn't taken as the new binding
    setTimeout(() => keys.captureNext(code => {
      if (listening !== id) return;
      if (code !== 'Escape' && canBind(code)) keys.set(rebind(keys.get(), id, code));
      stopListening();
    }), 0);
  }
  function stopListening() {
    if (listening && keyBtns[listening]) keyBtns[listening].classList.remove('wait');
    listening = null; if (keys) keys.cancelCapture(); refreshKeys();
  }
  function refreshKeys() {
    if (!keys) return;
    const b = keys.get();
    for (const { id } of ACTIONS) if (keyBtns[id] && listening !== id) keyBtns[id].textContent = bindLabel(b, id);
  }
  function refresh() {
    refreshKeys();
    for (const [key, inp] of Object.entries(inputs)) {
      const v = settings[key];
      if (inp.type === 'checkbox') inp.checked = v;
      else inp.value = v;
      if (inp._out) inp._out.textContent = fmtVal(key, v);
    }
  }
  function set(key, v) {
    settings[key] = clean(key, v);
    if (inputs[key]._out) inputs[key]._out.textContent = fmtVal(key, settings[key]);
    onChange(settings);
  }
  $('setReset').addEventListener('click', () => {
    Object.assign(settings, DEFAULTS);
    if (keys) keys.set(Object.fromEntries(Object.entries(DEFAULT_BINDS).map(([a, c]) => [a, [...c]])));
    refresh(); onChange(settings);
  });
  $('setBack').addEventListener('click', () => close());
  function close() { stopListening(); card.classList.remove('show'); if (back) back(); back = null; }
  build();

  return {
    /** open the card; onClose runs when it is closed */
    open(onClose) { back = onClose; refresh(); card.classList.add('show'); },
    close,
    get isOpen() { return card.classList.contains('show'); },
  };
}
