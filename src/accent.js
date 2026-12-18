// The accent colour: the game's red (title, HUD, enemy eyes and rims, sparks, neon) can be any colour the
// player picks on the colour wheel. Everything that draws in the accent reads it from here; when it changes,
// listeners repaint (they get the old colour too, so they can find what was drawn in it). Pure apart from
// the page's CSS variables, which are only touched when there is a page.

export const ACCENT_DEFAULT = '#e0301e';
const KEY = 'inkline.accent';

/** '#rrggbb' in lower case, from '#RGB', 'rgb' or '#rrggbb'; null for anything else */
export function normHex(s) {
  if (typeof s !== 'string') return null;
  let h = s.trim().toLowerCase().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/.test(h)) h = h.split('').map(c => c + c).join('');
  return /^[0-9a-f]{6}$/.test(h) ? `#${h}` : null;
}
export const hexToNum = h => parseInt(normHex(h).slice(1), 16);
export const hexToRgb = h => { const n = hexToNum(h); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** hue in degrees, saturation and value 0..1 → '#rrggbb' */
export function hsvToHex(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}
/** '#rrggbb' → [hue in degrees, saturation, value] */
export function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return [(h + 360) % 360, mx ? d / mx : 0, mx];
}
/** a point (x right, y down, from the wheel's centre) on a wheel of this radius → [hue, saturation] */
export function wheelPick(x, y, radius) {
  const hue = ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  return [Math.hypot(x, y) < 1e-9 ? 0 : hue, Math.min(1, Math.hypot(x, y) / radius)];
}

export function loadAccent(storage) {
  let v = null;
  try { v = storage?.getItem(KEY) ?? null; } catch { v = null; }
  return normHex(v) || ACCENT_DEFAULT;
}
export function saveAccent(hex, storage) {
  const h = normHex(hex); if (!h) return;
  try { storage?.setItem(KEY, h); } catch { /* storage blocked */ }
}

/** the live accent: hex '#rrggbb', num 0xrrggbb, rgb 'r,g,b' (for rgba() strings) */
export const accent = { hex: ACCENT_DEFAULT, num: hexToNum(ACCENT_DEFAULT), rgb: hexToRgb(ACCENT_DEFAULT).join(',') };
const listeners = new Set();
/** fn(newHex, oldHex) on every change; returns a function that stops listening */
export function onAccent(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** change the accent (ignored if it isn't a colour or hasn't changed); repaints the page's CSS too */
export function setAccent(hex) {
  const h = normHex(hex); if (!h || h === accent.hex) return;
  const was = accent.hex;
  accent.hex = h; accent.num = hexToNum(h); accent.rgb = hexToRgb(h).join(',');
  applyCss();
  for (const fn of listeners) fn(h, was);
}
/** the page's own colour variables: --red (the accent), --red-rgb (for see-through glows), --red-hot (brighter) */
export function applyCss() {
  if (typeof document === 'undefined') return;
  const s = document.documentElement.style, [r, g, b] = hexToRgb(accent.hex);
  s.setProperty('--red', accent.hex); s.setProperty('--red-rgb', accent.rgb);
  s.setProperty('--red-hot', toHex(r + (255 - r) * 0.25, g + (255 - g) * 0.25, b + (255 - b) * 0.25));
}
