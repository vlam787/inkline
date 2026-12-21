import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTesterOn, checkPhrase, unlockTester, lockTester, testerAsk } from '../src/tester.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('localhost is always a tester; the live site is not until unlocked', () => {
  for (const h of ['localhost', '127.0.0.1', '[::1]']) assert.equal(isTesterOn(h, mem()), true);
  assert.equal(isTesterOn('vlam787.github.io', mem()), false);
});

test('only the right phrase unlocks, ignoring spaces round it', async () => {
  assert.equal(await checkPhrase('tester123'), true);
  assert.equal(await checkPhrase('  tester123 '), true);
  assert.equal(await checkPhrase('Tester123'), false);
  assert.equal(await checkPhrase(''), false);
  assert.equal(await checkPhrase('tester1234'), false);
});

test('unlocking keeps tester mode on in that browser until it is locked again', async () => {
  const s = mem();
  assert.equal(await unlockTester('nope', s), false);
  assert.equal(isTesterOn('vlam787.github.io', s), false);
  assert.equal(await unlockTester('tester123', s), true);
  assert.equal(isTesterOn('vlam787.github.io', s), true);
  lockTester(s);
  assert.equal(isTesterOn('vlam787.github.io', s), false);
});

test('a hand-set flag does not count: only the stored proof of the phrase does', () => {
  const s = mem(); s.setItem('inkline.tester', '1');
  assert.equal(isTesterOn('vlam787.github.io', s), false);
});

test('the tester link asks for the phrase, ?tester=off locks, and other addresses do nothing', () => {
  assert.equal(testerAsk('?tester'), 'ask');
  assert.equal(testerAsk('?tester=1&theme=night'), 'ask');
  assert.equal(testerAsk('?tester=off'), 'off');
  assert.equal(testerAsk(''), null);
  assert.equal(testerAsk('?theme=night'), null);
});
