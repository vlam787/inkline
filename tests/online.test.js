import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, createBoard, boardKind, heldDays, heldLabel, rowActions } from '../src/online.js';
import { TRACKS } from '../src/tracks.js';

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
  assert.deepEqual(await b.top('switchback'), { ok: false, rows: [], reason: 'off' });
  assert.equal((await b.submit({ level: 'switchback', name: 'Kai', time: 20 })).ok, false);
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
  assert.equal(u.searchParams.get('order'), 'time.asc,created_at.asc');   // on a tie, whoever posted first is ahead
  assert.equal(f.calls[0].opts.headers.apikey, 'anon-key');
});

test('submit() posts a clean row and refuses bad ones locally', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const b = createBoard(CFG, f);
  assert.equal((await b.submit({ level: 'switchback', name: '  ', time: 20 })).ok, false);
  assert.equal((await b.submit({ level: 'switchback', name: 'Kai', time: -1 })).ok, false);
  assert.equal((await b.submit({ level: 'nope', name: 'Kai', time: 20 })).ok, false, 'unknown level');
  assert.equal(f.calls.length, 0);
  const r = await b.submit({ level: 'switchback', name: ' Kai ', time: 20.123456, medal: 'gold', rank: 'S', combo: 7 });
  assert.equal(r.ok, true);
  const c = f.calls[0];
  assert.equal(c.opts.method, 'POST');
  assert.deepEqual(JSON.parse(c.opts.body), { level: 'switchback.2', name: 'Kai', time: 20.123, medal: 'gold', rank: 'S', combo: 7 });
});

test('network failures come back as offline, never as a thrown error', async () => {
  const b = createBoard(CFG, async () => { throw new Error('down'); });
  assert.deepEqual(await b.top('switchback'), { ok: false, rows: [], reason: 'offline' });
  assert.equal((await b.submit({ level: 'switchback', name: 'Kai', time: 20 })).reason, 'offline');
  const b2 = createBoard(CFG, fakeFetch(() => ({ status: 400, body: { message: 'check violation' } })));
  assert.equal((await b2.submit({ level: 'switchback', name: 'Kai', time: 20 })).reason, 'rejected');
});

import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels.js';
test('supabase.sql sets no minimum time (players keep finding faster tech), only a time above zero', () => {
  const sql = readFileSync(new URL('../supabase.sql', import.meta.url), 'utf8');
  assert.match(sql, /drop constraint if exists runs_level_time_ok;/);
  assert.doesNotMatch(sql, /add constraint runs_level_time_ok/);
  assert.match(sql, /check \(time > 0\)/);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /for (update|delete)/, 'public key may not edit or delete');
});

// ---------- ghosts on the leaderboard ----------
const ghostOf = (time, n = 40) => { const f = []; for (let i = 0; i < n; i++) f.push(i / 30, i / 30, 0, 1, -i, 0, 1); return { v: 2, time, stride: 7, n, f }; };

test('submit() sends the run\'s ghost along with it, trimmed to what the game needs', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  await createBoard(CFG, f).submit({ level: 'switchback', name: 'Kai', time: 20, ghost: ghostOf(20) });
  const body = JSON.parse(f.calls[0].opts.body);
  assert.deepEqual(Object.keys(body.ghost).sort(), ['f', 'hooks', 'time', 'v']);
  assert.equal(body.ghost.f.length, 40 * 7);
});

test('a broken or oversized ghost is left off, but the time still posts', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const b = createBoard(CFG, f);
  const bad = ghostOf(20); bad.f[3] = 'x';
  for (const g of [bad, { v: 2, time: 20, f: [1, 2, 3] }, ghostOf(20, 30 * 60 * 11)]) {
    assert.equal((await b.submit({ level: 'switchback', name: 'Kai', time: 20, ghost: g })).ok, true);
    assert.equal('ghost' in JSON.parse(f.calls.at(-1).opts.body), false);
  }
});

