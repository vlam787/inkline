// What each hand holds. Purely a look: every weapon strikes, reaches and kills the same, so the choice never
// changes a run's time (or the leaderboards). Each hand picks on its own; the choice is kept between visits.

export const WEAPONS = [
  { id: 'blade', name: 'Ink Blade', note: 'The standard single edge, a line of accent down the fuller' },
  { id: 'claws', name: 'Claws', note: 'Three long talons off an accent knuckle plate' },
  { id: 'scythe', name: 'Mini Scythe', note: 'A short haft and a hooked crescent, its tip in the accent' },
  { id: 'karambit', name: 'Karambit', note: 'A curved hook blade with an accent finger ring' },
  { id: 'lightblade', name: 'Light Blade', note: 'A hilt with a blade made entirely of the accent colour' },
  { id: 'kunai', name: 'Kunai', note: 'A leaf-shaped throwing knife with an accent-wrapped grip' },
  { id: 'fists', name: 'Bare Fists', note: 'Ink knuckles with accent wraps' },
  { id: 'mace', name: 'Mace', note: 'A flanged iron head on a short haft, banded in the accent' },
  { id: 'bat', name: 'Baseball Bat', note: 'A heavy wooden bat with accent tape round the grip' },
];
export const WEAPON_DEFAULT = WEAPONS[0].id;
export const weaponById = id => WEAPONS.find(w => w.id === id) || null;

const KEY = 'inkline.weapons';
const valid = id => (weaponById(id) ? id : WEAPON_DEFAULT);

/** { L, R }: the weapon in each hand. Anything missing or unknown is the standard blade. */
export function loadLoadout(storage) {
  let saved = null;
  try { saved = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { saved = null; }
  return { L: valid(saved?.L), R: valid(saved?.R) };
}
export function saveLoadout(loadout, storage) {
  try { storage?.setItem(KEY, JSON.stringify({ L: valid(loadout.L), R: valid(loadout.R) })); } catch { /* storage blocked */ }
}

// ---- each weapon's colour: by default the game's accent; each hand can have its own instead ----
const CKEY = 'inkline.weaponColours';
const hex = s => { if (typeof s !== 'string') return null; let h = s.trim().toLowerCase().replace(/^#/, ''); if (/^[0-9a-f]{3}$/.test(h)) h = h.split('').map(c => c + c).join(''); return /^[0-9a-f]{6}$/.test(h) ? '#' + h : null; };
/** { L, R }: '#rrggbb', or null for "the game's accent" */
export function loadWeaponColours(storage) {
  let saved = null;
  try { saved = JSON.parse(storage?.getItem(CKEY) ?? 'null'); } catch { saved = null; }
  return { L: hex(saved?.L), R: hex(saved?.R) };
}
export function saveWeaponColours(c, storage) {
  try { storage?.setItem(CKEY, JSON.stringify({ L: hex(c.L), R: hex(c.R) })); } catch { /* storage blocked */ }
}
/** the colour a hand's weapon is drawn in: its own, or the accent */
export const colourFor = (own, accentHex) => hex(own) || accentHex;
