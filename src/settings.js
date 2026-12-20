// Player settings: what each one is, its range, and saving/loading. Pure: no DOM.
const KEY = 'inkline.settings';

/** Every setting. num: min/max/step; bool; choice: options. `label` is shown in the menu. */
export const SPEC = {
  sensitivity:   { group: 'Controls', label: 'Mouse sensitivity', type: 'num', min: 0.1, max: 5, step: 0.05, def: 1 },
  invertY:       { group: 'Controls', label: 'Invert mouse Y', type: 'bool', def: false },
  aimAssist:     { group: 'Controls', label: 'Aim assist', type: 'choice', options: ['off', 'low', 'normal', 'high'], def: 'normal' },
  smoothing:     { group: 'Controls', label: 'Mouse smoothing', type: 'num', min: 0, max: 0.8, step: 0.05, def: 0 },
  fov:           { group: 'Camera', label: 'Field of view', type: 'num', min: 70, max: 115, step: 1, def: 90 },
  speedFov:      { group: 'Camera', label: 'Speed FOV boost', type: 'bool', def: true },
  headBob:       { group: 'Camera', label: 'Head bob', type: 'num', min: 0, max: 1, step: 0.05, def: 0.6 },
  shake:         { group: 'Camera', label: 'Screen shake', type: 'num', min: 0, max: 1, step: 0.05, def: 0.8 },
  masterVolume:  { group: 'Audio', label: 'Master volume', type: 'num', min: 0, max: 1, step: 0.05, def: 0.8 },
  musicVolume:   { group: 'Audio', label: 'Music volume', type: 'num', min: 0, max: 1, step: 0.05, def: 0.7 },
  sfxVolume:     { group: 'Audio', label: 'Effects volume', type: 'num', min: 0, max: 1, step: 0.05, def: 0.9 },
  muteUnfocused: { group: 'Audio', label: 'Mute when the game is not focused', type: 'bool', def: true },
  filmEffects:   { group: 'Display', label: 'Film grain and vignette', type: 'num', min: 0, max: 1, step: 0.05, def: 0.6 },
  speedLines:    { group: 'Display', label: 'Speed lines', type: 'bool', def: true },
  motionBlur:    { group: 'Display', label: 'Motion blur and colour fringe', type: 'num', min: 0, max: 1, step: 0.05, def: 0.7 },
  quality:       { group: 'Display', label: 'Render quality', type: 'choice', options: ['low', 'medium', 'high'], def: 'high' },
  styleMeter:    { group: 'Display', label: 'Style, speed and combo meter', type: 'bool', def: true },
  ghost:         { group: 'Display', label: 'Ghost of your best run', type: 'bool', def: true },
  finishers:     { group: 'Display', label: 'Finishers: Mythic finish, ribbon and stamp (any key skips one)', type: 'bool', def: true },
};
/** Silence everything while the tab is hidden or the window has lost focus (if that setting is on). */
export const mutedWhenAway = (settings, { hidden, focused }) => !!settings.muteUnfocused && (hidden || !focused);

export const DEFAULTS = Object.freeze(Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, s.def])));

/** Coerce one value to what SPEC allows, or the default. */
export function clean(key, val) {
  const s = SPEC[key];
  if (s.type === 'num') return typeof val === 'number' && Number.isFinite(val) ? Math.min(s.max, Math.max(s.min, val)) : s.def;
  if (s.type === 'bool') return typeof val === 'boolean' ? val : s.def;
  return s.options.includes(val) ? val : s.def;
}

export function loadSettings(storage) {
  let raw = {};
  try { raw = JSON.parse(storage?.getItem(KEY) ?? '{}') || {}; } catch { raw = {}; }
  return Object.fromEntries(Object.keys(SPEC).map(k => [k, clean(k, raw[k])]));
}

export function saveSettings(settings, storage) {
  try { storage?.setItem(KEY, JSON.stringify(settings)); } catch { /* storage full or blocked */ }
}

/** How generous strike targeting is at each aim-assist level: only the cone widens, never the reach,
 *  so no setting lets you strike (and so Dash in) from further away than the stages were timed for. */
const REACH = 17;   // = TUNE.strikeRange
const AIM = { off: { coneDeg: 12, range: REACH }, low: { coneDeg: 22, range: REACH }, normal: { coneDeg: 32, range: REACH }, high: { coneDeg: 45, range: REACH } };
export const aimFor = level => AIM[level] || AIM.normal;
