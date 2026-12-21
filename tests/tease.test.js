import test from 'node:test';
import assert from 'node:assert/strict';
import { teasePlan, TEASE_CHANCE, TIER_ORDER } from '../src/tease.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const rank = t => TIER_ORDER.indexOf(t);
const ends = p => p.turn ?? p.shakes[2];

test('without a tease, two white shakes then the real colour', () => {
  for (const t of TIER_ORDER) assert.deepEqual(teasePlan(t, seq(0.99)), { kind: 'none', shakes: ['white', 'white', t], turn: null });
});

test('every plan ends on the real tier, whatever the dice', () => {
  for (const t of TIER_ORDER) for (let a = 0; a < 1; a += 0.05) for (let b = 0; b < 1; b += 0.1) for (const c of [0, 0.5, 0.99]) {
    const p = teasePlan(t, seq(a, b, c));
    assert.equal(ends(p), t, JSON.stringify(p));
  }
});

test('an up tease shows a lower tier first; a down tease a higher one; a dark one shows nothing until it bursts', () => {
  for (const t of TIER_ORDER) for (let b = 0; b < 1; b += 0.05) for (const c of [0, 0.3, 0.6, 0.99]) {
    const p = teasePlan(t, seq(0, b, c));
    if (p.kind === 'up') assert.ok(rank(p.shakes[2]) < rank(t), JSON.stringify(p));
    else if (p.kind === 'down') assert.ok(rank(p.shakes[2]) > rank(t), JSON.stringify(p));
    else if (p.kind === 'dark') assert.deepEqual(p.shakes, [null, null, null]);
    else assert.fail(`teased but kind ${p.kind}`);
  }
});

test('which teases each tier can get: nothing beats a Legendary, nothing is below a Common', () => {
  const kinds = t => { const s = new Set(); for (let b = 0; b < 1; b += 0.01) s.add(teasePlan(t, seq(0, b, 0.5)).kind); return [...s].sort(); };
  assert.deepEqual(kinds('common'), ['down']);
  assert.deepEqual(kinds('rare'), ['down', 'up']);
  assert.deepEqual(kinds('epic'), ['dark', 'down', 'up']);
  assert.deepEqual(kinds('legendary'), ['dark', 'up']);
});

test('teases happen sometimes, not every time', () => {
  assert.ok(TEASE_CHANCE > 0.1 && TEASE_CHANCE < 0.5);
  let n = 0, r = 7;
  const rng = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4000; i++) if (teasePlan('epic', rng).kind !== 'none') n++;
  assert.ok(Math.abs(n / 4000 - TEASE_CHANCE) < 0.03, String(n / 4000));
});
