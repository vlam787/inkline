import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, usesLeft } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';
import { PUZZLES, MOVE_NAMES } from '../src/sim/puzzles.js';
import { LEVELS } from '../src/sim/levels.js';
import { runRoute } from './helpers/bot.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const flat = rules => ({
  id: 'pz', name: 'P', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '',
  blocks: [{ id: 'f', kind: 'solid', min: [-50, -1, -60], max: [50, 0, 50] }],
  enemies: [{ type: 'blot', pos: [30, HY, 30] }], anchors: [],
  gate: { min: [-1.5, 0, -40.6], max: [1.5, 3.5, -39.4] },
  medals: { bronze: 90, silver: 60, gold: 45, ace: 35 },
  puzzle: { rules, intro: 'test' },
});
const steps = (w, secs, i = inp()) => { const out = []; for (let k = 0; k < Math.round(secs / h); k++) out.push(...stepWorld(w, i, h)); return out; };
const has = (evs, t) => evs.some(e => e.type === t);

test('a move a puzzle forbids does nothing, and says so', () => {
  const w = createWorld(flat({ dash: 0 }));
  steps(w, h, inp({ move: { x: 0, z: -1 } }));
  const evs = steps(w, h, inp({ move: { x: 0, z: -1 }, dashPressed: true }));
  assert.equal(has(evs, 'dash'), false);
  const f = evs.find(e => e.type === 'forbidden');
  assert.ok(f && f.move === 'dash');
  assert.equal(w.player.ink, 3, 'no Ink spent');
});

test('a limited move works until its uses run out; only real uses count', () => {
  const w = createWorld(flat({ jump: 2 }));
  steps(w, h, inp({ move: { x: 0, z: -1 } }));
  assert.equal(usesLeft(w, 'jump'), 2);
  assert.ok(has(steps(w, h, inp({ jumpPressed: true })), 'jump'));
  steps(w, 0.05, inp({ jumpPressed: true }));            // pressing again mid-air: an air jump counts as a jump too
  const left = usesLeft(w, 'jump');
  steps(w, 2);                                            // land
  if (left > 0) { steps(w, h, inp({ jumpPressed: true })); steps(w, 2); }
  assert.equal(usesLeft(w, 'jump'), 0);
  const evs = steps(w, h, inp({ jumpPressed: true }));
  assert.equal(has(evs, 'jump'), false, 'out of jumps');
  assert.ok(has(evs, 'forbidden'));
  assert.equal(usesLeft(w, 'dash'), Infinity, 'moves with no rule are unlimited');
});

test('in a puzzle the gate is open from the start: reaching it is the goal', () => {
  const w = createWorld(flat({ dash: 0 }));
  assert.equal(w.gateOpen, true);
  w.player.body.pos = { x: 0, y: HY, z: -38 };
  steps(w, 1.5, inp({ move: { x: 0, z: -1 } }));
  assert.equal(w.state, 'finished');
});

test('ordinary stages have no limits', () => {
  const l = structuredClone(LEVELS[0]), w = createWorld(l);
  for (const m of MOVE_NAMES) assert.equal(usesLeft(w, m), Infinity);
});

test('every puzzle explains itself and sets at least one rule', () => {
  assert.ok(PUZZLES.length >= 6);
  const ids = new Set([...LEVELS.map(l => l.id)]);
  for (const p of PUZZLES) {
    assert.ok(!ids.has(p.id), `${p.id} clashes with a stage id`); ids.add(p.id);
    assert.ok(p.puzzle.intro.length > 20, p.id);
    assert.ok(Object.keys(p.puzzle.rules).length >= 1, p.id);
    for (const k of Object.keys(p.puzzle.rules)) assert.ok(MOVE_NAMES.includes(k), `${p.id}: ${k}`);
  }
});

for (const p of PUZZLES) {
  test(`puzzle ${p.id} can be solved within its rules`, () => {
    const l = structuredClone(p), r = runRoute(l, l.route, { debug: true, maxTime: 60 });
    assert.ok(r.finished, r.log.slice(-12).join('\n'));
    console.log(`  ${p.id}: bot ${r.time.toFixed(2)} s`);
  });
}

// the counts are tight: with one use fewer of any limited move, the route no longer reaches the gate
for (const p of PUZZLES) for (const [move, n] of Object.entries(p.puzzle.rules)) {
  if (n <= 0) continue;
  test(`puzzle ${p.id}: one ${move} fewer and it cannot be done`, () => {
    const l = structuredClone(p); l.puzzle.rules[move] = n - 1;
    assert.equal(runRoute(l, l.route, { maxTime: 30 }).finished, false);
  });
}

test('a puzzle shows Ink with its other resources (left panel), so the crosshair ring can go', async () => {
  const { puzzleBars, hidesInkRing } = await import('../src/puzzlebars.js');
  const { createWorld } = await import('../src/sim/world.js');
  const { PUZZLES } = await import('../src/sim/puzzles.js');
  const p = PUZZLES.find(x => x.id === 'pz-downpour'), w = createWorld(p);
  const rows = puzzleBars(w);
  const ink = rows.at(-1);
  assert.equal(ink.id, 'ink'); assert.equal(ink.left, p.startInk); assert.equal(ink.text, `${p.startInk}/3`);
  assert.ok(rows.some(r => r.id === 'slam'));
  w.player.ink = 0; assert.equal(puzzleBars(w).at(-1).off, true);
  assert.equal(hidesInkRing(w.level), true);
  assert.equal(hidesInkRing({ id: 'stage' }), false, 'stages keep the ring');
});
