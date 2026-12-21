import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY, dayKey, loadWallet, saveWallet, canClaim, claimDaily, streakDay, BOX_PRICE, buyBox, GILDED_PRICE, buyGilded } from '../src/rewards.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const d = s => new Date(`${s}T12:00:00`);

test('a seven-day cycle of rewards: coins, stars, and a loot box to end the week', () => {
  assert.equal(DAILY.length, 7);
  assert.ok(DAILY.some(r => r.coins) && DAILY.some(r => r.stars));
  assert.ok(DAILY[6].boxes >= 1, 'day 7 has a loot box');
});

test('the day is the local calendar day', () => {
  assert.equal(dayKey(d('2026-12-19')), '2026-12-19');
});

test('a new player starts empty and can claim day 1 today', () => {
  const w = loadWallet(mem());
  assert.deepEqual([w.coins, w.stars, w.boxes.length], [0, 0, 0]);
  assert.equal(canClaim(w, d('2026-12-19')), true);
  assert.equal(streakDay(w, d('2026-12-19')), 1);
});

test('claiming pays out once a day, and the streak counts up on consecutive days', () => {
  const s = mem();
  let w = loadWallet(s);
  const r1 = claimDaily(w, d('2026-12-19'));
  assert.equal(r1.day, 1); assert.equal(w.coins, DAILY[0].coins || 0);
  assert.equal(canClaim(w, d('2026-12-19')), false);
  assert.equal(claimDaily(w, d('2026-12-19')), null, 'not twice in a day');
  const r2 = claimDaily(w, d('2026-12-20'));
  assert.equal(r2.day, 2);
  saveWallet(w, s); w = loadWallet(s);
  assert.equal(w.streak, 2);
  assert.equal(w.stars, (DAILY[0].stars || 0) + (DAILY[1].stars || 0));
});

test('missing a day starts the streak over; after day 7 it goes round again', () => {
  const w = loadWallet(mem());
  claimDaily(w, d('2026-12-01')); claimDaily(w, d('2026-12-02'));
  assert.equal(streakDay(w, d('2026-12-04')), 1, 'missed the 3rd');
  assert.equal(claimDaily(w, d('2026-12-04')).day, 1);
  const v = loadWallet(mem());
  for (let k = 1; k <= 7; k++) claimDaily(v, d(`2026-11-0${k}`));
  assert.equal(v.boxes.length, DAILY.reduce((n, r) => n + (r.boxes || 0), 0));
  assert.equal(v.boxes[0].opened, false, 'loot boxes stay shut for now');
  assert.equal(claimDaily(v, d('2026-11-08')).day, 1);
});

test('a broken save starts fresh instead of crashing', () => {
  const s = mem(); s.setItem('inkline.wallet', '{oops');
  assert.equal(loadWallet(s).coins, 0);
});

test('a week of daily rewards is modest: 200 coins and 2 stars, plus the day-7 box', () => {
  const sum = k => DAILY.reduce((n, r) => n + (r[k] || 0), 0);
  assert.equal(sum('coins'), 200);
  assert.equal(sum('stars'), 2);
  assert.equal(sum('boxes'), 1);
});

test('an Ink Box costs 1000 coins: buying takes the coins and adds a shut box', () => {
  assert.equal(BOX_PRICE, 1000);
  const w = loadWallet(mem()); w.coins = 1500;
  const b = buyBox(w, d('2026-12-20'));
  assert.ok(b); assert.equal(w.coins, 500);
  assert.equal(w.boxes.length, 1); assert.equal(w.boxes[0].kind, 'ink'); assert.equal(w.boxes[0].opened, false);
  assert.equal(buyBox(w, d('2026-12-20')), null, 'not enough coins left');
  assert.equal(w.coins, 500); assert.equal(w.boxes.length, 1);
});

test('bought boxes get ids that never clash, even several in a day', () => {
  const w = loadWallet(mem()); w.coins = 3000;
  for (let i = 0; i < 3; i++) buyBox(w, d('2026-12-20'));
  claimDaily(w, d('2026-12-20'));
  assert.equal(new Set(w.boxes.map(b => b.id)).size, w.boxes.length);
});

test('a Gilded Box costs 3 stars: buying takes the stars and adds a shut Gilded Box', () => {
  assert.equal(GILDED_PRICE, 3);
  const w = loadWallet(mem()); w.stars = 4; w.coins = 5000;
  const b = buyGilded(w, d('2026-12-21'));
  assert.ok(b); assert.equal(w.stars, 1); assert.equal(w.coins, 5000, 'coins are not touched');
  assert.equal(w.boxes.length, 1); assert.equal(w.boxes[0].kind, 'gilded'); assert.equal(w.boxes[0].opened, false);
  assert.equal(buyGilded(w, d('2026-12-21')), null, 'not enough stars left');
  assert.equal(w.stars, 1); assert.equal(w.boxes.length, 1);
});