test('top() says which runs have a ghost, without downloading the ghosts', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [{ id: 7, name: 'Kai', time: 20, gv: 2 }, { id: 8, name: 'Mo', time: 21, gv: null }] }));
  const r = await createBoard(CFG, f).top('switchback');
  assert.deepEqual(r.rows.map(x => [x.id, x.hasGhost]), [[7, true], [8, false]]);
  const sel = new URL(f.calls[0].url).searchParams.get('select');
  assert.match(sel, /\bid\b/); assert.match(sel, /gv:ghost->v/); assert.doesNotMatch(sel, /(^|,)ghost(,|$)/);
});

test('ghost(id) downloads one run\'s ghost ready to race, and refuses junk', async () => {
  const g = ghostOf(20);
  const f = fakeFetch(u => ({ status: 200, body: new URL(u).searchParams.get('id') === 'eq.7' ? [{ ghost: { v: 2, time: 20, f: g.f } }] : [{ ghost: { v: 2, time: 20, f: ['no'] } }] }));
  const b = createBoard(CFG, f);
  const r = await b.ghost(7);
  assert.equal(r.ok, true);
  assert.equal(r.ghost.n, 40); assert.equal(r.ghost.stride, 7); assert.equal(r.ghost.time, 20);
  assert.equal((await b.ghost(8)).ok, false);
  assert.equal((await b.ghost('7;drop')).ok, false, 'ids are numbers only');
  assert.equal((await createBoard(CFG, async () => { throw new Error('down'); }).ghost(7)).reason, 'offline');
});

test('Switchback starts a fresh board after its wall fix: runs post to and read from switchback.2; other stages keep theirs', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [] }));
  const b = createBoard(CFG, f);
  await b.top('switchback'); await b.top('breakthrough');
  assert.equal(new URL(f.calls[0].url).searchParams.get('level'), 'eq.switchback.2');
  assert.equal(new URL(f.calls[1].url).searchParams.get('level'), 'eq.breakthrough');
  await b.submit({ level: 'switchback', name: 'Kai', time: 20 });
  assert.equal(JSON.parse(f.calls[2].opts.body).level, 'switchback.2');
});

test('puzzles have online boards like stages: a puzzle time posts with its replay, so others can race and watch it', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const b = createBoard(CFG, f);
  const ghost = { v: 3, time: 2, f: Array.from({ length: 16 }, (_, i) => i / 10) };
  const r = await b.submit({ level: 'pz-undercroft', name: 'Kai', time: 31.5, ghost });
  assert.equal(r.ok, true);
  const body = JSON.parse(f.calls[0].opts.body);
  assert.equal(body.level, 'pz-undercroft'); assert.ok(body.ghost, 'the replay goes up with the time');
});

test('Practice levels post their replay like a stage, so others can race and watch it', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const b = createBoard(CFG, f);
  const ghost = { v: 3, time: 2, f: Array.from({ length: 16 }, (_, i) => i / 10) };
  assert.equal((await b.submit({ level: 'pz-grounded', name: 'Kai', time: 12, ghost })).ok, true);
  assert.ok(JSON.parse(f.calls[0].opts.body).ghost, 'practice replay posted');
});

test('Survival and Inkstorm boards rank the longest run, Cadence the highest score with the assist marked; none carries a replay', async () => {
  const cad = `cadence-${TRACKS[0].id}`;
  assert.equal(boardKind('sv-inkwell'), 'survive');
  assert.equal(boardKind(cad), 'score');
  assert.equal(boardKind('switchback'), 'time');
  const f = fakeFetch((url, opts) => opts.method === 'POST' ? { status: 201, body: null }
    : { status: 200, body: [{ id: 1, name: 'Kai', time: 523.4, medal: 'bronze', rank: 'S', combo: 80, gv: null }, { id: 2, name: 'Ash', time: 400, medal: null, rank: 'A', combo: 50, gv: null }] });
  const b = createBoard(CFG, f);
  assert.ok((await b.submit({ level: cad, name: 'Kai', score: 52340, rank: 'S', combo: 80, assist: true, ghost: { v: 1 } })).ok);
  const posted = JSON.parse(f.calls[0].opts.body);
  assert.equal(posted.time, 523.4); assert.equal(posted.medal, 'bronze'); assert.equal(posted.ghost, undefined);
  const top = await b.top(cad);
  assert.match(f.calls[1].url, /order=time\.desc/);
  assert.equal(top.rows[0].score, 52340); assert.equal(top.rows[0].assist, true); assert.equal(top.rows[1].assist, false); assert.equal(top.rows[0].hasGhost, false);
  assert.ok((await b.submit({ level: 'sv-inkwell', name: 'Kai', time: 95.5, combo: 31 })).ok);
  assert.equal(JSON.parse(f.calls[2].opts.body).time, 95.5);
  await b.top('sv-inkwell'); assert.match(f.calls[3].url, /order=time\.desc/);
  await b.top('switchback'); assert.match(f.calls[4].url, /order=time\.asc/);
});

