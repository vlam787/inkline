import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { createWorld, stepWorld, restart, setPaused } from '../src/sim/world.js';

const h = 1 / 120;
const HY = TUNE.bodyHalf.y;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const level = () => ({
  id: 't', name: 'T', startInk: 0, killY: -10, spawn: [0, HY, 0], hint: '',
  blocks: [{ id: 'f', kind: 'solid', min: [-50, -1, -50], max: [50, 0, 50] },
           { id: 's', kind: 'scribble', min: [20, -1, 20], max: [25, 0, 25] }],
  enemies: [{ type: 'blot', pos: [0, HY, -6] }, { type: 'scribbler', pos: [0, HY, -25] }],
  anchors: [{ id: 'a', pos: [0, 5, -20] }],
  gate: { min: [-1.5, 0, -40.6], max: [1.5, 3.5, -39.4] },
  medals: { bronze: 90, silver: 60, gold: 45, ace: 35 },
});
const steps = (w, secs, i = inp()) => { const out = []; for (let k = 0; k < Math.round(secs / h); k++) out.push(...stepWorld(w, i, h)); return out; };
const has = (evs, t) => evs.some(e => e.type === t);

test('timer starts on first input', () => {
  const w = createWorld(level());
  steps(w, 1);
  assert.equal(w.time, 0);
  assert.equal(w.state, 'ready');
  steps(w, 0.5, inp({ move: { x: 1, z: 0 } }));
  assert.equal(w.state, 'running');
  assert.ok(w.time > 0.45, `time ${w.time}`);
});

test('gate opens when all enemies dead', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  for (const e of w.enemies) e.alive = false;
  assert.ok(has(steps(w, h), 'gateOpen'));
  assert.equal(w.gateOpen, true);
  w.player.body.pos = { x: 0, y: HY, z: -40 };
  const evs = steps(w, h);
  const fin = evs.find(e => e.type === 'finish');
  assert.ok(fin);
  assert.equal(w.state, 'finished');
  assert.equal(fin.medal, 'ace');
});

test('gate closed blocks finish', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  w.player.body.pos = { x: 0, y: HY, z: -40 };
  assert.equal(has(steps(w, 0.1), 'finish'), false);
  assert.equal(w.state, 'running');
});

test('paused world does not advance', () => {
  const w = createWorld(level());
  steps(w, 0.1, inp({ move: { x: 1, z: 0 } }));
  w.projectiles.push({ pos: { x: 0, y: 1, z: -10 }, vel: { x: 0, y: 0, z: 9 }, age: 0 });
  setPaused(w, true);
  const t = w.time, p = { ...w.player.body.pos }, pr = { ...w.projectiles[0].pos };
  steps(w, 1, inp({ move: { x: 1, z: 0 }, jumpPressed: true }));
  assert.equal(w.time, t);
  assert.deepEqual(w.player.body.pos, p);
  assert.deepEqual(w.projectiles[0].pos, pr);
  setPaused(w, false);
  steps(w, 0.1, inp({ move: { x: 1, z: 0 } }));
  assert.ok(w.time > t);
});

test('restart fully resets', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  steps(w, 0.2, inp({ strikePressed: true }));      // kill the blot (sets hitStop at some point)
  assert.equal(w.enemies[0].alive, false);
  w.projectiles.push({ pos: { x: 0, y: 1, z: -10 }, vel: { x: 0, y: 0, z: 9 }, age: 0 });
  w.blocks[1].broken = true;
  w.hitStop = 0.05;
  w.player.body.pos.y = -20; steps(w, 0.1);         // fall death once hit-stop ends
  assert.equal(w.state, 'dead');
  restart(w);
  assert.ok(w.enemies.every(e => e.alive));
  assert.deepEqual(w.projectiles, []);
  assert.equal(w.time, 0);
  assert.equal(w.state, 'ready');
  assert.equal(w.hitStop, 0);
  assert.equal(w.gateOpen, false);
  assert.deepEqual(w.player.body.pos, { x: 0, y: HY, z: 0 });
  assert.equal(w.player.ink, 0);
  assert.equal(w.blocks[1].broken, undefined);
  assert.equal(w.level.blocks[1].broken, undefined, 'level data untouched');
});

