import test from 'node:test';
import assert from 'node:assert/strict';
import { starGoals, coinGoals, unpaidGoals, payGoals } from '../src/goals.js';
import { PUZZLES } from '../src/sim/puzzles.js';
import { LEVELS } from '../src/sim/levels.js';
import { TRACKS } from '../src/tracks.js';
import { createBoard } from '../src/online.js';

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), get length() { return m.size; }, key: i => [...m.keys()][i] ?? null }; };
const wallet = () => ({ coins: 0, stars: 0, boxes: [], streak: 0, lastClaim: null });
const L0 = LEVELS[0], L1 = LEVELS[1], T0 = TRACKS[0], T1 = TRACKS[1];
const saves = () => mem({
  [`inkline.best.${L0.id}`]: JSON.stringify({ time: L0.medals.ace - 0.5, medal: 'ace' }),
  [`inkline.best.${L1.id}`]: JSON.stringify({ time: L1.medals.gold, medal: 'gold' }),
  [`inkline.cadence.${T0.id}`]: JSON.stringify({ score: 90000, acc: 0.95, grade: 'S', assist: false }),
  [`inkline.cadence.${T1.id}`]: JSON.stringify({ score: 95000, acc: 0.97, grade: 'S', assist: true }),
});

test('there are 51 star goals in all: an Ace on each of 22 stages and an S on each of 29 songs', () => {
  assert.equal(LEVELS.filter(l => l.medals).length, 22); assert.equal(TRACKS.filter(t => !t.room).length, 29, 'room music has no S rank');
});

test('the goals met in the saves: Aces (by time, even if the saved medal is older) and S ranks with Assist off', () => {
  const s = saves();
  s.setItem(`inkline.best.${LEVELS[2].id}`, JSON.stringify({ time: LEVELS[2].medals.ace, medal: 'gold' }));   // ace time, older medal saved
  const ids = starGoals(s).map(g => g.id).sort();
  assert.deepEqual(ids, [`ace:${L0.id}`, `ace:${LEVELS[2].id}`, `srank:${T0.id}`].sort());
  const g = starGoals(s).find(x => x.id === `ace:${L0.id}`);
  assert.equal(g.stars, 1); assert.match(g.label, /^Ace on /);
});

test('an S saved without the assist field (from before Assist existed) counts; a grade worked out from accuracy counts too', () => {
  const s = mem({ [`inkline.cadence.${T0.id}`]: JSON.stringify({ score: 1, acc: 0.95 }) });
  assert.deepEqual(starGoals(s).map(g => g.id), [`srank:${T0.id}`]);
});

test('coins once each: a first clear 40, medals worth 20/30/50/80 in all (each step up pays the difference), a puzzle clear 60 (Practice 20)', () => {
  const P = PUZZLES.find(p => !p.puzzle.practice), Q = PUZZLES.find(p => p.puzzle.practice);
  const s = mem({
    [`inkline.best.${L1.id}`]: JSON.stringify({ time: L1.medals.silver, medal: 'silver' }),
    [`inkline.best.${P.id}`]: JSON.stringify({ time: 30, medal: null }),
    [`inkline.best.${Q.id}`]: JSON.stringify({ time: 30, medal: null }),
  });
  const g = Object.fromEntries(coinGoals(s).map(x => [x.id, x.coins]));
  assert.deepEqual(g, { [`clear:${L1.id}`]: 40, [`medal:${L1.id}:bronze`]: 20, [`medal:${L1.id}:silver`]: 10, [`pclear:${P.id}`]: 60, [`pclear:${Q.id}`]: 20 });
  const ace = coinGoals(saves()).filter(x => x.id.startsWith('medal:' + L0.id));
  assert.equal(ace.reduce((n, x) => n + x.coins, 0), 80, 'an Ace is worth 80 in medal coins, not 20 + 30 + 50 + 80');
});

test('stepping up from Gold to Ace later pays only the difference, 30', () => {
  const s = mem({ [`inkline.best.${L1.id}`]: JSON.stringify({ time: L1.medals.gold, medal: 'gold' }) });
  const w = { ...wallet(), paid: unpaidGoals(wallet(), s).map(g => g.id) };   // Gold already paid
  s.setItem(`inkline.best.${L1.id}`, JSON.stringify({ time: L1.medals.ace, medal: 'ace' }));
  const coinsLeft = unpaidGoals(w, s).filter(g => g.coins).reduce((n, g) => n + g.coins, 0);
  assert.equal(coinsLeft, 30);
});

