import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../src/sim/config.js';
import { createPlayer, updatePlayer } from '../src/sim/player.js';

const h = 1 / 120;
const HY = TUNE.bodyHalf.y;
const floor = { min: [-100, -1, -100], max: [100, 0, 100], kind: 'solid', id: 'floor' };
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const ctxOf = (o = {}) => ({ blocks: [floor], enemies: [], anchors: [], ...o });
const enemy = (x, y, z) => ({ id: `e${x},${y},${z}`, type: 'blot', pos: { x, y, z }, alive: true });
/** Step for secs; `first` input on the first step only, `hold` on every step. Returns events with time. */
function run(p, ctx, secs, first = {}, hold = {}) {
  const out = [];
  const n = Math.round(secs / h);
  for (let i = 0; i < n; i++) {
    const evs = updatePlayer(p, inp({ ...hold, ...(i === 0 ? first : {}) }), ctx, h);
    for (const e of evs) out.push({ ...e, t: (i + 1) * h });
  }
  return out;
}
const has = (evs, type) => evs.some(e => e.type === type);
const hs = p => Math.hypot(p.body.vel.x, p.body.vel.z);
const grounded = (ink = 0) => { const p = createPlayer([0, HY, 0], ink); run(p, ctxOf(), 0.1); return p; };

test('jump within coyote window', () => {
  const ledge = { min: [-5, -1, -5], max: [5, 0, 5], kind: 'solid', id: 'l' };
  for (const [delay, expect] of [[0.08, true], [0.12, false]]) {
    const p = createPlayer([4.6, HY, 0], 0);
    const ctx = ctxOf({ blocks: [ledge] });
    run(p, ctx, 0.05);
    p.body.vel.x = 10;
    // walk off: run until we leave ground
    let t = 0; while (p.body.onGround || p.body.sinceGround === 0) { run(p, ctx, h, {}, { move: { x: 1, z: 0 } }); t++; if (t > 200) break; }
    run(p, ctx, delay - h, {}, { move: { x: 1, z: 0 } });
    const evs = run(p, ctx, 0.05, { jumpPressed: true }, { jumpHeld: true });
    assert.equal(has(evs, 'jump'), expect, `delay ${delay}`);
    assert.equal(p.ink, 0);
  }
});

test('jump buffer', () => {
  for (const [early, expect] of [[0.1, true], [0.15, false]]) {
    const p = createPlayer([0, 5, 0], 0);
    const ctx = ctxOf();
    // free fall from y=5 → find landing time first
    const probe = createPlayer([0, 5, 0], 0); let land = 0;
    while (!probe.body.onGround) { updatePlayer(probe, inp(), ctx, h); land += h; }
    run(p, ctx, land - early);
    const evs = run(p, ctx, early + 0.05, { jumpPressed: true }, { jumpHeld: true });
    assert.equal(has(evs, 'jump'), expect, `early ${early}`);
  }
});

test('strike kills target and grants ink and pop', () => {
  const p = grounded();
  const e = enemy(0, HY, -6);
  const ctx = ctxOf({ enemies: [e] });
  const evs = [];
  let after = null;
  for (let i = 0; i < Math.round((Math.max(TUNE.lungeTime, 6 / TUNE.lungeMaxSpeed) + 2 * h) / h); i++) {
    const r = updatePlayer(p, inp({ strikePressed: i === 0 }), ctx, h);
    evs.push(...r);
    if (!after && r.some(x => x.type === 'kill')) after = { vy: p.body.vel.y, hs: hs(p) };
  }
  assert.ok(has(evs, 'strike'));
  assert.ok(after, 'kill happened in time');
  assert.equal(e.alive, false);
  assert.equal(p.ink, 1);
  assert.ok(after.vy >= TUNE.strikePop - 1e-6, `vy ${after.vy}`);
  assert.ok(after.hs >= TUNE.strikeMinSpeed - 1e-6, `hs ${after.hs}`);
});

test('whiff with no target has cooldown', () => {
  const p = grounded();
  const ctx = ctxOf();
  assert.ok(has(run(p, ctx, 0.2, { strikePressed: true }), 'whiff'));
  assert.equal(has(run(p, ctx, 0.2, { strikePressed: true }), 'whiff'), false);
  run(p, ctx, 0.05);
  // 0.45 s since first whiff now
  assert.ok(has(run(p, ctx, h, { strikePressed: true }), 'whiff'));
});

