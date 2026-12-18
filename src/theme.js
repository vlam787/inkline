// The look of the world, picked in Customisation. Theme 1 is the original drawing; Theme 2 inks every
// silhouette, lets the accent colour glow, grades the colour like a printed page and adds paper grain.
// Looks only: it never changes the game.

export const THEMES = [
  { id: 'classic', name: 'Theme 1', blurb: 'The original look' },
  { id: 'enhanced', name: 'Theme 2', blurb: 'Inked outlines, glowing accents, a printed-page colour grade and paper grain' },
];
const KEY = 'inkline.theme';
export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];

export function loadTheme(storage) {
  try { const v = storage.getItem(KEY); return THEMES.some(t => t.id === v) ? v : THEMES[0].id; } catch { return THEMES[0].id; }
}
export function saveTheme(id, storage) {
  if (!THEMES.some(t => t.id === id)) return false;
  try { storage.setItem(KEY, id); } catch { /* private mode: it lasts this visit */ }
  return true;
}