test('when one name has the same time twice, the board shows the copy that carries a replay', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [
    { id: 1, name: 'Kai', time: 31.5, medal: 'gold', gv: null },
    { id: 2, name: 'Kai', time: 31.5, medal: 'gold', gv: 3 },
    { id: 3, name: 'Ro', time: 33, medal: null, gv: null }] }));
  const r = await createBoard(CFG, f).top('pz-undercroft');
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].id, 2); assert.equal(r.rows[0].hasGhost, true);
  assert.equal(r.rows[1].hasGhost, false);
});

test('old runs get their replay: your posted runs without one are re-posted with the replay saved for that time', async () => {
  const ghost = t => ({ v: 3, time: t, f: Array.from({ length: 16 }, (_, i) => i / 10) });
  const mine = [
    { level: 'pz-undercroft', time: 31.5, gv: null },   // no replay, and the saved one is this run: fill in
    { level: 'pz-ascent', time: 20, gv: 3 },            // already has one
    { level: 'pz-corkscrew', time: 40, gv: null },      // the saved replay is a different (faster, unposted) run: leave it
    { level: 'switchback.2', time: 25, gv: null },      // a stage too, by its board id
  ];
  const f = fakeFetch((url, o) => o.method === 'POST' ? { status: 201, body: null } : { status: 200, body: mine });
  const local = { 'pz-undercroft': { best: 31.5, g: ghost(31.5) }, 'pz-ascent': { best: 20, g: ghost(20) }, 'pz-corkscrew': { best: 38, g: ghost(38) }, 'switchback': { best: 25, g: ghost(25) }, 'pz-glass-house': { best: 50, g: ghost(50) } };
  const b = createBoard(CFG, f);
  const posted = await b.backfill('Kai', Object.keys(local), id => ({ time: local[id].best, medal: 'gold' }), id => local[id].g);
  const q = new URL(f.calls[0].url).searchParams;
  assert.equal(q.get('name'), 'eq.Kai'); assert.match(q.get('level'), /^in\.\(/);
  const bodies = f.calls.filter(c => c.opts.method === 'POST').map(c => JSON.parse(c.opts.body));
  assert.deepEqual(bodies.map(x => x.level).sort(), ['pz-undercroft', 'switchback.2']);
  for (const x of bodies) { assert.ok(x.ghost, 'with its replay'); assert.equal(x.name, 'Kai'); }
  assert.deepEqual(posted.sort(), ['pz-undercroft', 'switchback']);
  // nothing to fill: no posts
  const f2 = fakeFetch(() => ({ status: 200, body: [] }));
  assert.deepEqual(await createBoard(CFG, f2).backfill('Kai', ['pz-undercroft'], () => ({ time: 31.5 }), () => ghost(31.5)), []);
  assert.equal(f2.calls.filter(c => c.opts.method === 'POST').length, 0);
  assert.deepEqual(await createBoard(CFG, f2).backfill('', ['pz-undercroft'], () => null, () => null), [], 'no name: nothing');
});

test('top() keeps when each run was posted, and a re-posted copy keeps the first date', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [
    { id: 1, name: 'Kai', time: 20.5, created_at: '2026-12-10T09:00:00Z', gv: null },
    { id: 2, name: 'Kai', time: 20.5, created_at: '2026-12-15T09:00:00Z', gv: 1 },
    { id: 3, name: 'Mo', time: 21, created_at: '2026-12-01T00:00:00Z', gv: null }] }));
  const r = await createBoard(CFG, f).top('switchback');
  assert.match(new URL(f.calls[0].url).searchParams.get('select'), /created_at/);
  assert.deepEqual(r.rows.map(x => [x.name, x.id, x.at]), [['Kai', 2, '2026-12-10T09:00:00Z'], ['Mo', 3, '2026-12-01T00:00:00Z']]);
});