test('paid goals are not offered again; unpaid covers stars and coins', () => {
  const w = { ...wallet(), paid: [`ace:${L0.id}`] };
  const ids = unpaidGoals(w, saves()).map(g => g.id);
  assert.ok(!ids.includes(`ace:${L0.id}`)); assert.ok(ids.includes(`srank:${T0.id}`)); assert.ok(ids.includes(`clear:${L0.id}`));
});

test('paying adds coins as well as stars', async () => {
  const w = wallet(), goals = unpaidGoals(w, saves());
  const r = await payGoals(w, goals, { board: null, name: '' });
  const coins = goals.reduce((n, g) => n + (g.coins || 0), 0);
  assert.equal(r.coins, coins); assert.equal(w.coins, coins); assert.equal(coins, 40 + 80 + 40 + 50);
});

test('paying with a name: the server says which are new; only those pay stars, all are marked paid', async () => {
  const w = wallet(), goals = unpaidGoals(w, saves()).filter(g => g.stars);
  const board = { enabled: true, async claimMany(name, ids) { return { ok: true, fresh: ids.filter(id => id.startsWith('ace:')) }; } };
  const r = await payGoals(w, goals, { board, name: 'Old Hand' });
  assert.equal(r.ok, true); assert.equal(r.stars, 1); assert.equal(w.stars, 1);
  assert.deepEqual(r.paid.map(g => g.id), [`ace:${L0.id}`]);
  assert.deepEqual([...w.paid].sort(), goals.map(g => g.id).sort());
});

test('offline: nothing paid or marked, so it asks again', async () => {
  const w = wallet(), board = { enabled: true, async claimMany() { return { ok: false }; } };
  const r = await payGoals(w, unpaidGoals(w, saves()), { board, name: 'Old Hand' });
  assert.equal(r.ok, false); assert.equal(w.stars, 0); assert.equal(w.paid, undefined);
});

test('no name, or a tester: paid on this browser alone', async () => {
  let asked = 0; const board = { enabled: true, async claimMany() { asked++; return { ok: true, fresh: [] }; } };
  const w = wallet(); assert.equal((await payGoals(w, unpaidGoals(w, saves()), { board, name: '' })).stars, 2);
  const v = wallet(); assert.equal((await payGoals(v, unpaidGoals(v, saves()), { board, name: 'X', local: true })).stars, 2);
  assert.equal(asked, 0);
});

test('claimMany posts every name at once and reads back only the rows that were new', async () => {
  const calls = [];
  const fetchImpl = async (url, opt = {}) => { calls.push({ url: String(url), opt }); return { ok: true, status: 201, json: async () => [{ name: 'Old Hand', reward: 'ace:a' }] }; };
  const b = createBoard({ supabaseUrl: 'https://x.supabase.co', supabaseKey: 'k' }, fetchImpl);
  const r = await b.claimMany('Old Hand', ['ace:a', 'ace:b']);
  assert.deepEqual(r, { ok: true, fresh: ['ace:a'] });
  assert.match(calls[0].url, /\/rest\/v1\/claims\?on_conflict=name%2Creward$/);
  assert.match(calls[0].opt.headers.Prefer, /resolution=ignore-duplicates/); assert.match(calls[0].opt.headers.Prefer, /return=representation/);
  assert.deepEqual(JSON.parse(calls[0].opt.body), [{ name: 'Old Hand', reward: 'ace:a' }, { name: 'Old Hand', reward: 'ace:b' }]);
});

test('a level\'s own rewards can be picked out to pay on its results screen: its clear, medals, star, or a puzzle clear', async () => {
  const { goalsFor } = await import('../src/goals.js');
  const G = ['clear:a', 'medal:a:bronze', 'medal:a:gold', 'ace:a', 'clear:ab', 'medal:b:ace', 'pclear:p1', 'srank:a'].map(id => ({ id }));
  assert.deepEqual(goalsFor(G, 'a').map(g => g.id), ['clear:a', 'medal:a:bronze', 'medal:a:gold', 'ace:a']);
  assert.deepEqual(goalsFor(G, 'p1').map(g => g.id), ['pclear:p1']);
});
