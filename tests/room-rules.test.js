import test from 'node:test';
import assert from 'node:assert/strict';
import { CODE_CHARS, makeCode, isCode, ROOM, RULES, buildReel, podium, styleWinners, randomStage } from '../src/room/rules.js';

// a fixed list of "random" numbers, repeating
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('codes are 5 unambiguous characters', () => {
  const c = makeCode(() => 0.5);
  assert.match(c, /^[A-HJKMNP-Z2-9]{5}$/);
  assert.ok(isCode(c.toLowerCase()));
  assert.ok(!isCode('AB0O1')); assert.ok(!isCode('ABCD')); assert.ok(!isCode(null)); assert.ok(!isCode('ABCDEF'));
  for (const ch of '01ILO') assert.ok(!CODE_CHARS.includes(ch));
});

test('the room limits and the rules text', () => {
  assert.equal(ROOM.max, 8); assert.deepEqual(ROOM.raceMins, [5, 10, 15]); assert.equal(ROOM.raceDefault, 10);
  assert.equal(ROOM.voteMs, 30000); assert.equal(ROOM.rulesMs, 5000); assert.equal(ROOM.finishUpMs, 300000);
  assert.deepEqual(RULES, ['Your fastest time is submitted automatically', 'Try to make a stylish, creative run']);
});

test('the reel gives each voted stage slots by votes and lands on a slot of the winner', () => {
  for (let k = 0; k < 50; k++) {
    const r = buildReel({ a: 's1', b: 's1', c: 's2' }, Math.random);
    assert.equal(r.slots.length, 40);
    assert.ok(r.slots.filter(s => s === 's1').length > r.slots.filter(s => s === 's2').length);
    assert.ok(r.slots.includes('s2'), 'every voted stage has a slot');
    assert.equal(r.slots[r.land], r.winner); assert.ok(r.land >= 30 && r.land <= 37);
    assert.equal(r.quick, false); assert.ok(['s1', 's2'].includes(r.winner));
  }
  // many stages with one vote each still fit 40 slots
  const many = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`p${i}`, `s${i}`]));
  const r = buildReel(many, seq(0.3, 0.7, 0.1));
  assert.equal(r.slots.length, 40); for (let i = 0; i < 8; i++) assert.ok(r.slots.includes(`s${i}`));
});

test('the winner is drawn by vote weight', () => {
  let s1 = 0;
  for (let k = 0; k < 2000; k++) if (buildReel({ a: 's1', b: 's1', c: 's1', d: 's2' }, Math.random).winner === 's1') s1++;
  assert.ok(s1 > 1350 && s1 < 1650, `about 3 in 4, got ${s1}`);
});

test('a unanimous vote is a quick spin straight to that stage', () => {
  const r = buildReel({ a: 's3', b: 's3' }, Math.random);
  assert.equal(r.quick, true); assert.equal(r.winner, 's3'); assert.equal(r.slots[r.land], 's3');
});

test('podium: fastest first, ties share a place, DNF last', () => {
  assert.deepEqual(podium([{ name: 'a', time: 9 }, { name: 'b', time: null }, { name: 'c', time: 8 }, { name: 'd', time: 9 }]).map(e => [e.name, e.place, e.dnf]),
    [['c', 1, false], ['a', 2, false], ['d', 2, false], ['b', null, true]]);
  assert.deepEqual(podium([]), []);
});

test('style vote: own votes ignored, only 1st named unless tied', () => {
  assert.deepEqual(styleWinners({ a: 'b', b: 'b', c: 'b', d: 'a' }, ['a', 'b', 'c', 'd']).winners, ['b']);
  assert.deepEqual(styleWinners({ a: 'b', b: 'a' }, ['a', 'b']).winners, ['a', 'b']);
  assert.deepEqual(styleWinners({}, ['a', 'b']).winners, []);
  assert.deepEqual(styleWinners({ a: 'zz', b: 'a' }, ['a', 'b']).winners, ['a'], 'a vote for someone not playing is dropped');
  assert.deepEqual(styleWinners({ a: 'b', c: 'b' }, ['a', 'b', 'c']).tally, [{ name: 'b', votes: 2 }, { name: 'a', votes: 0 }, { name: 'c', votes: 0 }]);
});

test('a random stage comes from the list', () => {
  assert.equal(randomStage(['x', 'y', 'z'], () => 0.99), 'z'); assert.equal(randomStage(['x', 'y', 'z'], () => 0), 'x');
});

test('the runs a player shares are the ones the room counted: the fastest the host has, and the style pick', async () => {
  const { pickShared } = await import('../src/room/rules.js');
  const runs = [{ time: 12 }, { time: 10.5 }, { time: 11 }];
  // the host only got the 11.0 before the clock ran out: share that one, not the faster 10.5 it never saw
  assert.deepEqual(pickShared(runs, { fast: 11, styleTime: 11, auto: true }), { fast: runs[2], style: runs[2] });
  assert.deepEqual(pickShared(runs, { fast: 10.5, styleTime: 12 }), { fast: runs[1], style: runs[0] });
  assert.deepEqual(pickShared(runs, null), { fast: runs[1], style: runs[1] }, 'no lock: the fastest for both');
  assert.equal(pickShared([], null), null);
});

test('a clip has a wall-clock ceiling, so a hidden or frozen screen cannot hold up the show', async () => {
  const { clipCeilingMs } = await import('../src/room/rules.js');
  assert.equal(clipCeilingMs(10), 11500); assert.equal(clipCeilingMs(0), 1500);
});

test('the vote lists every stage and puzzle, numbered as the menu numbers them', async () => {
  const { roomStages } = await import('../src/room/rules.js');
  const levels = [{ id: 'a', name: 'A', tutorial: true }, { id: 'b', name: 'B', tutorial: true }, { id: 'c', name: 'C' }, { id: 'd', name: 'D' }, { id: 'r', name: 'R', race: true }];
  const puzzles = [{ id: 'p0', name: 'Q', puzzle: { practice: true } }, { id: 'p1', name: 'X', puzzle: {} }, { id: 'p2', name: 'Y', puzzle: {} }];
  assert.deepEqual(roomStages(levels, puzzles).map(s => s.label), ['T1 · A', 'T2 · B', '1 · C', '2 · D', 'R', 'Pr1 · Q', 'P1 · X', 'P2 · Y']);
  assert.deepEqual(roomStages(levels, puzzles).map(s => s.id), ['a', 'b', 'c', 'd', 'r', 'p0', 'p1', 'p2']);
});