test('ink caps at 3', () => {
  const p = grounded();
  for (let k = 0; k < 4; k++) {
    const { x, y, z } = p.body.pos;
    const e = enemy(x, y, z - 4);
    run(p, ctxOf({ enemies: [e] }), 0.25, { strikePressed: true });
    assert.equal(e.alive, false, `kill ${k}`);
  }
  assert.equal(p.ink, 3);
});

test('dash costs ink and moves 25 m/s', () => {
  const p = grounded(1);
  const ctx = ctxOf();
  const evs = run(p, ctx, h, { dashPressed: true, move: { x: 0, z: -1 } });
  assert.ok(has(evs, 'dash'));
  assert.equal(p.ink, 0);
  run(p, ctx, 0.08);
  assert.ok(p.dash && p.dash.t > 0);
  assert.ok(Math.abs(hs(p) - TUNE.dashSpeed) < 1e-6, `hs ${hs(p)}`);
  assert.ok(Math.abs(p.body.vel.y) < 1e-6, `vy ${p.body.vel.y}`);
  const p2 = grounded(0);
  const e2 = run(p2, ctx, h, { dashPressed: true });
  assert.ok(has(e2, 'noInk'));
  assert.equal(has(e2, 'dash'), false);
});

test('dash with no move input goes camera-forward', () => {
  const p = grounded(1);
  run(p, ctxOf(), 0.05, { dashPressed: true, forward: { x: 1, y: 0, z: 0 } }, { forward: { x: 1, y: 0, z: 0 } });
  assert.ok(p.body.vel.x > 24 && Math.abs(p.body.vel.z) < 1e-6, `vel ${JSON.stringify(p.body.vel)}`);
});

test('air jump costs ink once per airtime and strike resets it', () => {
  const p = grounded(2);
  const ctx = ctxOf();
  run(p, ctx, 0.15, { jumpPressed: true }, { jumpHeld: true });
  assert.ok(has(run(p, ctx, h, { jumpPressed: true }, { jumpHeld: true }), 'airJump'));
  assert.equal(p.ink, 1);
  assert.equal(has(run(p, ctx, 0.05, { jumpPressed: true }, { jumpHeld: true }), 'airJump'), false);
  const { x, y, z } = p.body.pos;
  const e = enemy(x, y, z - 4);
  run(p, ctxOf({ enemies: [e] }), 0.15, { strikePressed: true }, { jumpHeld: true });
  assert.equal(e.alive, false);
  assert.ok(has(run(p, ctx, h, { jumpPressed: true }, { jumpHeld: true }), 'airJump'));
});

test('slam breaks scribble floor and kills in 3 m', () => {
  const scrib = { min: [-3, -0.5, -3], max: [3, 0, 3], kind: 'scribble', id: 's' };
  const low = { min: [-20, -6, -20], max: [20, -5, 20], kind: 'solid', id: 'low' };
  const near = enemy(2.5, -5 + HY, 0), far = enemy(3.5, -5 + HY, 0);
  const ctx = { blocks: [scrib, low], enemies: [near, far], anchors: [] };
  const p = createPlayer([0, 3, 0], 1);
  run(p, ctx, 0.05);
  const evs = run(p, ctx, 2, { slamPressed: true });
  assert.ok(has(evs, 'breakFloor'));
  assert.equal(scrib.broken, true);
  const land = evs.find(e => e.type === 'slamLand');
  assert.ok(land, 'landed');
  assert.equal(land.kills.length, 1);
  assert.equal(near.alive, false);
  assert.equal(far.alive, true);
});

test('slam bounce when holding jump', () => {
  for (const held of [true, false]) {
    const p = createPlayer([0, 4, 0], 1);
    const ctx = ctxOf();
    run(p, ctx, 0.05);
    let vy = null;
    for (let i = 0; i < 240 && vy === null; i++) {
      const r = updatePlayer(p, inp({ slamPressed: i === 0, jumpHeld: held }), ctx, h);
      if (r.some(e => e.type === 'slamLand')) vy = p.body.vel.y;
    }
    if (held) assert.ok(vy >= TUNE.jumpVel, `vy ${vy}`); else assert.ok(vy <= 0, `vy ${vy}`);
  }
});

