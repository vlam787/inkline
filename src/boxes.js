// Opening loot boxes: which tier comes out (the odds every box shows), pity so bad luck has a floor, the item,
// duplicates paid back in coins, and the hidden Mythic extra. Pure: the wallet and owned set passed in are changed.
import { SHOWN_ITEMS, rollMythicBonus } from './cosmetics.js';

/** each box's odds, in percent, by tier */
export const BOX_ODDS = {
  ink: { common: 72, rare: 21.5, epic: 5.5, legendary: 1 },
  gilded: { rare: 70, epic: 25, legendary: 5 },
};
export const BOX_NAMES = { ink: 'Ink Box', gilded: 'Gilded Box' };
/** the box that many in a row without an Epic (or a Legendary) is at least that */
export const PITY = { epic: 15, legendary: 60 };
/** what a duplicate is worth */
export const DUPE_COINS = { common: 25, rare: 75, epic: 250, legendary: 750 };
const RANK = { common: 0, rare: 1, epic: 2, legendary: 3 };

/** the tier a roll r (0..1) lands on for a box kind */
export function rollTier(kind, r) {
  const odds = BOX_ODDS[kind] || BOX_ODDS.ink;
  let acc = 0;
  for (const [tier, p] of Object.entries(odds)) { acc += p / 100; if (r < acc) return tier; }
  return Object.keys(odds).at(-1);
}

/**
 * open the box with this id from the wallet. Returns { kind, tier, item, dupe, coins, mythic, pity } or null if
 * there is no such box. The box leaves the wallet, the item (and any Mythic) joins owned, a duplicate's coins
 * go into the wallet, and the pity counters move on.
 */
export function openBox(w, owned, boxId, rng = Math.random) {
  const at = w.boxes.findIndex(b => b.id === boxId);
  if (at < 0) return null;
  const [box] = w.boxes.splice(at, 1), kind = BOX_ODDS[box.kind] ? box.kind : 'ink';
  const pity = w.pity = { epic: w.pity?.epic | 0, legendary: w.pity?.legendary | 0 };
  let tier = rollTier(kind, rng()), pitied = false;
  if (pity.legendary + 1 >= PITY.legendary && tier !== 'legendary') { tier = 'legendary'; pitied = true; }
  else if (pity.epic + 1 >= PITY.epic && RANK[tier] < RANK.epic) { tier = 'epic'; pitied = true; }
  pity.legendary = tier === 'legendary' ? 0 : pity.legendary + 1;
  pity.epic = RANK[tier] >= RANK.epic ? 0 : pity.epic + 1;
  const pool = SHOWN_ITEMS.filter(i => i.tier === tier);
  const item = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))].id;
  const dupe = owned.has(item), coins = dupe ? DUPE_COINS[tier] : 0;
  owned.add(item); w.coins = (w.coins | 0) + coins;
  const mythic = rollMythicBonus(kind, rng, owned);
  if (mythic) owned.add(mythic);
  return { kind, tier, item, dupe, coins, mythic, pitied, pity: { ...pity } };
}
