// The thank-you for early players: 3 Gilded Boxes for everyone who played before loot boxes arrived, paid once.
// Who: a browser that already had saves when it first loaded this version, or a board name with a run posted
// before the cutoff (so a new device still counts). Once: the gift's name goes in the wallet's paid list and, for a
// board name, into the server's claims table, which refuses a second row, so another device can't collect it again.
// If the server can't be reached, nothing is paid and the card asks again next time.

export const EARLY_GIFT = { id: 'gift:early-gilded', boxes: 3, kind: 'gilded', cutoff: '2026-12-20T12:14:00Z' };

const PLAYED = /^inkline\.(best|ghost|cadence|survival|inkstorm)\./;
/** did this storage hold any play: a saved run or score, or a daily reward taken? */
export function hadOldSaves(storage) {
  const n = storage?.length | 0;
  for (let i = 0; i < n; i++) {
    const k = storage.key(i);
    if (PLAYED.test(k || '')) return true;
    if (k === 'inkline.wallet') { try { if (JSON.parse(storage.getItem(k))?.lastClaim) return true; } catch { /* broken save */ } }
  }
  return false;
}
/** decide, the first time only, whether this browser played before the gift existed; returns w.early */
export function markEarly(w, storage) {
  if (typeof w.early !== 'boolean') w.early = hadOldSaves(storage);
  return w.early;
}
const paid = w => Array.isArray(w.paid) && w.paid.includes(EARLY_GIFT.id);

/** is the gift waiting for this player? (asks the board only when this browser isn't early) */
export async function giftReady(w, { board, name }) {
  if (paid(w)) return false;
  if (w.early) return true;
  if (!name || !board?.enabled) return false;
  const r = await board.postedBefore(name, EARLY_GIFT.cutoff);
  return !!(r.ok && r.yes);
}

/** paid once by name: the server's claims table refuses a second row, and the wallet's paid list remembers it */
async function payOnce(w, gift, { board, name, local = false, today }, boxId) {
  const done = Array.isArray(w.paid) && w.paid.includes(gift.id);
  if (done) return { ok: false, reason: 'paid' };
  if (name && !local && board?.enabled) {
    const r = await board.claim(name, gift.id);
    if (!r.ok && r.reason === 'taken') { w.paid = [...(w.paid || []), gift.id]; return { ok: false, reason: 'taken' }; }
    if (!r.ok) return { ok: false, reason: 'offline' };
  }
  w.paid = [...(w.paid || []), gift.id];
  for (let i = 0; i < gift.boxes; i++) w.boxes.push({ id: boxId(i), kind: gift.kind, got: today, opened: false });
  return { ok: true, boxes: gift.boxes };
}

/**
 * pay the gift into the wallet: { ok: true, boxes } or { ok: false, reason: 'paid' | 'taken' | 'offline' }.
 * 'taken' (collected on another device) marks it paid here too, so the card stops asking. local: a tester's
 * computer, which never writes to the server.
 */
export function collectGift(w, { board, name, local = false, today = new Date().toISOString().slice(0, 10) }) {
  return payOnce(w, EARLY_GIFT, { board, name, local, today }, i => `gift-${today}-${i}`);
}

// A one-day gift for everyone: 5 Ink Boxes, to collect before `until` (the end of 21 December 2026, Sydney time).
export const DAY_GIFT = { id: 'gift:ink5-2026-12-21', boxes: 5, kind: 'ink', until: '2026-12-21T13:00:00Z' };
const dayOver = now => now.getTime() >= Date.parse(DAY_GIFT.until);
/** can this player still take the day gift? */
export function dayGiftReady(w, now = new Date()) {
  return !dayOver(now) && !(Array.isArray(w.paid) && w.paid.includes(DAY_GIFT.id));
}
/** like collectGift, but nothing once the day is over: { ok: false, reason: 'over' } */
export async function collectDayGift(w, { board, name, local = false, now = new Date() }) {
  if (dayOver(now)) return { ok: false, reason: 'over' };
  const today = now.toISOString().slice(0, 10);
  return payOnce(w, DAY_GIFT, { board, name, local, today }, i => `day-${today}-${i}`);
}
