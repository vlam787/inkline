import test from 'node:test';
import assert from 'node:assert/strict';
import { medalFor, loadBest, saveBest } from '../src/sim/run.js';

const M = { bronze: 60, silver: 45, gold: 30, ace: 22 };
const memStore = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test('medalFor boundaries', () => {
  assert.equal(medalFor(22, M), 'ace');
  assert.equal(medalFor(22.01, M), 'gold');
  assert.equal(medalFor(30, M), 'gold');
  assert.equal(medalFor(45, M), 'silver');
  assert.equal(medalFor(60, M), 'bronze');
  assert.equal(medalFor(60.1, M), null);
});
test('saveBest only keeps improvements', () => {
  const s = memStore();
  assert.equal(saveBest('x', 30, 'gold', s), true);
  assert.equal(saveBest('x', 35, 'silver', s), false);
  assert.deepEqual(loadBest('x', s), { time: 30, medal: 'gold' });
});
test('storage that throws is tolerated', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(loadBest('x', bad), null);
  assert.equal(saveBest('x', 10, 'gold', bad), false);
  assert.equal(loadBest('x', undefined), null);
});
