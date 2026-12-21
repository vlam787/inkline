// Stars unlock things straight from the Collection: any Epic for 10, any Legendary for 25. Boxes are the lucky
// route; this is the sure one. Commons and Rares come from boxes and the daily shop; Mastery is earned; world
// themes come from boxes only.
import { SHOWN_ITEMS } from './cosmetics.js';

export const UNLOCK_PRICE = { epic: 10, legendary: 25 };
/** the star price to unlock item `id`, or null if it can't be unlocked with stars (or is already yours) */
export function unlockPrice(id, owned) {
  const it = SHOWN_ITEMS.find(i => i.id === id);
  if (!it || it.slot === 'theme' || owned.has(id)) return null;
  return UNLOCK_PRICE[it.tier] ?? null;
}
/** spend the stars and add the item: true if unlocked (nothing is spent otherwise) */
export function unlockWithStars(w, owned, id) {
  const price = unlockPrice(id, owned);
  if (price === null || (w.stars | 0) < price) return false;
  w.stars -= price; owned.add(id);
  return true;
}
