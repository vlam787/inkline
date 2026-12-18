import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { createPlayer, updatePlayer } from '../src/sim/player.js';
import { killableBy, canStrike } from '../src/sim/enemies.js';

// The Carapace: an armoured dome only a stomp (landing on its crown) or a Slam can kill.
const h = 1 / 120, HY = TUNE.bodyHalf.y;
const floor = { min: [-100, -1, -100], max: [100, 0, 100], kind: 'solid', id: 'floor' };
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const shell = (x, z) => ({ id: 'c', type: 'carapace', pos: { x, y: HY, z }, alive: true });
const ctxOf = enemies => ({ blocks: [floor], enemies, anchors: [], canStrike });
function run(p, ctx, secs, first = {}, hold = {}) {
  const out = [];
  for (let i = 0; i < Math.round(secs / h); i++) for (const e of updatePlayer(p, inp({ ...hold, ...(i === 0 ? first : {}) }), ctx, h)) out.push(e);
  return out;
}
const has = (evs, type) => evs.some(e => e.type === type);

test('only a stomp or a Slam kills a Carapace', () => {
  const c = shell(0, 0);
  for (const via of ['stomp', 'slam']) assert.equal(killableBy(c, via), true, via);
  for (const via of ['strike', 'dash', 'pierce', 'deflect']) assert.equal(killableBy(c, via), false, via);
});

test('landing on its crown kills it, costs no Ink, gives one, and bounces you up', () => {
  const c = shell(0, -6.3), ctx = ctxOf([c]), p = createPlayer([0, HY, 0], 0);
  run(p, ctx, 0.1);
  // run at it and jump, landing on top
  const evs = run(p, ctx, 0.9, { jumpPressed: true }, { move: { x: 0, z: -1 }, jumpHeld: true });
  assert.equal(c.alive, false, 'stomped');
  const k = evs.find(e => e.type === 'kill'); assert.equal(k?.via, 'stomp');
  assert.ok(has(evs, 'stomp'));
  assert.equal(p.ink, 1, 'a kill gives Ink; the stomp itself costs none');
});

test('the stomp bounces you back into the air', () => {
  const c = shell(0, 0), ctx = ctxOf([c]), p = createPlayer([0, HY + 2.2, 0], 0);
  let vyAfter = null;
  for (let i = 0; i < 120 && c.alive; i++) updatePlayer(p, inp(), ctx, h);
  vyAfter = p.body.vel.y;
  assert.equal(c.alive, false);
  assert.ok(vyAfter >= TUNE.stompBounce * 0.9, `bounce ${vyAfter.toFixed(1)}`);
});

test('a strike at it bounces off and it lives', () => {
  const c = shell(0, -6), ctx = ctxOf([c]), p = createPlayer([0, HY, 0], 1);
  run(p, ctx, 0.1);
  const evs = run(p, ctx, 0.8, { strikePressed: true });
  assert.equal(c.alive, true);
  assert.ok(has(evs, 'blocked'), 'bounced');
  assert.equal(p.ink, 1, 'no Ink spent trying to punch through');
});

test('a Dash into it bounces off too', () => {
  const c = shell(0, -3), ctx = ctxOf([c]), p = createPlayer([0, HY, 0], 1);
  run(p, ctx, 0.1);
  const evs = run(p, ctx, 0.15, { dashPressed: true }, { move: { x: 0, z: -1 } });
  assert.equal(c.alive, true);
  assert.ok(has(evs, 'blocked'), 'bounced');
  assert.ok(p.body.pos.z > -3, `stopped short of it (z ${p.body.pos.z.toFixed(1)})`);
});

test('a Slam beside it kills it', () => {
  const c = shell(1.5, 0), ctx = ctxOf([c]), p = createPlayer([0, HY + 4, 0], 1);
  run(p, ctx, 1.5, { slamPressed: true });
  assert.equal(c.alive, false);
});
