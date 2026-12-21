// The look of the world, picked in Customisation. Looks only: a theme never changes the game.
// Theme 1 is the original drawing; Theme 2 inks every silhouette, lets the accent glow and grades the colour
// like a printed page. The others repaint the whole world with their own palette (platforms, enemies, sky, the
// haze, the menus), and some change more: GRASSLINE swaps the city for a forest, the ink for leaves, the font,
// the sounds and the instruments of every track; Concrete Jungle is a heavier, greyer city; Night turns it all
// over, pale ink on a dark world, so enemies and edges still stand out.
// A theme with a different palette takes effect by reloading the page (the world is built in its colours).

const INKWORLD = {
  col: { ink: 0x0d0c0b, white: 0xf3efe6, top: 0xeeece7, side: 0x9a978f, under: 0x2a2927, fog: 0xe8e6e1, wash: 0xb5b2ab,
    spire: 0x8a8781, teal: 0x5a5856, bonus: 0xf2d28a, gold: 0xc9a45c, cityInk: 0x1a1918, postInk: 0x15151c },
  sky: ['#c9c7c2', '#dedcd7', '#f0eeea', '#e8e6e1', '#cfcdc8'],
  sea: [[0.92, 0.915, 0.9], [0.68, 0.675, 0.66], [0.08, 0.075, 0.07]],
  air: [0.72, 0.77, 0.86], grade: 1,
  enemy: { tint: 0x0d0c0b, rim: 0xf3efe6 },
  splat: '21,19,15', mist: '232,230,225', bloom: '13,12,11', windows: 0.22, skyline: 'city',
  css: null, world: 'city', sfx: 'ink', music: 'synth', title: null,
};

export const THEMES = [
  { id: 'classic', name: 'Theme 1', blurb: 'The original look', palette: 'ink', post: 0, ...INKWORLD },
  { id: 'enhanced', name: 'Theme 2', blurb: 'Inked outlines, glowing accents, a printed-page colour grade and paper grain', palette: 'ink', post: 1, ...INKWORLD },
  {
    id: 'night', name: 'Night', blurb: 'The world turned over: pale ink on dark stone, lit windows, bright outlines', palette: 'night', post: 1, item: 'th-night',
    col: { ink: 0xe6eaf5, white: 0x161a24, top: 0x404a61, side: 0x262d3d, under: 0x0b0d13, fog: 0x0e1119, wash: 0x2c3446,
      spire: 0x3a445c, teal: 0x8d97b0, bonus: 0xffe08a, gold: 0xe8c46c, cityInk: 0x0a0c12, postInk: 0xdbe3ff },
    sky: ['#03050b', '#080c18', '#121a2e', '#0e1119', '#05070c'],
    sea: [[0.1, 0.12, 0.18], [0.04, 0.05, 0.08], [0.7, 0.76, 0.92]],
    air: [0.08, 0.1, 0.16], grade: 0,
    enemy: { tint: 0xf6f8ff, rim: 0x66e0ff }, hand: { tint: 0xdfe5f2, rim: 0x9fb4ff },
    splat: '214,222,240', mist: '30,36,52', bloom: '150,170,220', windows: 0.45, skyline: 'city',
    css: { '--paper': '#151923', '--paper2': '#0e1119', '--ink': '#e6eaf5', '--ink2': '#a3abbf', '--wash': '#4b5468', 'color-scheme': 'dark' },
    world: 'city', sfx: 'ink', music: 'synth', title: null,
  },
  {
    id: 'concrete', name: 'Concrete Jungle', blurb: 'A heavier city: raw grey concrete, smog, sodium lamps and hazard yellow', palette: 'concrete', post: 1, item: 'th-concrete',
    col: { ink: 0x141518, white: 0xe2e0da, top: 0xb4b1a9, side: 0x6f6c66, under: 0x262628, fog: 0xbfbcb4, wash: 0x96928a,
      spire: 0x5b5955, teal: 0x4a4946, bonus: 0xf2b632, gold: 0xe0a431, cityInk: 0x202022, postInk: 0x101113 },
    sky: ['#8f8c86', '#a8a59e', '#c6c2b9', '#bfbcb4', '#86837d'],
    sea: [[0.7, 0.69, 0.66], [0.44, 0.43, 0.41], [0.1, 0.1, 0.1]],
    air: [0.7, 0.68, 0.62], grade: 1,
    enemy: { tint: 0x0b0c0e, rim: 0x5aa0c8 }, hand: { tint: 0x141518, rim: 0xf2b632 },
    splat: '30,30,32', mist: '196,192,184', bloom: '40,40,42', windows: 0.3, skyline: 'city',
    css: { '--paper': '#e4e2dc', '--paper2': '#c9c6be', '--ink': '#141518', '--ink2': '#4a4a4c', '--wash': '#8a877f', '--gold': '#e0a431' },
    font: '"Archivo Narrow", "Segoe UI", sans-serif',
    world: 'concrete', sfx: 'concrete', music: 'synth', title: null,
  },
  {
    id: 'grassline', name: 'GRASSLINE', blurb: 'A forest: grass and soil, leaves for ink, warm wood and birdsong in the music', palette: 'grass', post: 1, item: 'th-grassline',
    col: { ink: 0x1e2b16, white: 0xf5f1de, top: 0x8cbd57, side: 0x6e5236, under: 0x2b2116, fog: 0xdce8cf, wash: 0xa7be8b,
      spire: 0x5b7843, teal: 0x4c6838, bonus: 0xf7d35e, gold: 0xd8a23e, cityInk: 0x22311a, postInk: 0x1b2913 },
    sky: ['#9fc6dc', '#c3dde5', '#e9f2df', '#dce8cf', '#b7cd9c'],
    sea: [[0.79, 0.87, 0.72], [0.44, 0.58, 0.35], [0.13, 0.2, 0.09]],
    air: [0.7, 0.82, 0.74], grade: 1,
    enemy: { tint: 0xb6f5c6, rim: 0xffffff }, hand: { tint: 0x2c4a1d, rim: 0xd6f0a4 },
    splat: '58,92,34', mist: '228,238,214', bloom: '64,100,44', windows: 0, skyline: 'trees',
    css: { '--paper': '#f6f3e2', '--paper2': '#e3ecd5', '--ink': '#1e2b16', '--ink2': '#4b5a3c', '--wash': '#8fa37a', '--gold': '#d8a23e' },
    font: '"Fredoka", "Segoe UI", sans-serif',
    world: 'forest', sfx: 'grass', music: 'organic', title: { text: ['GRASS', 'LINE'], colour: '#4f9a2c' },
  },
];
const KEY = 'inkline.theme';
export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];

