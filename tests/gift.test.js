import test from 'node:test';
import assert from 'node:assert/strict';
import { EARLY_GIFT, hadOldSaves, markEarly, giftReady, collectGift } from '../src/gift.js';
import { createBoard } from '../src/online.js';

// a storage with key enumeration, like localStorage
const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), get length() { return m.size; }, key: i => [...m.keys()][i] ?? null }; };
const wallet = () => ({ coins: 0, stars: 0, boxes: [], streak: 0, lastClaim: null });
// a fake board: who posted before the update, and the claims table (null = the table isn't there / offline)
const fakeBoard = ({ before = [], claims = new Set() } = {}) => ({
  enabled: true,
  async postedBefore(name) { return { ok: true, yes: before.includes(name) }; },
  async claim(name, reward) {
    if (claims === null) return { ok: false, reason: 'offline' };
    const k = `${name}|${reward}`; if (claims.has(k)) return { ok: false, reason: 'taken' };
    claims.add(k); return { ok: true };
  },
});

test('the gift is 3 Gilded Boxes, named so it is paid once', () => {
  assert.deepEqual([EARLY_GIFT.id, EARLY_GIFT.boxes, EARLY_GIFT.kind], ['gift:early-gilded', 3, 'gilded']);
  assert.match(EARLY_GIFT.cutoff, /^\d{4}-\d\d-\d\dT/);
});

test('old saves: any saved run or score, or a daily reward taken, counts; settings alone do not', () => {
  assert.equal(hadOldSaves(mem()), false);
  assert.equal(hadOldSaves(mem({ 'inkline.settings': '{}', 'inkline.keys': '{}' })), false);
  for (const k of ['inkline.best.first-light', 'inkline.cadence.x', 'inkline.survival.y', 'inkline.inkstorm.z', 'inkline.ghost.a'])
    assert.equal(hadOldSaves(mem({ [k]: '{}' })), true, k);
  assert.equal(hadOldSaves(mem({ 'inkline.wallet': JSON.stringify({ lastClaim: '2026-12-19' }) })), true);
});

test('whether this browser played before is decided once, the first time, and never changes after', () => {
  const s = mem(), w = wallet();
  assert.equal(markEarly(w, s), false, 'a new player');
  s.setItem('inkline.best.first-light', '{}');   // plays later
  assert.equal(markEarly(w, s), false, 'still not early');
  const v = wallet(); assert.equal(markEarly(v, mem({ 'inkline.best.a': '{}' })), true);
});

test('ready for an early browser, or a name that posted before the update; never once paid', async () => {
  const b = fakeBoard({ before: ['Old Hand'] });
  const early = { ...wallet(), early: true }, fresh = { ...wallet(), early: false };
  assert.equal(await giftReady(early, { board: b, name: '' }), true);
  assert.equal(await giftReady(fresh, { board: b, name: 'Newbie' }), false);
  assert.equal(await giftReady(fresh, { board: b, name: 'Old Hand' }), true, 'a new device, but the name played before');
  assert.equal(await giftReady({ ...early, paid: ['gift:early-gilded'] }, { board: b, name: '' }), false);
});

test('collecting with a name records it on the server first, then adds 3 Gilded Boxes', async () => {
  const claims = new Set(), b = fakeBoard({ claims }), w = { ...wallet(), early: true };
  const r = await collectGift(w, { board: b, name: 'Old Hand', today: '2026-12-20' });
  assert.equal(r.ok, true); assert.equal(w.boxes.length, 3); assert.ok(w.boxes.every(x => x.kind === 'gilded'));
  assert.deepEqual(w.paid, ['gift:early-gilded']); assert.ok(claims.has('Old Hand|gift:early-gilded'));
  assert.equal((await collectGift(w, { board: b, name: 'Old Hand' })).ok, false, 'not twice');
  assert.equal(w.boxes.length, 3);
});

test('a name that already collected on another device gets nothing more, and stops asking', async () => {
  const claims = new Set(['Old Hand|gift:early-gilded']), w = { ...wallet(), early: true };
  const r = await collectGift(w, { board: fakeBoard({ claims }), name: 'Old Hand' });
  assert.deepEqual([r.ok, r.reason], [false, 'taken']); assert.equal(w.boxes.length, 0);
  assert.deepEqual(w.paid, ['gift:early-gilded']);
});

test('offline (or no claims table yet): nothing is paid, and it waits to try again', async () => {
  const w = { ...wallet(), early: true };
  const r = await collectGift(w, { board: fakeBoard({ claims: null }), name: 'Old Hand' });
  assert.deepEqual([r.ok, r.reason], [false, 'offline']); assert.equal(w.boxes.length, 0); assert.equal(w.paid, undefined);
});

