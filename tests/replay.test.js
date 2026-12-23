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

test('an older replay (no pitch saved) looks a little up when rising and down when falling', () => {
  const g = ghost(), old = { ...g, v: 2, stride: 7, f: g.f.filter((_, i) => i % 8 !== 7) };
  const rp = createReplay(old);
  run(rp, 1.6); const up = stepReplay(rp, 1 / 60).pitch;
  run(rp, 0.3); const down = stepReplay(rp, 1 / 60).pitch;
  assert.ok(up > 0.02 && down < -0.02, `${up} ${down}`);
  assert.ok(Math.abs(up) < 0.6 && Math.abs(down) < 0.6);
});

// an older replay: runs flat, then at 1 s strikes an enemy 6 m up and 8 m ahead (a lunge straight at it)
function oldStrikeUp() {
  const rec = createRecorder();
  for (let k = 0; k <= 2 * GHOST_HZ; k++) {
    const t = k / GHOST_HZ; let y = 0.9, z = -10 * t, f = GF.ground;
    if (t >= 1 && t <= 1.25) { const a = (t - 1) / 0.25; y = 0.9 + 6 * a; z = -10 - 8 * a; f = GF.lunge | (t > 1.24 ? GF.kill : 0); }
    if (t > 1.25) { y = 6.9; z = -18 - 2 * (t - 1.25); f = 0; }
    recordGhost(rec, t, t, { x: 0, y, z }, Math.PI, f);
  }
  const g = finishGhost(rec, 2);
  return { ...g, v: 2, stride: 7, f: g.f.filter((_, i) => i % 8 !== 7) };
}
test('an older replay looks up at an enemy it is about to strike, before the strike starts, and along the strike', () => {
  const rp = createReplay(oldStrikeUp());
  run(rp, 0.3); const flat = stepReplay(rp, 1 / 60).pitch;
  run(rp, 0.6); const before = stepReplay(rp, 1 / 60).pitch;   // ~0.92 s: the strike is 0.08 s off
  run(rp, 0.1); const during = stepReplay(rp, 1 / 60).pitch;
  assert.ok(Math.abs(flat) < 0.1, `running flat looks ahead: ${flat}`);
  assert.ok(before > 0.3, `already looking up at the target: ${before}`);
  assert.ok(during > 0.45, `looking along the strike (about 0.64 rad up): ${during}`);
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

// ---- the grappling hook in replays ----
import { parseGhost } from '../src/sim/ghost.js';
test('a replay knows where the hook caught, so the rope can be drawn, even for a hook shorter than one sample', () => {
  const rec = createRecorder(), dt = 1 / 120;
  for (let k = 0; k < 120; k++) {
    const t = k * dt, hooked = k >= 30 && k < 32;   // a 1/60 s tap on the floor: between two samples
    if (k === 30) rec.hooks.push(t, 3, 0, -4);
    recordGhost(rec, t, t, { x: 0, y: 1, z: -t * 8 }, 0, (hooked ? GF.grapple | GF.hook : 0) | GF.ground);
  }
  const g = parseGhost(JSON.parse(JSON.stringify(finishGhost(rec, 1))));
  assert.deepEqual(g.hooks.slice(1), [3, 0, -4]);
  const rp = createReplay(g); let seen = null;
  for (let i = 0; i < 60 && !seen; i++) seen = stepReplay(rp, 1 / 60).hook;
  assert.ok(seen, 'the rope shows');
  assert.deepEqual(seen, { x: 3, y: 0, z: -4 });
});

test('an older replay with no hook points still shows a rope, aimed the way the hook pulled', () => {
  // a v2 ghost: samples only. The runner is yanked down and forward at 0.5 s
  const rec = createRecorder(), dt = 1 / 120; let v = { x: 0, y: 0, z: -6 }, p = { x: 0, y: 3, z: 0 };
  for (let k = 0; k < 120; k++) {
    const hooked = k >= 60 && k < 80;
    if (k === 60) { v.y -= 6; v.z -= 5; }
    p = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
    recordGhost(rec, k * dt, k * dt, p, 0, hooked ? GF.grapple : 0);
  }
  const g0 = finishGhost(rec, 1); delete g0.hooks;
  const g = parseGhost(JSON.parse(JSON.stringify(g0)));
  const floor = [{ kind: 'solid', min: [-20, -2, -40], max: [20, 0, 20] }];
  const rp = createReplay(g, floor); let seen = null;
  for (let i = 0; i < 60 && !seen; i++) seen = stepReplay(rp, 1 / 60).hook;
  assert.ok(seen, 'a rope is guessed');
  assert.ok(Math.abs(seen.y) < 0.05, `on the floor: ${seen.y}`); assert.ok(seen.z < p.z + 6, 'ahead of the runner');
});

test('a replay shows the run clock, with time taken off for bonus kills, not just how long it has played', () => {
  const rec = createRecorder();
  for (let k = 0; k <= 60; k++) { const t = k / 30; recordGhost(rec, t, t < 1 ? t : t - 2 > 0 ? t - 2 : 0, { x: 0, y: 1, z: -t }, 0, GF.ground); }
  const rp = createReplay(finishGhost(rec, 0));
  let r; for (let i = 0; i < 90; i++) r = stepReplay(rp, 1 / 60);   // 1.5 s in: clock was cut by 2 s at 1 s
  assert.ok(Math.abs(r.clock - 0) < 0.05, `clock ${r.clock}`);
  assert.ok(Math.abs(rp.t - 1.5) < 0.02);
});

// ---- an older replay (no hook points) of a quick hook at the floor, as runners do at the start of a stage ----
import { createWorld, stepWorld } from '../src/sim/world.js';
import { TUNE as T } from '../src/sim/config.js';
function tapRun(forward, { jump = false, anchors = [] } = {}) {
  const HY = T.bodyHalf.y, h = 1 / 120;
  const level = { id: 'hk', name: 'H', startInk: 3, killY: -10, spawn: [0, HY, 0], hint: '', anchors,
    blocks: [{ id: 'f', kind: 'solid', min: [-50, -1, -200], max: [50, 0, 50] }, { id: 'w', kind: 'solid', min: [-50, 0, -201], max: [50, 30, -200] }],
    enemies: [], gate: { min: [-1.5, 0, -190.6], max: [1.5, 3.5, -189.4] }, medals: { bronze: 90, silver: 60, gold: 45, ace: 35 } };
  const w = createWorld(level); let point = null;
  for (let k = 0; k < 240; k++) {
    const tap = k === 150;
    const evs = stepWorld(w, { move: { x: 0, z: -1 }, forward: k >= 140 ? forward : { x: 0, y: 0, z: -1 }, jumpPressed: jump && k === 120, jumpHeld: jump && k < 135,
      strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: tap, grappleHeld: tap }, h);
    point = evs.find(e => e.type === 'grapple')?.point ?? point;
  }
  const g = finishGhost(w.rec, w.time); delete g.hooks;
  const rp = createReplay(g, w.blocks, w.anchors); let seen = null;
  for (let i = 0; i < 300 && !seen; i++) seen = stepReplay(rp, 1 / 120).hook;
  return { point, seen, miss: Math.hypot(seen.x - point.x, seen.y - point.y, seen.z - point.z) };
}
const look = deg => ({ x: Math.sin(0.3) * Math.cos(deg * Math.PI / 180), y: Math.sin(deg * Math.PI / 180), z: -Math.cos(0.3) * Math.cos(deg * Math.PI / 180) });

test('an older replay puts a quick hook at the floor on the floor, near where it caught', () => {
  for (const deg of [-30, -50, -70]) for (const jump of [false, true]) {
    const r = tapRun(look(deg), { jump });
    assert.ok(Math.abs(r.seen.y - r.point.y) < 0.05, `${deg} ${jump}: on the floor (${r.seen.y.toFixed(2)})`);
    assert.ok(r.miss < 1.5, `${deg}° ${jump ? 'in the air' : 'running'}: ${r.miss.toFixed(2)} m out`);
  }
});

test('an older replay hooks the ring the runner caught', () => {
  const r = tapRun(look(15), { anchors: [{ id: 'r', pos: [5, 7, -32] }] });
  assert.deepEqual([r.point.x, r.point.y, r.point.z], [5, 7, -32]);
  assert.ok(r.miss < 0.01, `${r.miss.toFixed(2)} m out`);
});

test('a replay looks exactly where the runner looked: up, down and round, from the recording', () => {
  const rec = createRecorder();
  // looking hard left and down while running straight north: nothing about the movement says so
  for (let i = 0; i <= 60; i++) recordGhost(rec, i / GHOST_HZ, i / GHOST_HZ, { x: 0, y: 0.9, z: -i * 0.3 }, 1.2 + i * 0.01, GF.ground, -0.6 + i * 0.01);
  const g = parseGhost(JSON.parse(JSON.stringify(finishGhost(rec, 2))));
  assert.equal(g.stride, 8);
  const rp = createReplay(g);
  let s; for (let t = 0; t < 1; t += 1 / 60) s = stepReplay(rp, 1 / 60);
  const k = rp.t * GHOST_HZ;
  assert.ok(Math.abs(s.yaw - (1.2 + k * 0.01)) < 0.02, `yaw ${s.yaw}`);
  assert.ok(Math.abs(s.pitch - (-0.6 + k * 0.01)) < 0.02, `pitch ${s.pitch}`);
  // an older replay (no pitch saved) still plays, with the pitch worked out from its movement
  const old = parseGhost({ v: 2, time: 2, f: g.f.filter((_, i) => i % 8 !== 7) });
  assert.equal(old.stride, 7); const r2 = createReplay(old); let o; for (let t = 0; t < 0.5; t += 1 / 60) o = stepReplay(r2, 1 / 60);
  assert.ok(Math.abs(o.pitch) < 0.2);
});

test('a replay opens the exit when the run did: its record first, else when the runner reaches it', async () => {
  const { replayGate } = await import('../src/sim/replay.js');
  const gate = { min: [-1.5, 0, -40.6], max: [1.5, 3.5, -39.4] };
  assert.equal(replayGate(['kill', 'gateOpen'], { x: 0, y: 1, z: 0 }, gate), true, 'the recorded moment');
  assert.equal(replayGate(['kill'], { x: 0, y: 1, z: 0 }, gate), false);
  assert.equal(replayGate([], { x: 0, y: 1, z: -40 }, gate), true, 'an older replay: the runner is at the exit, so it was open');
  // the recorded flag comes out of stepReplay as an event
  const rec = createRecorder();
  for (let k = 0; k <= 30; k++) recordGhost(rec, k / 30, k / 30, { x: 0, y: 0.9, z: -k }, 0, GF.ground | (k === 15 ? GF.gate : 0));
  const rp = createReplay(finishGhost(rec, 1));
  const evs = []; for (let i = 0; i < 70; i++) evs.push(...stepReplay(rp, 1 / 60).events);
  assert.equal(evs.filter(e => e === 'gateOpen').length, 1);
});
