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
