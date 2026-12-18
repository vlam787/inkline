import { SPEC, DEFAULTS, clean } from '../settings.js';

const fmtVal = (key, v) => {
  if (key === 'fov') return `${v}°`;
  if (key === 'sensitivity') return `${v.toFixed(2)}×`;
  if (/Volume|headBob|shake|filmEffects|smoothing/.test(key)) return `${Math.round(v * 100)}%`;
  return String(v);
};

/** Builds the settings card from SPEC. onChange(settings) fires on every edit. */
export function createSettingsUI(settings, onChange) {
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
    refresh();
  }
  function refresh() {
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
  $('setReset').addEventListener('click', () => { Object.assign(settings, DEFAULTS); refresh(); onChange(settings); });
  $('setBack').addEventListener('click', () => close());
  function close() { card.classList.remove('show'); if (back) back(); back = null; }
  build();

  return {
    /** open the card; onClose runs when it is closed */
    open(onClose) { back = onClose; refresh(); card.classList.add('show'); },
    close,
    get isOpen() { return card.classList.contains('show'); },
  };
}
