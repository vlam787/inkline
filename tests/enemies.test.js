import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnemy, canStrike, killableBy, updateEnemies, updateProjectiles } from '../src/sim/enemies.js';
import { TUNE } from '../src/sim/config.js';

const h = 1 / 120;
// shield facing +z (facing angle 0 → looks toward +z)
const shield = () => createEnemy({ type: 'shield', pos: [0, 1, 0], facing: 0 }, 's');

test('shield blocks front strike', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 1, z: 5 }), false);
});
test('shield allows strike from behind (>90°)', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 1, z: -5 }), true);
  assert.equal(canStrike(shield(), { x: 5, y: 1, z: -0.5 }), true);
  assert.equal(canStrike(shield(), { x: 5, y: 1, z: 0.5 }), false);
});
test('shield allows strike from above (≥1 m)', () => {
  assert.equal(canStrike(shield(), { x: 0, y: 2, z: 3 }), true);
  assert.equal(canStrike(shield(), { x: 0, y: 1.9, z: 3 }), false);
});
test('blot is always strikeable', () => {
  assert.equal(canStrike(createEnemy({ type: 'blot', pos: [0, 1, 0] }, 'b'), { x: 0, y: 1, z: 5 }), true);
});

function fireTimes(playerPos, blocks = []) {
  const e = createEnemy({ type: 'scribbler', pos: [0, 1, 0] }, 'sc');
  const times = [];
  for (let i = 1; i <= Math.round(4.5 / h); i++) {
    const shots = updateEnemies([e], playerPos, blocks, h);
    if (shots.length) times.push(+(i * h).toFixed(3));
  }
  return times;
}
test('scribblers shoot faster than before, so deflecting pays off', () => {
  assert.ok(TUNE.scribblerPeriod < 2 && TUNE.projectileSpeed >= 13);
  const P = TUNE.scribblerPeriod, t = fireTimes({ x: 0, y: 1, z: 20 });
  assert.equal(t.length, Math.floor(4.5 / P));
  assert.ok(Math.abs(t[0] - P) < 0.02 && Math.abs(t[1] - 2 * P) < 0.02, JSON.stringify(t));
  assert.equal(fireTimes({ x: 0, y: 1, z: 35 }).length, 0);
});
test('scribbler holds fire without line of sight', () => {
  const wall = { min: [-3, -1, 5], max: [3, 5, 6], kind: 'solid', id: 'w' };
  assert.equal(fireTimes({ x: 0, y: 1, z: 20 }, [wall]).length, 0);
});
test('projectile hits player', () => {
  const e = createEnemy({ type: 'scribbler', pos: [0, 1, 0] }, 'sc');
  e.fireT = 2 - h;
  const list = updateEnemies([e], { x: 0, y: 1, z: 5 }, [], h);
  assert.equal(list.length, 1);
  let hit = false;
  for (let i = 0; i < 120 && !hit; i++) hit = updateProjectiles(list, { x: 0, y: 1, z: 5 }, [], h).hitPlayer;
  assert.equal(hit, true);
});
test('projectile removed on wall', () => {
  const list = [{ pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 9 }, age: 0 }];
  const wall = { min: [-3, -1, 2], max: [3, 5, 3], kind: 'solid', id: 'w' };
  for (let i = 0; i < 60; i++) updateProjectiles(list, { x: 0, y: 1, z: 20 }, [wall], h);
  assert.equal(list.length, 0);
});
test('shield turns toward player slowly', () => {
  const s = shield();
  updateEnemies([s], { x: 0, y: 1, z: -5 }, [], 0.5);
  assert.ok(Math.abs(s.facing) > 0.7 && Math.abs(s.facing) < 0.8, `facing ${s.facing}`);
});


// ---------- deflect ----------
const me = { x: 0, y: 1, z: 0 };
const toward = (from, to) => { const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };
const turn = (f, deg) => { const a = deg * Math.PI / 180; return { x: f.x * Math.cos(a) + f.z * Math.sin(a), y: f.y, z: -f.x * Math.sin(a) + f.z * Math.cos(a) }; };
/** a shooter 12 m down -z, its shot 3 m out flying at you; run until done */
function duel(forward, active = true, type = 'scribbler') {
  const shooter = createEnemy({ type, pos: [0, 1, -12] }, 'sh');
  const list = [{ pos: { x: 0, y: 1, z: -3 }, vel: { x: 0, y: 0, z: TUNE.projectileSpeed }, age: 0, from: 'sh' }];
  let hitPlayer = false; const kills = [], parried = [];
  for (let i = 0; i < 240 && list.length; i++) {
    const r = updateProjectiles(list, me, [], h, { active, forward, enemies: [shooter] });
    hitPlayer ||= r.hitPlayer; kills.push(...r.kills); parried.push(...r.parried);
  }
  return { shooter, hitPlayer, kills, parried };
}