test('grapple pulls toward anchor', () => {
  const p = grounded(1);
  const a = { id: 'a', pos: { x: 0, y: HY + 6, z: -14 } };
  const d0v = { x: 0, y: 6, z: -14 }; const L = Math.hypot(6, 14);
  const fwd = { x: 0, y: d0v.y / L, z: d0v.z / L };
  const ctx = ctxOf({ anchors: [a] });
  const dist = () => Math.hypot(a.pos.x - p.body.pos.x, a.pos.y - p.body.pos.y, a.pos.z - p.body.pos.z);
  const d0 = dist();
  assert.ok(has(run(p, ctx, h, { grapplePressed: true, forward: fwd }, { forward: fwd }), 'grapple'));
  run(p, ctx, 0.3, {}, { forward: fwd });
  assert.ok(dist() < d0 - 5, `d0 ${d0} now ${dist()}`);
});

test('shielded enemy blocks strike', () => {
  const p = grounded();
  const e = enemy(0, HY, -6);
  const ctx = ctxOf({ enemies: [e], canStrike: () => false });
  const evs = run(p, ctx, 0.3, { strikePressed: true });
  assert.ok(has(evs, 'strike'));
  assert.equal(has(evs, 'kill'), false);
  assert.equal(e.alive, true);
  assert.equal(p.lunge, null);
});

test('falling into kill block causes death', () => {
  const kill = { min: [-5, -10, -5], max: [5, -2, 5], kind: 'kill', id: 'k' };
  const p = createPlayer([0, 0, 0], 0);
  const evs = run(p, ctxOf({ blocks: [kill] }), 1);
  assert.ok(has(evs, 'death'));
  assert.equal(p.dead, true);
});

test('lunge speed is capped so long strikes read as a dash, not a teleport', () => {
  const p = grounded();
  const e = enemy(0, HY, -11);
  const ctx = ctxOf({ enemies: [e] });
  run(p, ctx, 0.15, { strikePressed: true });
  assert.equal(e.alive, true, 'not there yet at 0.15 s');
  run(p, ctx, 0.15);
  assert.equal(e.alive, false, 'reached by 0.30 s');
});

test('shield rule is judged where the strike starts', () => {
  const p = createPlayer([0, 3.5, -2], 0);
  const e = enemy(0, HY, -5);
  // only strikes that begin from at least 1 m above are allowed
  const ctx = ctxOf({ enemies: [e], canStrike: (en, pos) => pos.y - en.pos.y >= 1 });
  const fwd = { x: 0, y: -0.6, z: -0.8 };
  run(p, ctx, 0.3, { strikePressed: true, forward: fwd }, { forward: fwd });
  assert.equal(e.alive, false);
});

test('after a kill you keep your pre-strike speed (min 16), not the lunge speed', () => {
  const p = grounded();
  const e = enemy(0, HY, -11);
  const ctx = ctxOf({ enemies: [e] });
  let after = null;
  for (let i = 0; i < 60 && !after; i++) {
    const r = updatePlayer(p, inp({ strikePressed: i === 0 }), ctx, h);
    if (r.some(x => x.type === 'kill')) after = hs(p);
  }
  assert.ok(Math.abs(after - TUNE.strikeMinSpeed) < 1e-6, `hs ${after}`);
  // with a running start of 20 m/s the 20 is kept
  const q = grounded(); q.body.vel.z = -20;
  const e2 = enemy(0, HY, q.body.pos.z - 8);
  let after2 = null;
  for (let i = 0; i < 60 && !after2; i++) {
    const r = updatePlayer(q, inp({ strikePressed: i === 0, move: { x: 0, z: -1 } }), ctxOf({ enemies: [e2] }), h);
    if (r.some(x => x.type === 'kill')) after2 = hs(q);
  }
  assert.ok(after2 > 18 && after2 < 21, `hs ${after2}`);
});

test('jump pressed just before landing buffers a ground jump instead of spending an Up Stroke', () => {
  const p = createPlayer([0, 4, 0], 3);
  const ctx = ctxOf();
  // fall until feet are ~0.6 m above the floor
  while (p.body.pos.y - HY > 0.64) updatePlayer(p, inp(), ctx, h);
  const evs = run(p, ctx, 0.2, { jumpPressed: true }, { jumpHeld: true });
  assert.equal(has(evs, 'airJump'), false);
  assert.ok(has(evs, 'jump'));
  assert.equal(p.ink, 3);
});