test('heldDays() counts whole days since a time was posted', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  assert.equal(heldDays('2026-12-21T01:00:00Z', now), 0);
  assert.equal(heldDays('2026-12-20T12:00:00Z', now), 1);
  assert.equal(heldDays('2026-12-09T13:00:00Z', now), 11);
  assert.equal(heldDays('2026-12-22T00:00:00Z', now), 0);   // a clock running behind never shows a negative count
  assert.equal(heldDays(undefined, now), null);
  assert.equal(heldDays('not a date', now), null);
});

test('heldLabel() words the count for the 1st place row', () => {
  assert.equal(heldLabel(0), 'held today');
  assert.equal(heldLabel(1), 'held 1 day');
  assert.equal(heldLabel(12), 'held 12 days');
  assert.equal(heldLabel(null), '');
});

test('rowActions(): every run with a replay can be raced, but the 1st place run cannot be watched', () => {
  const g = { hasGhost: true };
  assert.deepEqual(rowActions(0, g, 'time'), ['race']);
  assert.deepEqual(rowActions(1, g, 'time'), ['race', 'watch']);
  assert.deepEqual(rowActions(9, g, 'time'), ['race', 'watch']);
  assert.deepEqual(rowActions(1, { hasGhost: false }, 'time'), []);
  assert.deepEqual(rowActions(1, g, 'score'), []);
});

test('shareRun posts one row to room_runs with the parsed replay', async () => {
  const f = fakeFetch(() => ({ status: 201, body: null }));
  const r = await createBoard(CFG, f).shareRun({ room: 'abcde', name: ' Kai ', kind: 'style', level: 'switchback', time: 20.12345, ghost: ghostOf(20) });
  assert.deepEqual(r, { ok: true });
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].url, /\/rest\/v1\/room_runs$/); assert.equal(f.calls[0].opts.method, 'POST');
  const row = JSON.parse(f.calls[0].opts.body);
  assert.equal(row.room, 'ABCDE'); assert.equal(row.name, 'Kai'); assert.equal(row.kind, 'style'); assert.equal(row.level, 'switchback'); assert.equal(row.time, 20.123);
  assert.equal(row.ghost.v, 2); assert.equal(row.ghost.f.length, 40 * 7);
});

test('shareRun refuses a bad code, name, kind or replay without calling fetch; a second share of the same kind is fine', async () => {
  const f = fakeFetch(() => ({ status: 409, body: null }));
  const b = createBoard(CFG, f);
  for (const bad of [{ room: 'AB0O1' }, { name: '!!' }, { kind: 'slow' }, { ghost: null }, { time: 0 }]) {
    assert.equal((await b.shareRun({ room: 'ABCDE', name: 'Kai', kind: 'fast', level: 'switchback', time: 20, ghost: ghostOf(20), ...bad })).ok, false);
  }
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await b.shareRun({ room: 'ABCDE', name: 'Kai', kind: 'fast', level: 'switchback', time: 20, ghost: ghostOf(20) }), { ok: true }, 'already shared (a re-send) counts as done');
});

test('roomRuns reads only that room and drops malformed replays', async () => {
  const f = fakeFetch(() => ({ status: 200, body: [
    { name: 'Kai', kind: 'fast', level: 'switchback', time: 20, ghost: ghostOf(20) },
    { name: 'Bo', kind: 'style', level: 'switchback', time: 22, ghost: { v: 9 } },
  ] }));
  const r = await createBoard(CFG, f).roomRuns('abcde');
  assert.equal(r.ok, true); assert.equal(r.runs.length, 1); assert.equal(r.runs[0].name, 'Kai'); assert.equal(r.runs[0].ghost.n, 40);
  const u = new URL(f.calls[0].url);
  assert.equal(u.pathname, '/rest/v1/room_runs'); assert.equal(u.searchParams.get('room'), 'eq.ABCDE'); assert.equal(f.calls[0].opts.method || 'GET', 'GET');
  assert.equal((await createBoard(CFG, f).roomRuns('nope!')).ok, false);
});
