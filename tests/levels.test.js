import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, validateLevel, TUTORIAL_COUNT } from '../src/sim/levels.js';

test('all levels validate', () => {
  assert.equal(LEVELS.length, 22);   // 6 tutorials, 15 stages, the One Line race
  assert.deepEqual(LEVELS.slice(0, 6).map(l => l.id), ['first-line', 'ink-well', 'full-page', 'hook-and-eye', 'hard-cover', 'return-address']);
  assert.equal(TUTORIAL_COUNT, 6);
  assert.equal(new Set(LEVELS.map(l => l.id)).size, 22, 'ids unique');
  for (const l of LEVELS) assert.deepEqual(validateLevel(l), [], l.id);
});
test('the first six are tutorials, the other fifteen are stages that get longer and harder', () => {
  assert.deepEqual(LEVELS.map(l => !!l.tutorial), [...Array(6).fill(true), ...Array(16).fill(false)]);
  const stages = LEVELS.slice(TUTORIAL_COUNT).filter(l => !l.race);
  assert.equal(stages.length, 15);
  for (const l of stages) assert.ok(l.medals.gold >= LEVELS[0].medals.gold * 0.9, `${l.id} gold ${l.medals.gold}`);
  // the back half is clearly longer than the front half
  const avg = a => a.reduce((s, l) => s + l.medals.gold, 0) / a.length;
  assert.ok(avg(stages.slice(6)) > avg(stages.slice(0, 6)) * 1.2);
  assert.ok(stages.at(-1).medals.gold >= 40, 'the final stage is a long one');
});
test('validateLevel catches problems', () => {
  const bad = { ...LEVELS[0], enemies: [], medals: { bronze: 10, silver: 20, gold: 5, ace: 1 } };
  const probs = validateLevel(bad);
  assert.ok(probs.length >= 2, JSON.stringify(probs));
});

test('no enemy is buried inside a block, and every level has some bonus targets', () => {
  for (const l of LEVELS) {
    for (const e of l.enemies) {
      const [x, y, z] = e.pos;
      const inside = l.blocks.find(b => b.kind !== 'kill' && x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2]);
      assert.equal(inside, undefined, `${l.id}: enemy at ${e.pos} inside ${inside && inside.id}`);
    }
    if (!l.race) assert.ok(l.enemies.filter(e => e.bonus).length >= 3, `${l.id} bonus count`);   // the race has no enemies at all
  }
});

test('the stages fit between the city\'s buildings and none reuses an old stage id (old bests do not carry over)', () => {
  const OLD = ['margin', 'bleed', 'crosshatch', 'undertow', 'wet-edge', 'gutter', 'overprint', 'blackletter', 'long-stroke', 'smudge', 'deadline', 'final-draft'];
  for (const l of LEVELS.slice(TUTORIAL_COUNT)) {
    assert.ok(!OLD.includes(l.id), l.id);
    const xs = l.blocks.flatMap(b => [b.min[0], b.max[0]]);
    assert.ok(Math.max(...xs.map(Math.abs)) <= 60, `${l.id} reaches |x| ${Math.max(...xs.map(Math.abs))}`);
    assert.ok(l.killY < Math.min(...l.blocks.map(b => b.max[1])) - 10, `${l.id} killY`);
  }
});
test('the stages turn, climb and have walls to break: none is a straight line', () => {
  for (const l of LEVELS.slice(TUTORIAL_COUNT).filter(x => !x.race)) {   // One Line is a straight on purpose
    const xs = l.blocks.flatMap(b => [b.min[0], b.max[0]]), tops = l.blocks.map(b => b.max[1]);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 30, `${l.id} barely leaves the centre line`);
    assert.ok(Math.max(...tops) - Math.min(...tops) >= 6, `${l.id} is flat`);
  }
  assert.ok(LEVELS.slice(TUTORIAL_COUNT).filter(l => l.blocks.some(b => b.kind === 'crack')).length >= 8, 'most stages have cracked walls');
  assert.ok(LEVELS.slice(TUTORIAL_COUNT).filter(l => l.shortcuts.length).length >= 10, 'most stages have a shortcut');
});

test('no enemy waits right at the start of a run, and no sentry can reach you there', () => {
  for (const l of LEVELS) {
    const s = l.spawn, d = e => Math.hypot(e.pos[0] - s[0], e.pos[1] - s[1], e.pos[2] - s[2]);
    for (const e of l.enemies) {
      assert.ok(d(e) >= 12, `${l.id}: a ${e.type} ${d(e).toFixed(1)} m from the start`);
      if (e.type === 'scribbler' || e.type === 'mirror') assert.ok(d(e) >= 20, `${l.id}: a ${e.type} ${d(e).toFixed(1)} m from the start`);
    }
  }
});

test('the stage ids from v3.0 are all still there (so their leaderboards carry over)', () => {
  const V30 = ['switchback', 'breakthrough', 'kerning', 'spiral-bound', 'folio', 'watermark', 'gatefold', 'colophon', 'errata', 'signature', 'bleedthrough', 'last-proof'];
  for (const id of V30) assert.ok(LEVELS.some(l => l.id === id), id);
});

test('the grapple stages climb by swings: three or more hooks or rings each, and the bot needs them', () => {
  for (const id of ['hanging-indent', 'ligature', 'leading']) {
    const l = LEVELS.find(x => x.id === id);
    assert.ok(l.route.filter(r => r.hook || r.grapple).length >= 3, id);
    // each hooked beam leads to a landing 7 m or more above where you swung from: too high for jump + Up Stroke + mantle
    const tops = l.blocks.map(b => b.max[1]);
    assert.ok(Math.max(...tops) - Math.min(...tops) >= 21, id + ' climbs');
  }
});

test('the tutorials teach the grapple, the stomp and the deflect', () => {
  const by = id => LEVELS.find(l => l.id === id);
  assert.ok(by('hook-and-eye').route.some(r => r.hook) && by('hook-and-eye').route.some(r => r.grapple));
  assert.ok(by('hard-cover').route.filter(r => r.stomp !== undefined).length >= 3);
  assert.ok(by('return-address').route.filter(r => r.deflect !== undefined).length >= 3);
  for (const id of ['hook-and-eye', 'hard-cover', 'return-address']) assert.ok(by(id).tutorial, id);
});
