// Daily login rewards and the wallet they go into: coins, stars and loot boxes, kept on this device.
// Come back each day for the next reward in a seven-day cycle; miss a day and it starts again from day 1.
// Loot boxes are kept but cannot be opened yet: what is inside has not been decided.

/** the week's rewards, day 1 to day 7 */
export const DAILY = [
  { coins: 20 },
  { coins: 30 },
  { coins: 40 },
  { coins: 50 },
  { stars: 1 },
  { coins: 60 },
  { stars: 1, boxes: 1 },
];
/** an Ink Box bought with coins */
export const BOX_PRICE = 1000;
/** a Gilded Box costs stars, not coins */
export const GILDED_PRICE = 3;

const KEY = 'inkline.wallet';
const pad = n => String(n).padStart(2, '0');
/** the local calendar day, YYYY-MM-DD */
export const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

const fresh = () => ({ coins: 0, stars: 0, boxes: [], streak: 0, lastClaim: null });
export function loadWallet(storage) {
  try {
    const w = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (!w || typeof w !== 'object') return fresh();
    return { ...fresh(), ...w, coins: Math.max(0, w.coins | 0), stars: Math.max(0, w.stars | 0), boxes: Array.isArray(w.boxes) ? w.boxes : [] };
  } catch { return fresh(); }
}
export function saveWallet(w, storage) { try { storage?.setItem(KEY, JSON.stringify(w)); } catch { /* blocked */ } }

export const canClaim = (w, date = new Date()) => w.lastClaim !== dayKey(date);
/** which day of the cycle today's claim is (1..7) */
export function streakDay(w, date = new Date()) {
  const today = dayKey(date);
  if (!w.lastClaim) return 1;
  if (w.lastClaim === today) return ((w.streak - 1) % DAILY.length) + 1;
  return daysBetween(w.lastClaim, today) === 1 ? (w.streak % DAILY.length) + 1 : 1;
}
/** take today's reward into the wallet; null if already taken today. Returns { day, reward } */
export function claimDaily(w, date = new Date()) {
  if (!canClaim(w, date)) return null;
  const day = streakDay(w, date), reward = DAILY[day - 1];
  w.streak = day === 1 ? 1 : w.streak + 1;
  w.lastClaim = dayKey(date);
  w.coins += reward.coins || 0;
  w.stars += reward.stars || 0;
  for (let i = 0; i < (reward.boxes || 0); i++) addBox(w, w.lastClaim);
  return { day, reward };
}
const addBox = (w, day, kind = 'ink') => { let n = w.boxes.length, id; do id = `box-${day}-${n++}`; while (w.boxes.some(b => b.id === id)); const b = { id, kind, got: day, opened: false }; w.boxes.push(b); return b; };
/** spend BOX_PRICE coins on an Ink Box; null (and nothing spent) if there aren't enough */
export function buyBox(w, date = new Date()) {
  if (w.coins < BOX_PRICE) return null;
  w.coins -= BOX_PRICE;
  return addBox(w, dayKey(date));
}

/** spend GILDED_PRICE stars on a Gilded Box; null (and nothing spent) if there aren't enough */
export function buyGilded(w, date = new Date()) {
  if (w.stars < GILDED_PRICE) return null;
  w.stars -= GILDED_PRICE;
  return addBox(w, dayKey(date), 'gilded');
}