test('a shot caught in the deflect window while facing its shooter flies back and kills it', () => {
  const r = duel(toward(me, { x: 0, y: 1, z: -12 }));
  assert.equal(r.hitPlayer, false);
  assert.deepEqual(r.kills.map(e => e.id), ['sh']);
  assert.equal(r.shooter.alive, false);
});

test('the aim is forgiving: well off-centre still sends it back, facing away only shatters it', () => {
  const f = toward(me, { x: 0, y: 1, z: -12 });
  assert.equal(duel(turn(f, TUNE.deflectConeDeg - 8)).kills.length, 1, 'inside the cone');
  const away = duel(turn(f, TUNE.deflectConeDeg + 25));
  assert.equal(away.hitPlayer, false, 'still safe');
  assert.equal(away.kills.length, 0);
  assert.equal(away.parried.length, 1, 'shattered');
});

test('without a deflect window the shot hits you', () => {
  assert.equal(duel(toward(me, { x: 0, y: 1, z: -12 }), false).hitPlayer, true);
});

test('a mirror turret shoots, and only its own deflected shot can kill it', () => {
  const m = createEnemy({ type: 'mirror', pos: [0, 1, 0] }, 'm');
  assert.equal(canStrike(m, { x: 0, y: 3, z: -4 }), false);
  for (const via of ['strike', 'dash', 'slam', 'pierce']) assert.equal(killableBy(m, via), false, via);
  assert.equal(killableBy(m, 'deflect'), true);
  assert.equal(killableBy(createEnemy({ type: 'blot', pos: [0, 1, 0] }, 'b'), 'dash'), true);
  let shots = 0; for (let i = 0; i < Math.round(3 / h); i++) shots += updateEnemies([m], { x: 0, y: 1, z: 15 }, [], h).length;
  assert.ok(shots >= 1);
  const r = duel(toward(me, { x: 0, y: 1, z: -12 }), true, 'mirror');
  assert.equal(r.shooter.alive, false);
});

test('a mirror fires in bursts, and starts soon after it sees you', () => {
  const m = createEnemy({ type: 'mirror', pos: [0, 1, 0] }, 'm');
  const times = [];
  for (let i = 1; i <= Math.round(4 / h); i++) if (updateEnemies([m], { x: 0, y: 1, z: 15 }, [], h).length) times.push(i * h);
  const B = TUNE.mirrorBurst, G = TUNE.mirrorGap;
  assert.ok(B >= 3 && times[0] <= 0.4, JSON.stringify(times));
  for (let k = 1; k < B; k++) assert.ok(Math.abs(times[k] - times[k - 1] - G) < 0.02, `gap ${k}`);
  assert.ok(Math.abs(times[B] - times[B - 1] - TUNE.mirrorRest) < 0.02, 'rest before the next burst');
  assert.ok(times.length >= 2 * B, `${times.length} shots in 4 s`);
});

test('sending one shot back breaks the mirror: the rest of its burst shatters and it stops firing', () => {
  const m = createEnemy({ type: 'mirror', pos: [0, 1, -12] }, 'm');
  const list = [0, 6].map(dz => ({ pos: { x: 0, y: 1, z: -3 - dz }, vel: { x: 0, y: 0, z: TUNE.projectileSpeed }, age: 0, from: 'm' }));
  let hitPlayer = false, parried = 0;
  for (let i = 0; i < 240 && list.length; i++) {
    const r = updateProjectiles(list, me, [], h, { active: i < 20, forward: { x: 0, y: 0, z: -1 }, enemies: [m] });
    hitPlayer ||= r.hitPlayer; parried += r.parried.length;
    assert.equal(updateEnemies([m], me, [], h).length, 0, 'no new shots once it is doomed');
  }
  assert.equal(hitPlayer, false);
  assert.equal(parried, 1);
  assert.equal(m.alive, false);
});
