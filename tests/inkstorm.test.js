import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';
import { STORMS, STORM, UPGRADES, xpFor, hordeAt, pickUpgrade } from '../src/sim/inkstorm.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, deflectPressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const steps = (w, secs, i = inp()) => { const out = []; for (let k = 0; k < Math.round(secs / h); k++) { out.push(...stepWorld(w, i, h)); if (w.state !== 'running') break; } return out; };
const has = (evs, t) => evs.some(e => e.type === t);
const field = () => { const w = createWorld(structuredClone(STORMS[0])); steps(w, h, inp({ move: { x: 0.05, z: 0 } })); return w; };
/** clear the field and stop spawns, then put grubs where a test wants them */
const only = (w, spots, type = 'grub') => {
  w.storm.noSpawn = true; for (const e of w.enemies) e.alive = false;
  const p = w.player.body.pos;
  return spots.map(([dx, dz], i) => { const e = w.enemies.filter(x => x.type === type)[i]; e.alive = true; e.hp = type === 'brute' ? STORM.brute.hp : 1; e.pos = { x: p.x + dx, y: 0.55, z: p.z + dz }; e.base = { ...e.pos }; e.t = 0; return e; });
};

test('a swing cuts everything in the arc in front, and nothing behind; you do not lunge', () => {
  const w = field();
  const [a, b, c] = only(w, [[0.6, -2], [-0.8, -2.4], [0, 2.5]]);
  const x0 = w.player.body.pos.z;
  const evs = steps(w, h, inp({ strikePressed: true }));
  assert.equal(evs.filter(e => e.type === 'kill').length, 2);
  assert.equal(a.alive, false); assert.equal(b.alive, false); assert.equal(c.alive, true, 'behind you');
  assert.ok(Math.abs(w.player.body.pos.z - x0) < 0.05, 'no lunge');
  assert.equal(w.player.lunge, null);
});

test('swings have a short cooldown; a swing at nothing is a whiff', () => {
  const w = field(); only(w, []);
  assert.ok(has(steps(w, h, inp({ strikePressed: true })), 'whiff'));
  assert.equal(has(steps(w, h, inp({ strikePressed: true })), 'whiff'), false, 'cooling down');
  steps(w, STORM.swing.cooldown);
  assert.ok(has(steps(w, h, inp({ strikePressed: true })), 'whiff'));
});

test('the Dash costs no Ink and runs on a cooldown', () => {
  const w = field(); only(w, []);
  w.player.ink = 0;
  assert.ok(has(steps(w, h, inp({ dashPressed: true, move: { x: 0, z: -1 } })), 'dash'));
  assert.equal(w.player.ink, 0, 'free');
  steps(w, 0.3);
  assert.equal(has(steps(w, h, inp({ dashPressed: true, move: { x: 0, z: -1 } })), 'dash'), false, 'cooling down');
  steps(w, STORM.dashCooldown);
  assert.ok(has(steps(w, h, inp({ dashPressed: true, move: { x: 0, z: -1 } })), 'dash'));
});

test('kills fill ink charges; right-click fires one as a shot that cuts through a line of them', () => {
  const w = field(); w.storm.xp = -99;   // no level-up pause in the middle of this
  only(w, [[0.3, -2], [-0.3, -2], [0.5, -2.6], [-0.5, -2.6]]);
  steps(w, h, inp({ strikePressed: true }));
  assert.equal(w.player.ink, 1, `a charge for ${STORM.killsPerCharge} kills`);
  const line = only(w, [[0, -8], [0, -11], [0, -14], [0, -30]]);
  assert.ok(has(steps(w, h, inp({ deflectPressed: true })), 'inkShot'));
  assert.equal(w.player.ink, 0);
  steps(w, 0.5);
  assert.deepEqual(line.map(e => e.alive), [false, false, false, true], 'it pierced the first three; the far one is out of range');
  assert.ok(has(steps(w, h, inp({ deflectPressed: true })), 'noInk'), 'no charge left');
});

test('a touch costs a heart and knocks you back; then a moment of grace. Out of hearts, the run ends', () => {
  const w = field();
  only(w, [[0.4, 0]]);
  let evs = steps(w, h);
  assert.ok(has(evs, 'hurt')); assert.equal(w.storm.hp, STORM.hp - 1);
  evs = steps(w, 0.3);
  assert.equal(has(evs, 'hurt'), false, 'grace');
  w.storm.hp = 1; w.storm.grace = 0;
  only(w, [[0.4, 0]]);
  steps(w, 0.1);
  assert.equal(w.state, 'dead');
});

test('XP levels you up; the run waits while you pick one of three upgrades', () => {
  const w = field();
  assert.equal(xpFor(1), 5);
  w.storm.xp = xpFor(1) - 1;
  only(w, [[0, -2]]);
  const evs = steps(w, h, inp({ strikePressed: true }));
  const pick = evs.find(e => e.type === 'pick');
  assert.ok(has(evs, 'levelUp') && pick);
  assert.equal(pick.options.length, 3); assert.equal(new Set(pick.options).size, 3);
  for (const o of pick.options) assert.ok(UPGRADES[o]);
  const t = w.time; steps(w, 1);
  assert.equal(w.time, t, 'paused while choosing');
  const reach = w.storm.reach;
  const id = pick.options.includes('reach') ? 'reach' : pick.options[0];
  assert.equal(pickUpgrade(w, 'not-offered'), false);
  assert.ok(pickUpgrade(w, id));
  if (id === 'reach') assert.ok(w.storm.reach > reach);
  steps(w, 0.5); assert.ok(w.time > t, 'running again');
});

test('a Brute takes many hits, and killing it drops a chest: a free pick', () => {
  const w = field();
  const [br] = only(w, [[0, -2.5]], 'brute'); w.storm.grace = 999;
  let n = 0, evs = [];
  while (br.alive && n < 40) { evs = evs.concat(steps(w, STORM.swing.cooldown + h, inp({ strikePressed: true }))); br.pos = { ...w.player.body.pos, z: w.player.body.pos.z - 2.5, y: STORM.brute.size }; n++; if (w.storm.picking) pickUpgrade(w, w.storm.picking.options[0]); }
  assert.ok(n >= STORM.brute.hp - 1, `took ${n} swings`);
  assert.equal(br.alive, false);
  assert.ok(has(evs, 'chest'));
});

test('the horde grows with time, and it walks at you', () => {
  assert.ok(hordeAt(0) >= 6 && hordeAt(120) > hordeAt(30));
  const w = field();
  const up = () => w.enemies.filter(e => e.alive && e.type === 'grub');
  assert.equal(up().length, hordeAt(0));
  const p = w.player.body.pos, near = () => Math.min(...up().map(e => Math.hypot(e.pos.x - p.x, e.pos.z - p.z)));
  const d0 = near(); w.storm.grace = 99; steps(w, 2);
  assert.ok(near() < d0 - 4);
});

test('kills do not freeze the game (no hit stop in a horde)', () => {
  const w = field();
  only(w, [[0, -2]]);
  steps(w, h, inp({ strikePressed: true }));
  assert.equal(w.hitStop, 0);
});
