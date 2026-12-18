import test from 'node:test';
import assert from 'node:assert/strict';
import { GF, createRecorder, recordGhost, finishGhost, GHOST_HZ } from '../src/sim/ghost.js';
import { createReplay, stepReplay, enemyCutAt, REPLAY_SPEEDS } from '../src/sim/replay.js';

// a 3 s ghost: runs along -z on the ground, dashes at 1 s, jumps at 1.5 s, lands at 2 s, kills at 2.5 s
function ghost() {
  const rec = createRecorder();
  for (let k = 0; k <= 3 * GHOST_HZ; k++) {
    const t = k / GHOST_HZ;
    const air = t >= 1.5 && t < 2;
    const y = air ? 0.9 + Math.sin((t - 1.5) / 0.5 * Math.PI) * 2 : 0.9;
    let f = air ? 0 : GF.ground;
    if (t >= 1 && t < 1.2) f |= GF.dash;
    if (Math.abs(t - 2.5) < 1e-6) f |= GF.kill | GF.lunge;
    recordGhost(rec, t, t, { x: 0, y, z: -10 * t }, Math.PI, f);
  }
  return finishGhost(rec, 3);
}
const run = (rp, secs, dt = 1 / 60) => { const evs = []; let last; for (let i = 0; i < Math.round(secs / dt); i++) { last = stepReplay(rp, dt); evs.push(...last.events); } return { evs, last }; };

test('a replay follows the ghost: where it was, which way it faced', () => {
  const rp = createReplay(ghost());
  const { last } = run(rp, 0.5);
  assert.ok(Math.abs(last.z - -5) < 0.2, `z ${last.z}`);
  assert.ok(Math.abs(last.yaw - Math.PI) < 0.01, `yaw ${last.yaw}`);   // ghosts store yaw to 2 decimals
  assert.ok(last.vel.z < -9 && last.vel.z > -11, `moving forward at 10 m/s: ${last.vel.z}`);
  assert.equal(last.done, false);
});

test('it fires what the ghost did, once each: dash, jump, land, strike, kill', () => {
  const rp = createReplay(ghost());
  const { evs, last } = run(rp, 3.2);
  const n = t => evs.filter(e => e === t).length;
  assert.equal(n('dash'), 1); assert.equal(n('jump'), 1); assert.equal(n('land'), 1);
  assert.equal(n('strike'), 1); assert.equal(n('kill'), 1);
  assert.equal(last.done, true);
});

test('the view looks a little up when rising and down when falling', () => {
  const rp = createReplay(ghost());
  run(rp, 1.6); const up = stepReplay(rp, 1 / 60).pitch;
  run(rp, 0.3); const down = stepReplay(rp, 1 / 60).pitch;
  assert.ok(up > 0.02 && down < -0.02, `${up} ${down}`);
  assert.ok(Math.abs(up) < 0.6 && Math.abs(down) < 0.6);
});

test('playback speed can be slowed, sped up and paused', () => {
  assert.deepEqual(REPLAY_SPEEDS, [0, 0.25, 0.5, 1, 2]);
  const rp = createReplay(ghost()); rp.speed = 0.5;
  assert.ok(Math.abs(run(rp, 1).last.z - -5) < 0.2);
  rp.speed = 0; const z = run(rp, 1).last.z;
  assert.ok(Math.abs(z - -5) < 0.2, 'paused');
});

test('a kill cuts the nearest live enemy near the ghost, never one far away', () => {
  const es = [{ id: 'a', alive: true, pos: { x: 0, y: 1, z: -30 } }, { id: 'b', alive: true, pos: { x: 1, y: 1, z: -2 } }, { id: 'c', alive: false, pos: { x: 0, y: 1, z: 0 } }];
  assert.equal(enemyCutAt(es, { x: 0, y: 1, z: 0 }).id, 'b');
  assert.equal(enemyCutAt(es, { x: 0, y: 1, z: 60 }), null);
});
