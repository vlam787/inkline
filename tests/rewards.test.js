import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY, dayKey, loadWallet, saveWallet, canClaim, claimDaily, streakDay } from '../src/rewards.js';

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
