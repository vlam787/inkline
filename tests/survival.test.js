import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, restart, usesLeft } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';
import { ARENAS, SURV, waveAt } from '../src/sim/survival.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, grappleHeld: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const steps = (w, secs, i = inp()) => { const out = []; for (let k = 0; k < Math.round(secs / h); k++) { out.push(...stepWorld(w, i, h)); if (w.state !== 'running') break; } return out; };
const has = (evs, t) => evs.some(e => e.type === t);
const arena = () => createWorld(structuredClone(ARENAS[0]));
const start = w => steps(w, h, inp({ move: { x: 0.05, z: 0 } }));
const awake = (w, type) => w.enemies.filter(e => e.alive && (!type || e.type === type));
/** keep every enemy asleep and out of the way, so a test can look at one thing */
const calm = w => { for (const e of w.enemies) { e.alive = false; } w.surv.noSpawn = true; };

test('no strikes and no deflects in survival; everything else works', () => {
  const w = arena(); start(w);
  assert.equal(usesLeft(w, 'strike'), 0); assert.equal(usesLeft(w, 'deflect'), 0);
  assert.equal(usesLeft(w, 'dash'), Infinity); assert.equal(usesLeft(w, 'jump'), Infinity);
  assert.ok(has(steps(w, h, inp({ strikePressed: true })), 'forbidden'));
});

test('the swarm wakes in waves that grow, and spitters join later', () => {
  assert.ok(waveAt(0).mite >= 2 && waveAt(0).spitter === 0);
  assert.ok(waveAt(60).mite > waveAt(10).mite);
  assert.ok(waveAt(40).spitter >= 1);
  const w = arena(); start(w);
  assert.equal(awake(w, 'mite').length, waveAt(0).mite);
});

test('mites close in on you', () => {
  const w = arena(); start(w);
  const p = w.player.body.pos, d = () => Math.min(...awake(w, 'mite').map(e => Math.hypot(e.pos.x - p.x, e.pos.z - p.z)));
  const d0 = d(); steps(w, 1);
  assert.ok(d() < d0 - 3, `${d0} -> ${d()}`);
});

test('touching one side-on is the end of the run', () => {
  const w = arena(); start(w); calm(w);
  const m = w.enemies.find(e => e.type === 'mite'); m.alive = true; m.stun = 0;
  const p = w.player.body.pos; m.pos = { x: p.x + 0.5, y: p.y, z: p.z }; m.base = { ...m.pos };
  const evs = steps(w, 0.05);
  assert.ok(has(evs, 'caught')); assert.equal(w.state, 'dead');
});

test('landing on one bounces you high; it lives, dazed. A Slam onto one bounces you higher', () => {
  for (const slam of [false, true]) {
    const w = arena(); start(w); calm(w);
    const m = w.enemies.find(e => e.type === 'mite'); m.alive = true;
    const b = w.player.body; b.pos = { x: 0, y: 6, z: 30 }; b.vel = { x: 0, y: -2, z: 0 }; b.onGround = false;
    m.pos = { x: 0, y: 4.2, z: 30 }; m.base = { ...m.pos }; m.stun = 0;
    if (slam) steps(w, h, inp({ slamPressed: true }));
    let evs = []; for (let k = 0; k < 120 && !has(evs, 'bounce'); k++) { m.pos.y = 4.2; evs = evs.concat(stepWorld(w, inp(), h)); }
    const bounce = evs.find(e => e.type === 'bounce');
    assert.ok(bounce, `bounced (slam ${slam})`); assert.equal(bounce.big, slam);
    assert.ok(b.vel.y >= (slam ? SURV.slamBounce : SURV.bounce) - 1, `vel ${b.vel.y}`);
    assert.equal(m.alive, true); assert.ok(m.stun > 0);
    assert.equal(w.state, 'running');
  }
});

test('Dashes recharge on a timer; Slams are free', () => {
  const w = arena(); start(w); calm(w);
  w.player.ink = 0; steps(w, SURV.dashRecharge + 0.05);
  assert.ok(w.player.ink >= 1, `ink ${w.player.ink}`);
  assert.ok(w.player.ink <= SURV.dashCharges);
  const b = w.player.body; b.pos.y += 5; b.onGround = false; w.player.ink = 1;
  steps(w, h, inp({ slamPressed: true }));
  assert.ok(w.player.slamming); assert.ok(w.player.ink >= 1, 'the slam cost nothing');
});

test('the hook lets go by itself, then needs time before it fires again', () => {
  const w = arena(); start(w); calm(w);
  const b = w.player.body; b.pos = { x: 0, y: HY, z: 8 };
  const atTower = { x: 0, y: 0.5, z: -1 };
  let evs = steps(w, h, inp({ grapplePressed: true, grappleHeld: true, forward: atTower }));
  assert.ok(has(evs, 'grapple'), 'hooked the tower');
  evs = steps(w, SURV.hookMax + 0.05, inp({ grappleHeld: true, forward: atTower }));
  assert.ok(has(evs, 'hookSnap')); assert.equal(w.player.grapple, null);
  evs = steps(w, 0.1, inp({ grapplePressed: true, grappleHeld: true, forward: atTower }));
  assert.equal(has(evs, 'grapple'), false, 'still recharging');
  steps(w, SURV.hookCooldown);
  b.pos = { x: 0, y: HY, z: 8 }; b.vel = { x: 0, y: 0, z: 0 };
  assert.ok(has(steps(w, h, inp({ grapplePressed: true, grappleHeld: true, forward: atTower })), 'grapple'));
});

test('a lift carries you up with it', () => {
  const w = arena(); start(w); calm(w);
  const lift = w.blocks.find(b => b.id === 'liftN'), b = w.player.body;
  b.pos = { x: 0, y: lift.max[1] + HY + 0.02, z: (lift.min[2] + lift.max[2]) / 2 }; b.vel = { x: 0, y: 0, z: 0 };
  steps(w, 0.3);
  const y0 = b.pos.y, top0 = lift.max[1];
  steps(w, 1.5);
  assert.ok(Math.abs(lift.max[1] - top0) > 1, 'the lift moved');
  assert.ok(Math.abs((b.pos.y - HY) - lift.max[1]) < 0.15, `rode it: feet ${(b.pos.y - HY).toFixed(2)} top ${lift.max[1].toFixed(2)}`);
  assert.notEqual(b.pos.y, y0);
});

test('a restart puts the platforms and the swarm back', () => {
  const w = arena(); start(w); steps(w, 5);
  restart(w); start(w);
  const lift = w.blocks.find(b => b.id === 'liftN'), def = ARENAS[0].blocks.find(b => b.id === 'liftN');
  assert.ok(Math.abs(lift.max[1] - (def.max[1] + def.move.base + Math.sin(def.move.phase) * def.move.amp)) < 0.2);
  assert.equal(awake(w).length, waveAt(0).mite);
  assert.ok(w.time < 0.05);
});

test('the same inputs give the same run', () => {
  const run = () => { const w = arena(); start(w); steps(w, 6, inp({ move: { x: 0.3, z: -1 } })); return JSON.stringify([w.player.body.pos, w.enemies.map(e => e.alive && [e.pos.x, e.pos.z])]); };
  assert.equal(run(), run());
});