test('hit stop freezes sim for 60 ms', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  let killed = false;
  for (let k = 0; k < 60 && !killed; k++) killed = has(stepWorld(w, inp({ strikePressed: k === 0 }), h), 'kill');
  assert.ok(killed);
  const p = { ...w.player.body.pos };
  steps(w, 0.05);
  assert.deepEqual(w.player.body.pos, p);
  steps(w, 0.03);
  assert.notDeepEqual(w.player.body.pos, p);
});

test('action pressed during hit stop is not lost', () => {
  const w = createWorld({ ...level(), startInk: 1 });
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  w.hitStop = 0.05;
  const evs = [...stepWorld(w, inp({ dashPressed: true }), h), ...steps(w, 0.1)];
  assert.ok(has(evs, 'dash'));
});

test('projectile hit kills player', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  const p = w.player.body.pos;
  w.projectiles.push({ pos: { x: p.x, y: p.y, z: p.z - 1 }, vel: { x: 0, y: 0, z: 9 }, age: 0 });
  assert.ok(has(steps(w, 0.2), 'death'));
  assert.equal(w.state, 'dead');
});

test('restart keeps the same block objects so views stay bound', () => {
  const w = createWorld(level());
  const before = w.blocks.slice();
  w.blocks[1].broken = true;
  restart(w);
  assert.ok(w.blocks.every((b, i) => b === before[i]));
  assert.ok(!w.blocks[1].broken);
});

import { renderPos } from '../src/sim/world.js';
test('renderPos interpolates between the last two sim steps', () => {
  const w = createWorld(level());
  stepWorld(w, inp({ move: { x: 1, z: 0 } }), h);
  for (let i = 0; i < 30; i++) stepWorld(w, inp({ move: { x: 1, z: 0 } }), h);
  stepWorld(w, inp({ move: { x: 1, z: 0 } }), h * 1.5);   // leaves half a step in the accumulator
  const r = renderPos(w), prev = w.prevPos.x, cur = w.player.body.pos.x;
  assert.ok(cur > prev, 'moving');
  assert.ok(r.x > prev && r.x < cur, `${prev} < ${r.x} < ${cur}`);
  restart(w);
  assert.deepEqual(renderPos(w), { x: 0, y: HY, z: 0 });
});

test('bonus enemies are optional for the gate and take time off the clock', () => {
  const l = level(); l.enemies.push({ type: 'blot', pos: [6, HY, -6], bonus: true });
  const w = createWorld(l);
  steps(w, 1, inp({ move: { x: 1, z: 0 } }));
  w.enemies[0].alive = false; w.enemies[1].alive = false;
  assert.ok(has(steps(w, h), 'gateOpen'), 'gate opens with the bonus still alive');
  const bonus = w.enemies[2];
  w.player.body.pos = { x: 6, y: HY, z: -2 }; w.player.body.vel = { x: 0, y: 0, z: 0 };
  const t0 = w.time;
  const evs = steps(w, 0.4, inp({ strikePressed: true, forward: { x: 0, y: 0, z: -1 } }));
  assert.equal(bonus.alive, false);
  assert.ok(has(evs, 'bonus'));
  assert.ok(w.time < t0 + 0.4 - TUNE.bonusTime + 0.05, `time ${w.time} from ${t0}`);
});


