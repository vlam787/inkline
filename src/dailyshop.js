// The daily item shop: four items a day picked for each player, bought with coins. Slot 1 is always a Rare or an
// Epic; slots 2-4 are mostly Commons. Legendaries are never sold. Each day brings one free reroll and one for
// coins, and a reroll redraws all four slots, bought or not. The shop comes from the player's own id and the date,
// so it's the same all day for them (reloading doesn't change it) and different for everyone else.
import { dayKey } from './rewards.js';
import { SHOWN_ITEMS } from './cosmetics.js';

export const SHOP_SLOTS = 4;
export const SHOP_PRICE = { common: 250, rare: 700, epic: 1800 };
export const REROLL_COST = 100;   // the second reroll of the day; the first is free
const ODDS = [{ rare: 85, epic: 15 }, { common: 75, rare: 20, epic: 5 }];   // slot 1, then slots 2-4
const FALLBACK = { common: ['common', 'rare', 'epic'], rare: ['rare', 'epic', 'common'], epic: ['epic', 'rare', 'common'] };

// a small seeded generator (mulberry32) from a string
function rngFrom(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const newId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);

function draw(sid, day, roll, owned) {
  const rng = rngFrom(`${sid}|${day}|${roll}`), taken = new Set(), items = [];
  for (let s = 0; s < SHOP_SLOTS; s++) {
    const O = ODDS[s === 0 ? 0 : 1], r = rng() * 100;
    let acc = 0, tier = Object.keys(O)[0];
    for (const [t, p] of Object.entries(O)) { acc += p; if (r < acc) { tier = t; break; } }
    const order = FALLBACK[tier].filter(t => s !== 0 || t !== 'common');   // slot 1 never falls back to a Common
    let pick = null;
    for (const t of order) {
      const pool = SHOWN_ITEMS.filter(i => i.tier === t && i.slot !== 'theme' && !owned.has(i.id) && !taken.has(i.id));   // themes come from boxes only
      if (pool.length) { pick = pool[Math.floor(rng() * pool.length)].id; break; }
    }
    if (pick) taken.add(pick);
    items.push(pick);
  }
  return items;
}

/** today's shop (made the first time it's opened each day): { day, roll, rerolls, items, bought } */
export function todaysShop(w, owned, date = new Date()) {
  if (!w.sid) w.sid = newId();
  const day = dayKey(date);
  if (!w.shop || w.shop.day !== day) w.shop = { day, roll: 0, rerolls: 0, items: draw(w.sid, day, 0, owned), bought: Array(SHOP_SLOTS).fill(false) };
  return w.shop;
}
/** buy slot k's item: true if bought */
export function buyFromShop(w, owned, k, date = new Date()) {
  const s = todaysShop(w, owned, date), id = s.items[k];
  if (!id || s.bought[k] || owned.has(id)) return false;
  const price = SHOP_PRICE[SHOWN_ITEMS.find(i => i.id === id).tier];
  if ((w.coins | 0) < price) return false;
  w.coins -= price; owned.add(id); s.bought[k] = true;
  return true;
}
/** what the next reroll costs today: 0 (free), REROLL_COST, or null when none are left */
export function rerollPrice(w, date = new Date()) {
  const n = w.shop && w.shop.day === dayKey(date) ? w.shop.rerolls : 0;
  return n === 0 ? 0 : n === 1 ? REROLL_COST : null;
}
/** redraw all four slots: true if rerolled */
export function rerollShop(w, owned, date = new Date()) {
  const s = todaysShop(w, owned, date), price = rerollPrice(w, date);
  if (price === null || (w.coins | 0) < price) return false;
  w.coins -= price; s.rerolls++; s.roll++;
  s.items = draw(w.sid, s.day, s.roll, owned); s.bought = Array(SHOP_SLOTS).fill(false);
  return true;
}