test('no board name (or a tester): paid on this browser alone', async () => {
  const claims = new Set(), w = { ...wallet(), early: true };
  assert.equal((await collectGift(w, { board: fakeBoard({ claims }), name: '' })).ok, true);
  const v = { ...wallet(), early: true };
  assert.equal((await collectGift(v, { board: fakeBoard({ claims }), name: 'Old Hand', local: true })).ok, true);
  assert.equal(claims.size, 0, 'nothing sent to the server');
  assert.equal(w.boxes.length + v.boxes.length, 6);
});

test('the board asks for one run by a name before the cutoff, and claims with a POST that the table can refuse', async () => {
  const calls = [];
  const fetchImpl = async (url, opt = {}) => {
    calls.push({ url: String(url), method: opt.method || 'GET', body: opt.body });
    if (String(url).includes('/claims')) return { ok: false, status: 409, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => [{ id: 5 }] };
  };
  const b = createBoard({ supabaseUrl: 'https://x.supabase.co', supabaseKey: 'k' }, fetchImpl);
  const r = await b.postedBefore('Old Hand', '2026-12-21T00:00:00Z');
  assert.deepEqual(r, { ok: true, yes: true });
  assert.match(calls[0].url, /runs\?.*name=eq\.Old\+Hand.*created_at=lt\.2026-12-21/);
  const c = await b.claim('Old Hand', 'gift:early-gilded');
  assert.deepEqual(c, { ok: false, reason: 'taken' });
  assert.equal(calls[1].method, 'POST'); assert.deepEqual(JSON.parse(calls[1].body), { name: 'Old Hand', reward: 'gift:early-gilded' });
});

// ---------- the one-day gift: 5 Ink Boxes for everyone, until the deadline ----------
import { DAY_GIFT, dayGiftReady, collectDayGift } from '../src/gift.js';

test('the day gift is 5 Ink Boxes, with its own name and a deadline', () => {
  assert.equal(DAY_GIFT.boxes, 5); assert.equal(DAY_GIFT.kind, 'ink');
  assert.notEqual(DAY_GIFT.id, EARLY_GIFT.id); assert.match(DAY_GIFT.id, /^gift:/);
  assert.ok(!Number.isNaN(Date.parse(DAY_GIFT.until)));
});

test('everyone can take it before the deadline, nobody after it, and never twice', () => {
  const before = new Date(Date.parse(DAY_GIFT.until) - 60000), after = new Date(Date.parse(DAY_GIFT.until) + 1);
  const w = wallet();
  assert.equal(dayGiftReady(w, before), true);
  assert.equal(dayGiftReady(w, after), false);
  w.paid = [DAY_GIFT.id];
  assert.equal(dayGiftReady(w, before), false);
});

test('collecting it records it on the server, then adds 5 Ink Boxes; another device gets nothing more', async () => {
  const now = new Date(Date.parse(DAY_GIFT.until) - 60000), claims = new Set(), board = fakeBoard({ claims });
  const w = wallet(), r = await collectDayGift(w, { board, name: 'Kai', now });
  assert.deepEqual(r, { ok: true, boxes: 5 });
  assert.equal(w.boxes.length, 5); assert.ok(w.boxes.every(b => b.kind === 'ink' && !b.opened));
  assert.equal(new Set(w.boxes.map(b => b.id)).size, 5);
  const w2 = wallet(), r2 = await collectDayGift(w2, { board, name: 'Kai', now });
  assert.deepEqual(r2, { ok: false, reason: 'taken' }); assert.equal(w2.boxes.length, 0); assert.ok(w2.paid.includes(DAY_GIFT.id));
  assert.deepEqual(await collectDayGift(w, { board, name: 'Kai', now }), { ok: false, reason: 'paid' });
});

test('after the deadline nothing is given, even if the card was already open', async () => {
  const w = wallet(), r = await collectDayGift(w, { board: fakeBoard(), name: 'Kai', now: new Date(Date.parse(DAY_GIFT.until) + 1) });
  assert.deepEqual(r, { ok: false, reason: 'over' }); assert.equal(w.boxes.length, 0);
});

test('the day gift offline waits; with no board name it is paid on this browser alone', async () => {
  const now = new Date(Date.parse(DAY_GIFT.until) - 60000);
  const w = wallet();
  assert.deepEqual(await collectDayGift(w, { board: fakeBoard({ claims: null }), name: 'Kai', now }), { ok: false, reason: 'offline' });
  assert.equal(w.boxes.length, 0);
  assert.deepEqual(await collectDayGift(w, { board: fakeBoard({ claims: null }), name: '', now }), { ok: true, boxes: 5 });
});
