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
  run(p, ctx, h, { grapplePressed: true }, { jumpHeld: true, grappleHeld: true, forward: fwd });
  run(p, ctx, 0.3, {}, { jumpHeld: false, grappleHeld: true, forward: fwd });  // Space released mid-swing
  updatePlayer(p, inp({ forward: fwd }), ctx, h);                              // let go of E
  const exitVy = p.body.vel.y;
  updatePlayer(p, inp({ forward: fwd }), ctx, h);
  assert.ok(p.body.vel.y > exitVy - 1, `exit ${exitVy} now ${p.body.vel.y}`);
});

test('with Ink, a strike into a shield pierces it: kill, no bounce back, and the Ink is spent (no refund)', () => {
  const p = grounded(1); p.body.vel.z = -16;
  const e = { ...enemy(0, HY, -6), type: 'shield' };
  const ctx = ctxOf({ enemies: [e], canStrike: () => false });
  const evs = run(p, ctx, 0.3, { strikePressed: true }, { move: { x: 0, z: -1 } });
  assert.ok(has(evs, 'pierce'));
  assert.equal(e.alive, false);
  assert.equal(has(evs, 'blocked'), false);
  assert.equal(p.ink, 0, 'breaking the shield drains the Ink; this kill gives none back');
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

test('a thin wall (a course edge) is never mantled: jumping and dashing at it cannot carry you over', () => {
  // Switchback's side wall: 3 m tall, 0.6 m thick, with more course beyond it
  const wall = { id: 'w', kind: 'solid', min: [-5, 0, -6.6], max: [5, 3, -6] };
  const beyond = { id: 'b', kind: 'solid', min: [-5, -1, -30], max: [5, 0, -6.6] };
  const p = createPlayer([0, HY, 0], TUNE.maxInk);
  const ctx = ctxOf({ blocks: [floor, wall, beyond] });
  run(p, ctx, 0.1);
  let evs = run(p, ctx, 0.35, { jumpPressed: true }, { move: { x: 0, z: -1 }, jumpHeld: true });
  evs = evs.concat(run(p, ctx, 1.2, { dashPressed: true }, { move: { x: 0, z: -1 } }));
  assert.equal(has(evs, 'mantle'), false);
  assert.ok(p.body.pos.z > -6 + 0.29, `stayed on this side: z ${p.body.pos.z}`);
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


// ---------- grappling hook: walls and rings, a real swinging rope ----------
const sky = (ink = 1) => { const p = createPlayer([0, 20, 0], ink); return p; };   // in the air, high over the floor
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const wall = { min: [-20, 0, -30], max: [20, 40, -29], kind: 'solid', id: 'wall' };   // a tall wall 29 m ahead
const aimAt = (from, to) => { const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };

test('the hook catches a wall where you aim, and costs no Ink', () => {
  const p = grounded(0), ctx = ctxOf({ blocks: [floor, { ...wall, min: [-20, 0, -21], max: [20, 40, -20] }] });
  const fwd = aimAt(p.body.pos, { x: 0, y: 12, z: -20 });
  const evs = run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  assert.ok(has(evs, 'grapple'));
  assert.ok(Math.abs(p.grapple.point.z + 20) < 0.05 && Math.abs(p.grapple.point.y - 12) < 0.6, JSON.stringify(p.grapple.point));
  assert.equal(p.ink, 0);
  assert.equal(has(evs, 'noInk'), false);
});

test('aiming at empty sky or a wall out of range hooks nothing and spends nothing', () => {
  for (const blocks of [[floor], [floor, { ...wall, min: [-20, 0, -(TUNE.grappleRange + 6)], max: [20, 40, -(TUNE.grappleRange + 5)] }]]) {
    const p = grounded(1);
    const evs = run(p, ctxOf({ blocks }), h, { grapplePressed: true, forward: { x: 0, y: 0.2, z: -0.98 } }, { grappleHeld: true });
    assert.equal(has(evs, 'grapple'), false); assert.equal(p.grapple, null); assert.equal(p.ink, 1);
  }
});

test('the rope never stretches, and it slowly reels in: its length is not fixed', () => {
  const p = sky(), ctx = ctxOf({ blocks: [floor, { ...wall, min: [-20, 0, -21], max: [20, 40, -20] }] });
  const fwd = aimAt(p.body.pos, { x: 0, y: 28, z: -20 });
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  const L0 = p.grapple.len;
  for (let i = 0; i < 120; i++) { run(p, ctx, h, {}, { grappleHeld: true, forward: fwd }); assert.ok(dist3(p.body.pos, p.grapple.point) <= p.grapple.len + 0.08); }
  assert.ok(p.grapple.len < L0 - 3, `reeled ${L0} -> ${p.grapple.len}`);
  assert.ok(p.grapple.len >= TUNE.ropeMin);
});

// a beam overhead: hooking its underside gives a free pendulum (the hook point is ~ (0, 20, -10))
const beam = { min: [-30, 20, -10.5], max: [30, 21, -9.5], kind: 'solid', id: 'beam' };
const hookBeam = () => {
  const p = createPlayer([0, 12, 0], 1), ctx = ctxOf({ blocks: [floor, beam] });
  const fwd = aimAt({ x: 0, y: 12.6, z: 0 }, { x: 0, y: 20, z: -10 });
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  assert.ok(p.grapple && !p.grapple.anchor, 'hooked the beam');
  return { p, ctx, point: p.grapple.point };
};

test('it swings in an arc: from behind the hook you sweep under it and rise up the far side', () => {
  const { p, ctx, point } = hookBeam();
  let minY = Infinity, passed = false, roseAfter = false;
  for (let i = 0; i < 240 && p.grapple; i++) {
    run(p, ctx, h, {}, { grappleHeld: true, forward: { x: 0, y: 0, z: -1 } });
    const y = p.body.pos.y; minY = Math.min(minY, y);
    if (p.body.pos.z < point.z - 2) passed = true;
    if (passed && y > minY + 2) roseAfter = true;
  }
  assert.ok(minY < point.y - 6, `swung low under the hook: ${minY}`);
  assert.ok(passed && roseAfter, 'swung through and up the far side');
});

test('where you face steers the swing', () => {
  const side = sign => {
    const { p, ctx } = hookBeam();
    run(p, ctx, 0.8, {}, { grappleHeld: true, forward: { x: sign * 0.7, y: 0, z: -0.7 } });
    return p.body.pos.x;
  };
  assert.ok(side(1) > 1 && side(-1) < -1, `${side(1)} ${side(-1)}`);
});

test('letting go of E releases the rope and keeps your momentum; jumping off adds a boost', () => {
  const swing = () => { const p = createPlayer([0, 12, 0], 1), anchor = { id: 'r', pos: { x: 0, y: 20, z: -10 } }, ctx = ctxOf({ anchors: [anchor] });
    const fwd = aimAt(p.body.pos, anchor.pos); run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
    run(p, ctx, 0.5, {}, { grappleHeld: true, forward: { x: 0, y: 0, z: -1 } }); return { p, ctx }; };
  let { p, ctx } = swing(); const v0 = { ...p.body.vel };
  run(p, ctx, h);
  assert.equal(p.grapple, null);
  assert.ok(Math.abs(p.body.vel.z - v0.z) < 1.5, `kept speed ${v0.z} -> ${p.body.vel.z}`);
  ({ p, ctx } = swing()); const vy0 = p.body.vel.y;
  const evs = run(p, ctx, h, { jumpPressed: true }, { jumpHeld: true, grappleHeld: true });
  assert.equal(p.grapple, null); assert.ok(has(evs, 'grappleJump'));
  assert.ok(p.body.vel.y > vy0 + TUNE.ropeJumpBoost * 0.8, `boost ${vy0} -> ${p.body.vel.y}`);
});

test('a ring in your aim cone wins over the wall behind it', () => {
  const p = grounded(1), anchor = { id: 'r', pos: { x: 0, y: 8, z: -12 } };
  const ctx = ctxOf({ anchors: [anchor], blocks: [floor, { ...wall, min: [-20, 0, -21], max: [20, 40, -20] }] });
  const fwd = aimAt(p.body.pos, { x: 0.6, y: 8, z: -12 });
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  assert.equal(p.grapple.anchor, anchor);
  assert.deepEqual(p.grapple.point, anchor.pos);
});

test('hookAim shows where the hook would catch: the wall under the crosshair, or nothing', () => {
  const p = grounded(1), ctx = ctxOf({ blocks: [floor, { ...wall, min: [-20, 0, -21], max: [20, 40, -20] }] });
  run(p, ctx, h, {}, { forward: aimAt(p.body.pos, { x: 0, y: 8, z: -20 }) });
  assert.ok(p.hookAim && Math.abs(p.hookAim.z + 20) < 0.05, JSON.stringify(p.hookAim));
  run(p, ctx, h, {}, { forward: { x: 0, y: 0.2, z: 0.98 } });           // facing away, at the sky
  assert.equal(p.hookAim, null);
});


test('the hook has a short cooldown after you let go', () => {
  const p = grounded(0), ctx = ctxOf({ blocks: [floor, { ...wall, min: [-20, 0, -21], max: [20, 40, -20] }] });
  const fwd = aimAt(p.body.pos, { x: 0, y: 12, z: -20 });
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  run(p, ctx, h, {}, { forward: fwd });                                          // let go
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  assert.equal(p.grapple, null, 'too soon');
  run(p, ctx, TUNE.grappleCooldown, {}, { forward: fwd });
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  assert.ok(p.grapple, 'ready again');
});

test('rings ignore the hook cooldown, so ring chains still flow', () => {
  const p = grounded(0), a1 = { id: 'r1', pos: { x: 0, y: 6, z: -8 } }, ctx = ctxOf({ anchors: [a1] });
  const fwd = aimAt(p.body.pos, a1.pos);
  run(p, ctx, h, { grapplePressed: true, forward: fwd }, { grappleHeld: true, forward: fwd });
  run(p, ctx, h, {}, { forward: fwd });
  run(p, ctx, h, { grapplePressed: true, forward: aimAt(p.body.pos, a1.pos) }, { grappleHeld: true, forward: aimAt(p.body.pos, a1.pos) });
  assert.ok(p.grapple && p.grapple.anchor === a1);
});

// ---------- cracked walls: a Dash (or a dash-strike) smashes through, anything else stops at them ----------
const crackWall = () => ({ min: [-4, 0, -6.5], max: [4, 5, -6], kind: 'crack', id: 'crack' });

test('a Dash Line smashes through a cracked wall and keeps going', () => {
  const p = grounded(1), w = crackWall(), ctx = ctxOf({ blocks: [floor, w] });
  const evs = run(p, ctx, 0.5, { dashPressed: true }, { move: { x: 0, z: -1 } });
  assert.ok(w.broken, 'broken');
  assert.ok(has(evs, 'breakWall'));
  assert.ok(p.body.pos.z < -8, `went through: ${p.body.pos.z}`);
});

test('a Dash that runs out just short of a cracked wall still breaks it on the speed it carries', () => {
  // dash 9.5 m before the wall: the dash itself is over (about 6 m) before you get there, its speed isn't
  const p = grounded(1), w = { min: [-4, 0, -12.5], max: [4, 5, -12], kind: 'crack', id: 'crack' }, ctx = ctxOf({ blocks: [floor, w] });
  p.body.pos.z = -2.5;
  run(p, ctx, 0.6, { dashPressed: true }, { move: { x: 0, z: -1 } });
  assert.ok(w.broken, `broken (at ${p.body.pos.z.toFixed(1)})`);
});

test('running into a cracked wall does not break it', () => {
  const p = grounded(1), w = crackWall(), ctx = ctxOf({ blocks: [floor, w] });
  run(p, ctx, 1.2, {}, { move: { x: 0, z: -1 } });
  assert.ok(!w.broken);
  assert.ok(p.body.pos.z > -6, `stopped: ${p.body.pos.z}`);
});

test('a dash-strike at an enemy behind a cracked wall... the wall blocks sight, so no target; a Dash still opens it', () => {
  const p = grounded(1), w = crackWall(), e = enemy(0, HY, -10), ctx = ctxOf({ blocks: [floor, w], enemies: [e] });
  run(p, ctx, h);
  assert.equal(p.target, null, 'no strike through a wall');
});
