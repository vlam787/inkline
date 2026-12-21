import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnemy, updateHazards, updateProjectiles, killableBy, canStrike, HAZARD } from '../src/sim/enemies.js';
import { createWorld, stepWorld } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const floor = [{ id: 'f', kind: 'solid', min: [-60, -1, -60], max: [60, 0, 60] }];
const me = (pos, onGround, vel = { x: 0, y: 0, z: 0 }, slamming = false) => ({ body: { pos, vel, onGround }, slamming });
const run = (enemies, player, secs) => { const shots = []; let hit = null; for (let t = 0; t < secs; t += h) { const r = updateHazards(enemies, player, floor, h); shots.push(...r.shots); hit = hit || r.hit; } return { shots, hit }; };

test('a watcher never fires at you while you stand on the ground', () => {
  const w = createEnemy({ type: 'watcher', pos: [0, HY, -20] }, 0);
  assert.equal(run([w], me({ x: 0, y: HY, z: 0 }, true), 3).shots.length, 0);
});

test('a watcher fires once you have been in the air past its charge, and not before', () => {
  const w = createEnemy({ type: 'watcher', pos: [0, HY, -20] }, 0), p = me({ x: 0, y: 3, z: 0 }, false);
  assert.equal(run([w], p, HAZARD.watchCharge - 0.05).shots.length, 0);
  const { shots } = run([w], p, 0.1);
  assert.equal(shots.length, 1);
  assert.equal(shots[0].heavy, true);
  assert.ok(Math.hypot(shots[0].vel.x, shots[0].vel.y, shots[0].vel.z) > 60, 'too fast to outrun');
});

test('landing resets the watcher: short hops stay safe', () => {
  const w = createEnemy({ type: 'watcher', pos: [0, HY, -20] }, 0);
  for (let i = 0; i < 6; i++) {
    assert.equal(run([w], me({ x: 0, y: 2, z: 0 }, false), HAZARD.watchCharge * 0.8).shots.length, 0);
    run([w], me({ x: 0, y: HY, z: 0 }, true), 0.05);
  }
});

test('a watcher cannot lock on while you slam', () => {
  const w = createEnemy({ type: 'watcher', pos: [0, HY, -20] }, 0);
  assert.equal(run([w], me({ x: 0, y: 9, z: 0 }, false, { x: 0, y: -50, z: 0 }, true), 2).shots.length, 0);
});

test('a watcher cannot see through a wall', () => {
  const wall = { id: 'w', kind: 'solid', min: [-5, 0, -11], max: [5, 9, -10] };
  const w = createEnemy({ type: 'watcher', pos: [0, HY, -20] }, 0);
  let n = 0; for (let t = 0; t < 2; t += h) n += updateHazards([w], me({ x: 0, y: 3, z: 0 }, false), [...floor, wall], h).shots.length;
  assert.equal(n, 0);
});

test("a watcher's bolt goes through a deflect, and kills on a ballistic arc but misses a slam", () => {
  const shoot = slam => {
    const w = createEnemy({ type: 'watcher', pos: [0, 1.5, -25] }, 0);
    const p = { x: 0, y: 4, z: 0 }, vel = { x: 0, y: 0, z: 0 };
    let shots = [];
    for (let t = 0; t < HAZARD.watchCharge + 0.02 && !shots.length; t += h) shots = updateHazards([w], me(p, false, vel), floor, h).shots;
    assert.equal(shots.length, 1);
    let hit = false;
    for (let t = 0; t < 0.6 && !hit; t += h) {
      if (slam) { vel.y = -TUNE.slamSpeed; p.y = Math.max(HY, p.y + vel.y * h); }
      else { vel.y -= TUNE.gravity * h; p.y += vel.y * h; }
      hit = updateProjectiles(shots, p, floor, h, { active: true, forward: { x: 0, y: 0, z: -1 }, enemies: [w] }).hitPlayer || hit;
    }
    return hit;
  };
  assert.equal(shoot(false), true, 'falling normally, even deflecting, it hits');
  assert.equal(shoot(true), false, 'slamming drops you under it');
});