/** Theme 1 and 2 are free; the others are box rewards (an item in cosmetics.js), and a tester has them all */
export function themeUnlocked(id, owned, tester = false) {
  const t = THEMES.find(x => x.id === id);
  return !!t && (!t.item || tester || !!owned?.has(t.item));
}
/** the saved theme; with owned given, one you don't own opens as Theme 1 */
export function loadTheme(storage, owned = null, tester = false) {
  try {
    const v = storage.getItem(KEY);
    if (!THEMES.some(t => t.id === v)) return THEMES[0].id;
    return !owned || themeUnlocked(v, owned, tester) ? v : THEMES[0].id;
  } catch { return THEMES[0].id; }
}
const RESET = 'inkline.themeReset1';
/** once per player: back to Theme 1 (when themes became box rewards); true the time it moves them */
export function resetThemeOnce(storage) {
  try {
    if (storage.getItem(RESET)) return false;
    storage.setItem(KEY, THEMES[0].id); storage.setItem(RESET, '1');
    return true;
  } catch { return false; }
}
export function saveTheme(id, storage) {
  if (!THEMES.some(t => t.id === id)) return false;
  try { storage.setItem(KEY, id); } catch { /* private mode: it lasts this visit */ }
  return true;
}
/** true when going from one theme to the other needs the world rebuilt in new colours (a reload) */
export const needsReload = (from, to) => themeById(from).palette !== themeById(to).palette;

// the theme the page was opened with: everything that is built once (the world, the sounds) reads it.
// ?theme=<id> in the address picks one for this visit without saving it (only a theme you could pick anyway).
// A tester's computer is the game served from localhost (as in walletui.js), and has every theme.
export const isTesterHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);
export function ownedThemes(storage) {
  try { return new Set(JSON.parse(storage.getItem('inkline.owned') || '[]')); } catch { return new Set(); }
}
function opened() {
  try {
    const s = globalThis.localStorage, owned = ownedThemes(s), tester = isTesterHost();
    resetThemeOnce(s);
    const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('theme');
    if (q && themeUnlocked(q, owned, tester)) return themeById(q);
    return themeById(loadTheme(s, owned, tester));
  } catch { return THEMES[0]; }
}
export const LOOK = opened();