test('right-click opens a short deflect window; swinging at nothing locks it out for a long while', () => {
  const w = createWorld(level());
  steps(w, h, inp({ move: { x: 1, z: 0 } }));
  w.player.ink = 0;
  const evs = steps(w, h, inp({ deflectPressed: true }));
  assert.ok(has(evs, 'deflectSwing'), 'deflecting needs no Ink');
  assert.equal(w.player.ink, 0, 'and spends none');
  assert.ok(w.player.deflectT > 0 && w.player.deflectT <= TUNE.deflectWindow);
  steps(w, TUNE.deflectWindow + 0.02);
  assert.equal(w.player.deflectT, 0);
  assert.ok(TUNE.deflectMissCooldown >= 1, 'a miss costs a long wait');
  steps(w, TUNE.deflectMissCooldown - TUNE.deflectWindow - 0.1);
  assert.equal(has(steps(w, h, inp({ deflectPressed: true })), 'deflectSwing'), false, 'still locked out after a miss');
  steps(w, 0.15);
  assert.ok(has(steps(w, h, inp({ deflectPressed: true })), 'deflectSwing'));
});

test('a deflect that catches a shot is ready again almost at once', () => {
  const L = level(); L.enemies = [{ type: 'mirror', pos: [0, HY, -14] }, { type: 'blot', pos: [30, HY, 0] }];
  const w = createWorld(L);
  steps(w, h, inp({ move: { x: 0.01, z: 0 } }));
  const p = w.player.body.pos, fwd = { x: 0, y: 0, z: -1 };
  w.projectiles.push({ pos: { x: p.x, y: p.y, z: p.z - 1.5 }, vel: { x: 0, y: 0, z: TUNE.projectileSpeed }, age: 0, from: 'e0' });
  steps(w, h, inp({ deflectPressed: true, forward: fwd }));
  steps(w, TUNE.deflectWindow + TUNE.deflectHitCooldown + TUNE.hitStop + 0.02, inp({ forward: fwd }));   // the kill's hit stop pauses the clock
  assert.ok(has(steps(w, h, inp({ deflectPressed: true, forward: fwd })), 'deflectSwing'), 'ready again after a catch');
});

test('shots fly fast and come often, so you wait for one and time the deflect', () => {
  assert.ok(TUNE.projectileSpeed >= 18, `shot speed ${TUNE.projectileSpeed}`);
  assert.ok(TUNE.scribblerPeriod <= 1.35, `period ${TUNE.scribblerPeriod}`);
});

test('a deflected shot that kills its shooter counts as a kill: Ink back, and the gate can open', () => {
  const L = level(); L.enemies = [{ type: 'mirror', pos: [0, HY, -14] }];
  const w = createWorld(L);
  steps(w, h, inp({ move: { x: 0.01, z: 0 } }));
  w.player.ink = 0;
  const p = w.player.body.pos;
  w.projectiles.push({ pos: { x: p.x, y: p.y, z: p.z - 3 }, vel: { x: 0, y: 0, z: TUNE.projectileSpeed }, age: 0, from: 'e0' });
  const fwd = { x: 0, y: 0, z: -1 };
  const evs = [...steps(w, h, inp({ deflectPressed: true, forward: fwd })), ...steps(w, 1.5, inp({ forward: fwd }))];
  assert.ok(evs.some(e => e.type === 'kill' && e.via === 'deflect'), 'deflect kill');
  assert.equal(w.state, 'running');
  assert.equal(w.player.ink, 1);
  assert.equal(w.gateOpen, true);
});

test('the moment the exit opens is written into the run, so a replay can open it at the same moment', async () => {
  const { GF } = await import('../src/sim/ghost.js');
  const w = createWorld(level());
  steps(w, 0.2, inp({ move: { x: 1, z: 0 } }));
  for (const e of w.enemies) e.alive = false;
  steps(w, 0.1);
  const f = w.rec.f, n = f.length / 8, flagged = [];
  for (let i = 0; i < n; i++) if (f[i * 8 + 6] & GF.gate) flagged.push(i);
  assert.equal(flagged.length, 1, 'once');
  assert.ok(f[flagged[0] * 8] >= 0.19, 'after the enemies died, not before');
});