test('a drummer sends rings along its floor that kill you only if you are standing on it', () => {
  const d = () => createEnemy({ type: 'drummer', pos: [0, HY, 0] }, 0);
  const at = 8, until = HAZARD.drumPeriod + at / HAZARD.drumSpeed + 0.2;
  assert.equal(run([d()], me({ x: at, y: HY, z: 0 }, true), until).hit, 'wave');
  assert.equal(run([d()], me({ x: at, y: HY + 1.2, z: 0 }, false), until).hit, null, 'in the air it passes under you');
  assert.equal(run([d()], me({ x: at, y: HY + 6, z: 0 }, true), until).hit, null, 'on another floor it cannot reach you');
  assert.equal(run([d()], me({ x: HAZARD.drumRange + 4, y: HY, z: 0 }, true), until + 2).hit, null, 'out of reach');
});

test('a dead drummer stops: its rings go with it', () => {
  const e = createEnemy({ type: 'drummer', pos: [0, HY, 0] }, 0);
  run([e], me({ x: 30, y: HY, z: 0 }, true), HAZARD.drumPeriod + 0.3);
  assert.ok(e.waves.length > 0);
  e.alive = false;
  assert.equal(run([e], me({ x: 6, y: HY, z: 0 }, true), 3).hit, null);
});

test('watchers and drummers die to strikes and slams, not stomps', () => {
  for (const type of ['watcher', 'drummer']) {
    const e = createEnemy({ type, pos: [0, HY, 0] }, 0);
    assert.equal(killableBy(e, 'strike'), true); assert.equal(killableBy(e, 'slam'), true); assert.equal(killableBy(e, 'stomp'), false);
    assert.equal(canStrike(e, { x: 0, y: HY, z: 5 }), true);
  }
});

test('in a level, a drummer ring kills you and says why', () => {
  const l = { id: 'hz', name: 'H', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '', blocks: floor,
    enemies: [{ type: 'drummer', pos: [0, HY, -6] }], anchors: [], gate: { min: [-1, 0, 40], max: [1, 3, 41] },
    medals: { bronze: 90, silver: 60, gold: 45, ace: 35 } };
  const w = createWorld(l); const evs = [];
  const idle = { move: { x: 0, z: 0.02 }, jumpPressed: false, jumpHeld: false, strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 } };
  for (let t = 0; t < 4 && w.state !== 'dead'; t += h) evs.push(...stepWorld(w, idle, h));
  assert.equal(w.state, 'dead');
  assert.equal(evs.find(e => e.type === 'death').cause, 'wave');
});

test("a puzzle marked clear keeps its gate shut until every enemy is down", () => {
  const l = { id: 'cl', name: 'C', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '', blocks: floor,
    enemies: [{ type: 'blot', pos: [20, HY, 20] }], anchors: [], gate: { min: [-1, 0, -6], max: [1, 3, -5] },
    medals: { bronze: 90, silver: 60, gold: 45, ace: 35 }, puzzle: { rules: { dash: 0 }, intro: 'x', clear: true } };
  const w = createWorld(l);
  assert.equal(w.gateOpen, false);
  w.enemies[0].alive = false;
  stepWorld(w, { move: { x: 0, z: -1 }, jumpPressed: false, jumpHeld: false, strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 } }, h);
  assert.equal(w.gateOpen, true);
});

test('the world says when a drummer beats and a watcher locks on and fires (for the sounds)', () => {
  const l = { id: 'snd', name: 'S', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '', blocks: floor,
    enemies: [{ type: 'drummer', pos: [30, HY, 30] }, { type: 'watcher', pos: [0, HY, -20] }], anchors: [], gate: { min: [-1, 0, 40], max: [1, 3, 41] },
    medals: { bronze: 90, silver: 60, gold: 45, ace: 35 } };
  const w = createWorld(l), evs = [];
  const i = { move: { x: 0, z: 0.02 }, jumpPressed: false, jumpHeld: true, strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 } };
  evs.push(...stepWorld(w, i, h));
  w.player.body.pos.y = 30; w.player.body.vel.y = 0;   // high in the air: the watcher locks on and fires
  for (let t = 0; t < 2 && w.state === 'running'; t += h) { w.player.body.vel.y = 0; evs.push(...stepWorld(w, i, h)); }
  for (const k of ['drum', 'lockOn', 'bolt']) assert.ok(evs.some(e => e.type === k), k);
});
