import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// run sw.js against a fake worker scope and see what it asks the network for
function load() {
  const on = {}, calls = [];
  const self = { location: { origin: 'https://vlam787.github.io' }, addEventListener: (t, fn) => { on[t] = fn; }, skipWaiting: () => { calls.push('skip'); }, clients: { claim: () => { calls.push('claim'); } } };
  const fetch = (url, opt) => { calls.push({ url: String(url), opt }); return Promise.resolve('net'); };
  new Function('self', 'fetch', readFileSync(new URL('../sw.js', import.meta.url), 'utf8'))(self, fetch);
  const ask = (url, method = 'GET', mode = 'cors') => { let r = null; on.fetch({ request: { url, method, mode }, respondWith: p => { r = p; } }); return r; };
  return { on, calls, ask };
}

test('every game file is checked with the server, so a push is never mixed with old copies', async () => {
  const { calls, ask } = load();
  assert.equal(await ask('https://vlam787.github.io/inkline/src/main.js'), 'net');
  assert.equal(calls.at(-1).url, 'https://vlam787.github.io/inkline/src/main.js'); assert.equal(calls.at(-1).opt.cache, 'no-cache');
  assert.ok(ask('https://vlam787.github.io/inkline/?tester', 'GET', 'navigate')); assert.equal(calls.at(-1).opt.cache, 'no-cache');
});

test('the leaderboard, other sites and writes are left alone', () => {
  const { ask } = load();
  assert.equal(ask('https://abc.supabase.co/rest/v1/runs'), null);
  assert.equal(ask('https://vlam787.github.io/inkline/x', 'POST'), null);
});

test('a new version takes over at once', async () => {
  const { on, calls } = load();
  on.install({ waitUntil: () => {} }); let p; on.activate({ waitUntil: x => { p = x; } }); await p;
  assert.ok(calls.includes('skip') && calls.includes('claim'));
});