test('grapple exit is not cut by releasing jump', () => {
  const p = grounded(1);
  const a = { id: 'a', pos: { x: 0, y: HY + 4, z: -8 } };
  const L = Math.hypot(4, 8), fwd = { x: 0, y: 4 / L, z: -8 / L };
  const ctx = ctxOf({ anchors: [a] });
  run(p, ctx, h, { jumpPressed: true }, { jumpHeld: true, forward: fwd });     // jump first
  run(p, ctx, h, { grapplePressed: true }, { jumpHeld: true, forward: fwd });
  let exitVy = null;
  for (let i = 0; i < 120 && exitVy === null; i++) {
    updatePlayer(p, inp({ jumpHeld: false, forward: fwd }), ctx, h);          // Space released
    if (!p.grapple) exitVy = p.body.vel.y;
  }
  updatePlayer(p, inp({ jumpHeld: false, forward: fwd }), ctx, h);
  assert.ok(p.body.vel.y > exitVy * 0.75 - 1, `exit ${exitVy} now ${p.body.vel.y}`);
});

test('with Ink, a strike into a shield pierces it: kill, no bounce back, Ink spent then refunded', () => {
  const p = grounded(1); p.body.vel.z = -16;
  const e = { ...enemy(0, HY, -6), type: 'shield' };
  const ctx = ctxOf({ enemies: [e], canStrike: () => false });
  const evs = run(p, ctx, 0.3, { strikePressed: true }, { move: { x: 0, z: -1 } });
  assert.ok(has(evs, 'pierce'));
  assert.equal(e.alive, false);
  assert.equal(has(evs, 'blocked'), false);
  assert.equal(p.ink, 1, 'spent 1 to pierce, got 1 back for the kill');
  assert.ok(p.body.vel.z < -10, `still moving forward: ${p.body.vel.z}`);
});

test('dashing through any enemy, shields included, knocks it out and keeps the dash going', () => {
  const p = grounded(1);
  const e = { ...enemy(0, HY, -3), type: 'shield', facing: 0 };
  const ctx = ctxOf({ enemies: [e], canStrike: () => false });
  const evs = run(p, ctx, 0.2, { dashPressed: true, move: { x: 0, z: -1 } }, { move: { x: 0, z: -1 } });
  assert.equal(e.alive, false);
  const k = evs.find(x => x.type === 'kill');
  assert.equal(k.via, 'dash');
  assert.ok(p.body.pos.z < -3, `passed through: z ${p.body.pos.z}`);
});

// --- momentum carry: a kill launches you along the line of the strike ---
function strikeAt(p, e, extra = {}) {
  const ctx = ctxOf({ enemies: [e], ...extra });
  const dl = Math.hypot(e.pos.x - p.body.pos.x, e.pos.y - p.body.pos.y, e.pos.z - p.body.pos.z);
  const forward = { x: (e.pos.x - p.body.pos.x) / dl, y: (e.pos.y - p.body.pos.y) / dl, z: (e.pos.z - p.body.pos.z) / dl };
  let after = null;
  for (let i = 0; i < 120 && !after; i++) {
    const r = updatePlayer(p, inp({ strikePressed: i === 0, forward }), ctx, h);
    if (r.some(x => x.type === 'kill')) after = { vy: p.body.vel.y, hs: hs(p), speed: Math.hypot(p.body.vel.x, p.body.vel.y, p.body.vel.z) };
  }
  return after;
}

test('striking an enemy above you launches you upward', () => {
  const p = grounded();
  const after = strikeAt(p, enemy(0, HY + 5, -5));
  assert.ok(after, 'killed');
  assert.ok(after.vy >= TUNE.strikePop + 5, `vy ${after.vy}`);
  assert.ok(after.hs >= 6, `hs ${after.hs}`);
});

test('striking an enemy level with you keeps the old forward exit', () => {
  const p = grounded();
  const after = strikeAt(p, enemy(0, HY, -6));
  assert.ok(after.hs >= TUNE.strikeMinSpeed - 1e-6, `hs ${after.hs}`);
  assert.ok(after.vy >= TUNE.strikePop - 1e-6 && after.vy < TUNE.strikePop + 3, `vy ${after.vy}`);
});

test('strike exit speed is capped so it never gets out of hand', () => {
  const p = grounded();
  p.body.vel.z = -60;   // already flying very fast
  const after = strikeAt(p, enemy(0, HY + 4, -12));
  assert.ok(after.speed <= TUNE.strikeMaxExit + 1e-6, `speed ${after.speed}`);
  assert.ok(after.vy <= TUNE.strikeMaxUp + 1e-6, `vy ${after.vy}`);
});

