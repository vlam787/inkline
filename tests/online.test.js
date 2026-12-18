import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, createBoard } from '../src/online.js';

const CFG = { supabaseUrl: 'https://abc.supabase.co', supabaseKey: 'anon-key' };
/** a fake fetch that records calls and answers from a script */
function fakeFetch(answer) {
  const calls = [];
  const f = async (url, opts = {}) => { calls.push({ url, opts }); const a = answer(url, opts); return { ok: a.status < 300, status: a.status, json: async () => a.body }; };
  f.calls = calls; return f;
}

test('names are trimmed, limited to 16 safe characters, and empty names are refused', () => {
  assert.equal(cleanName('  Ink  Master  '), 'Ink Master');
  assert.equal(cleanName('a<script>b'), 'ascriptb');
  assert.equal(cleanName('x'.repeat(40)).length, 16);
  assert.equal(cleanName('   '), '');
  assert.equal(cleanName('é!'), '');
});

test('with no config the board is disabled and never calls the network', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [] }));
  const b = createBoard({ supabaseUrl: '', supabaseKey: '' }, f);
  assert.equal(b.enabled, false);
  assert.deepEqual(await b.top('margin'), { ok: false, rows: [], reason: 'off' });
  assert.equal((await b.submit({ level: 'margin', name: 'Kai', time: 20 })).ok, false);
  assert.equal(f.calls.length, 0);
});

test('top() asks for one level, fastest first, and keeps each name only once', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [
    { name: 'Kai', time: 20.5, medal: 'gold' }, { name: 'Mo', time: 21, medal: 'gold' }, { name: 'Kai', time: 22, medal: 'silver' }] }));
  const b = createBoard(CFG, f);
  const r = await b.top('wet-edge', 10);
  assert.equal(r.ok, true);
  assert.deepEqual(r.rows.map(x => [x.name, x.time]), [['Kai', 20.5], ['Mo', 21]]);
  const u = new URL(f.calls[0].url);
  assert.equal(u.pathname, '/rest/v1/runs');
  assert.equal(u.searchParams.get('level'), 'eq.wet-edge');
  assert.equal(u.searchParams.get('order'), 'time.asc');
  assert.equal(f.calls[0].opts.headers.apikey, 'anon-key');
});

test('submit() posts a clean row and refuses bad ones locally', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const b = createBoard(CFG, f);
  assert.equal((await b.submit({ level: 'margin', name: '  ', time: 20 })).ok, false);
  assert.equal((await b.submit({ level: 'margin', name: 'Kai', time: -1 })).ok, false);
  assert.equal((await b.submit({ level: 'nope', name: 'Kai', time: 20 })).ok, false, 'unknown level');
  assert.equal(f.calls.length, 0);
  const r = await b.submit({ level: 'margin', name: ' Kai ', time: 20.123456, medal: 'gold', rank: 'S', combo: 7 });
  assert.equal(r.ok, true);
  const c = f.calls[0];
  assert.equal(c.opts.method, 'POST');
  assert.deepEqual(JSON.parse(c.opts.body), { level: 'margin', name: 'Kai', time: 20.123, medal: 'gold', rank: 'S', combo: 7 });
});

test('network failures come back as offline, never as a thrown error', async () => {
  const b = createBoard(CFG, async () => { throw new Error('down'); });
  assert.deepEqual(await b.top('margin'), { ok: false, rows: [], reason: 'offline' });
  assert.equal((await b.submit({ level: 'margin', name: 'Kai', time: 20 })).reason, 'offline');
  const b2 = createBoard(CFG, fakeFetch(() => ({ status: 400, body: { message: 'check violation' } })));
  assert.equal((await b2.submit({ level: 'margin', name: 'Kai', time: 20 })).reason, 'rejected');
});

import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels.js';
test('supabase.sql is in step with the level list (re-run tools/make-sql.mjs if this fails)', () => {
  const sql = readFileSync(new URL('../supabase.sql', import.meta.url), 'utf8');
  for (const l of LEVELS) assert.match(sql, new RegExp(`when '${l.id}' then \\d`), l.id);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /for (update|delete)/, 'public key may not edit or delete');
});
