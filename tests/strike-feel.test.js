import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { createPlayer, updatePlayer } from '../src/sim/player.js';
import { canStrike } from '../src/sim/enemies.js';
import { aimFor } from '../src/settings.js';

// Aim assist helps you find a target; it must not let you strike from further away, and a strike must
// never throw you back the way you came.
const h = 1 / 120, HY = TUNE.bodyHalf.y;
const floor = { min: [-200, -1, -200], max: [200, 0, 200], kind: 'solid', id: 'floor' };
const inp = (o = {}) => ({ move: { x: 0, z: -1 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const blot = (x, y, z) => ({ id: 'b', type: 'blot', pos: { x, y, z }, alive: true });
const toward = (from, to) => { const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };

/** run along -z at `speed`, then strike `e` while looking straight at it; returns the player after the kill */
function strikeWhileRunning(e, { speed = 20, level = 'high' } = {}) {
  const ctx = { blocks: [floor], enemies: [e], anchors: [], canStrike, aim: aimFor(level) };
  const p = createPlayer([0, HY, 0], 1);
  p.body.vel = { x: 0, y: 0, z: -speed }; p.body.onGround = true;
  let killed = false;
  for (let i = 0; i < 60 && !killed; i++) {
    const evs = updatePlayer(p, inp({ strikePressed: i === 0, forward: toward(p.body.pos, e.pos), move: { x: 0, z: -1 } }), ctx, h);
    if (evs.some(x => x.type === 'kill')) killed = true;
  }
  return { p, killed };
}

test('every aim-assist level strikes from the same distance: assist only widens the aim', () => {
  for (const level of ['off', 'low', 'normal', 'high']) assert.equal(aimFor(level).range, TUNE.strikeRange, level);
  assert.ok(aimFor('high').coneDeg > aimFor('off').coneDeg);
});

test('striking an enemy you have just run past keeps you going forward, at speed', () => {
  // it is off to the side and behind: you turn to it and strike
  const { p, killed } = strikeWhileRunning(blot(2, HY, 2));
  assert.ok(killed, 'struck it');
  const v = p.body.vel, hs = Math.hypot(v.x, v.z);
  assert.ok(v.z < 0, `still heading forward (vel z ${v.z.toFixed(1)})`);
  assert.ok(-v.z / hs > 0.7, `not swung round sideways (vel ${v.x.toFixed(1)}, ${v.z.toFixed(1)})`);
  assert.ok(hs >= 15, `kept most of the speed (${hs.toFixed(1)} m/s)`);
});

test('striking one right behind you does not turn you round either', () => {
  const { p, killed } = strikeWhileRunning(blot(-0.8, HY, 3));
  assert.ok(killed);
  assert.ok(p.body.vel.z < -15, `vel z ${p.body.vel.z.toFixed(1)}`);
});

test('a kill at a corner still turns you round it', () => {
  const { p, killed } = strikeWhileRunning(blot(-6, HY, -1));
  assert.ok(killed);
  assert.ok(p.body.vel.x < -10, `turned the corner (vel x ${p.body.vel.x.toFixed(1)})`);
});

test('striking one ahead and to the side still carries you toward it (cornering through kills)', () => {
  const { p, killed } = strikeWhileRunning(blot(-5, HY, -7));
  assert.ok(killed);
  assert.ok(p.body.vel.x < -3, `turned toward it (vel x ${p.body.vel.x.toFixed(1)})`);
  assert.ok(p.body.vel.z < 0);
});

test('standing still, a strike still sends you along the line of the strike', () => {
  const { p, killed } = strikeWhileRunning(blot(0, HY, 6), { speed: 0 });
  assert.ok(killed);
  assert.ok(p.body.vel.z > 0, 'went toward the target behind the start line');
});