test('running into a ledge just above your reach mantles you onto it', () => {
  const wall = { id: 'w', kind: 'solid', min: [-5, 0, -60], max: [5, 3, -6] };
  const p = createPlayer([0, HY, 0], 0);
  const ctx = ctxOf({ blocks: [floor, wall] });
  run(p, ctx, 0.1);
  const evs = run(p, ctx, 1.6, { jumpPressed: true }, { move: { x: 0, z: -1 }, jumpHeld: true });
  assert.ok(has(evs, 'mantle'), 'mantled');
  assert.ok(p.body.pos.y - HY >= 3 - 1e-3, `y ${p.body.pos.y}`);
});

test('a wall far above your reach is not mantled', () => {
  const wall = { id: 'w', kind: 'solid', min: [-5, 0, -10], max: [5, 8, -6] };
  const p = createPlayer([0, HY, 0], 0);
  const ctx = ctxOf({ blocks: [floor, wall] });
  run(p, ctx, 0.1);
  const evs = run(p, ctx, 1.6, { jumpPressed: true }, { move: { x: 0, z: -1 }, jumpHeld: true });
  assert.equal(has(evs, 'mantle'), false);
});

const air = () => { const p = createPlayer([0, 50, 0], TUNE.maxInk); return p; };   // high up, nothing to land on
const dashFwd = (p, ctx, secs) => run(p, ctx, secs, { dashPressed: true, move: { x: 0, z: -1 } }, { move: { x: 0, z: -1 } });

test('a dash right after a dash-kill restarts the dash (no stacking) and starts a little faster', () => {
  const p = grounded(2);
  const ctx = ctxOf({ enemies: [enemy(0, HY, -3)] });
  const evs = dashFwd(p, ctx, 0.12);
  assert.ok(evs.some(e => e.type === 'kill' && e.via === 'dash'), 'killed on the way through');
  dashFwd(p, ctx, h);
  assert.ok(p.dash.t <= TUNE.dashTime + 1e-9, `dash ${p.dash.t} is not longer than a normal dash`);
  assert.ok(Math.abs(hs(p) - (TUNE.dashSpeed + TUNE.dashChainBonus)) < 0.2, `starts at ${hs(p)}`);
});

test('the extra speed of a chained dash tapers during the dash and bleeds off after it, down to a normal dash', () => {
  const p = air(), ctx = ctxOf({ blocks: [] });
  dashFwd(p, ctx, 0.1); dashFwd(p, ctx, h);
  const peak = hs(p);
  assert.ok(peak > TUNE.dashSpeed + 1, `peak ${peak}`);
  run(p, ctx, TUNE.dashTime - 2 * h, {}, { move: { x: 0, z: -1 } });
  assert.ok(p.dash && hs(p) < peak - 0.5, `end of dash ${hs(p)} < peak ${peak}`);
  run(p, ctx, 0.6, {}, { move: { x: 0, z: -1 } });
  assert.ok(hs(p) <= TUNE.dashSpeed + 0.3, `after ${hs(p)}`);
  assert.ok(hs(p) >= TUNE.dashSpeed * 0.9, `momentum kept: ${hs(p)}`);
});

test('chained dashes stack speed only up to the cap', () => {
  const p = air(), ctx = ctxOf({ blocks: [] });
  let top = 0;
  for (let i = 0; i < 10; i++) { p.ink = TUNE.maxInk; dashFwd(p, ctx, h); top = Math.max(top, hs(p)); run(p, ctx, 0.1, {}, { move: { x: 0, z: -1 } }); }
  assert.ok(top <= TUNE.dashMaxSpeed + 1e-6 && top > TUNE.dashMaxSpeed - 1, `top ${top}`);
});

test('a fresh dash after a pause is a normal dash again', () => {
  const p = grounded(TUNE.maxInk), ctx = ctxOf();
  dashFwd(p, ctx, 0.1); run(p, ctx, 1.5);
  p.ink = 1; dashFwd(p, ctx, 0.05);
  assert.ok(Math.abs(hs(p) - TUNE.dashSpeed) < 1e-6, `fresh dash ${hs(p)}`);
});

test('a dash never slows you down: it starts from any faster speed you already had in that direction', () => {
  const p = air();
  p.body.vel.z = -40;
  dashFwd(p, ctxOf({ blocks: [] }), h);
  assert.ok(hs(p) >= 40 - 0.2 && hs(p) <= TUNE.dashMaxSpeed, `hs ${hs(p)}`);
});
