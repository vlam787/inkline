import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, restart, usesLeft } from '../src/sim/world.js';
import { TUNE } from '../src/sim/config.js';
import { ARENAS, SURV, waveSpec, EVENTS } from '../src/sim/survival.js';

const HY = TUNE.bodyHalf.y, h = 1 / 120;
const inp = (o = {}) => ({ move: { x: 0, z: 0 }, jumpPressed: false, jumpHeld: false, strikePressed: false,
  dashPressed: false, slamPressed: false, grapplePressed: false, grappleHeld: false, forward: { x: 0, y: 0, z: -1 }, ...o });
const steps = (w, secs, i = inp()) => { const out = []; for (let k = 0; k < Math.round(secs / h); k++) { out.push(...stepWorld(w, i, h)); if (w.state !== 'running') break; } return out; };
const has = (evs, t) => evs.some(e => e.type === t);
const arena = (seed = 7) => { const l = structuredClone(ARENAS[0]); l.survival.seed = seed; return createWorld(l); };
const start = w => steps(w, h, inp({ move: { x: 0.05, z: 0 } }));
const awake = (w, type) => w.enemies.filter(e => e.alive && (!type || e.type === type));
/** keep every enemy asleep and out of the way, so a test can look at one thing */
const calm = w => { for (const e of w.enemies) { e.alive = false; } w.surv.noSpawn = true; };

test('strike and deflect work in survival, but each has a cooldown so they cannot be spammed', () => {
  const w = arena(); start(w); calm(w);
  assert.equal(usesLeft(w, 'strike'), Infinity); assert.equal(usesLeft(w, 'deflect'), Infinity);
  for (const [press, ev, cd] of [['strikePressed', ['strike', 'whiff'], 'strikeCooldown'], ['deflectPressed', ['deflectSwing'], 'deflectCooldown']]) {
    let evs = steps(w, h, inp({ [press]: true }));
    assert.ok(evs.some(e => ev.includes(e.type)), `${press} works`);
    evs = steps(w, h, inp({ [press]: true }));
    assert.ok(!evs.some(e => ev.includes(e.type)), `${press} too soon`); assert.ok(has(evs, press === 'strikePressed' ? 'strikeWait' : 'deflectWait'));
    steps(w, SURV[cd] + 0.05);
    evs = steps(w, h, inp({ [press]: true }));
    assert.ok(evs.some(e => ev.includes(e.type)), `${press} ready again`);
  }
  assert.ok(!has(steps(w, h, inp({ strikePressed: true, deflectPressed: true })), 'forbidden'));
});

test('a strike kills a mite in reach', () => {
  const w = arena(); start(w); calm(w);
  const m = w.enemies.find(e => e.type === 'mite'), p = w.player.body.pos;
  m.alive = true; m.stun = 0; m.pos = { x: p.x, y: p.y, z: p.z - 5 }; m.base = { ...m.pos };
  const evs = steps(w, 0.4, inp({ strikePressed: true }));
  assert.ok(evs.some(e => e.type === 'kill' && e.enemy === m), 'killed'); assert.equal(m.alive, false);
  assert.equal(w.state, 'running'); assert.equal(w.surv.kills, 1);
});

test('waves ramp up slowly: more, faster and new kinds, but never all at once', () => {
  const a = waveSpec(1), b = waveSpec(5), c = waveSpec(20), z = waveSpec(200);
  assert.ok(a.quota < b.quota && b.quota < c.quota);
  assert.ok(a.speedMul === 1 && b.speedMul > a.speedMul && b.speedMul < 1.25, `speed ${b.speedMul}`);
  assert.ok(z.speedMul <= 1.7 && z.cap <= 40 && z.interval >= 0.4, 'capped');
  assert.equal(a.mix.spitter || 0, 0); assert.equal(a.mix.charger || 0, 0);
  assert.ok(!waveSpec(5).mix.hunter && waveSpec(6).mix.hunter > 0);
  assert.ok(waveSpec(3).mix.charger > 0 && waveSpec(4).mix.splitter > 0);
  const w = arena(); start(w);
  assert.ok(awake(w).length <= 2, 'they trickle in');
  steps(w, 4); assert.ok(awake(w).length >= 2);
});

test('clearing a wave gives a breather, then the next one starts', () => {
  const w = arena(); start(w);
  steps(w, 1);
  w.surv.toSpawn = 0; for (const e of w.enemies) e.alive = false;
  let evs = steps(w, h * 3);
  assert.ok(has(evs, 'waveClear'));
  evs = steps(w, SURV.rest + 0.1);
  const wv = evs.find(e => e.type === 'wave'); assert.ok(wv); assert.equal(wv.n, 2);
});

test('mites close in on you', () => {
  const w = arena(); start(w); steps(w, 3);
  const p = w.player.body.pos, d = () => Math.min(...awake(w, 'mite').map(e => Math.hypot(e.pos.x - p.x, e.pos.z - p.z)));
  const d0 = d(); steps(w, 1);
  assert.ok(d() < d0 - 3, `${d0} -> ${d()}`);
});

/** wake one enemy of a type at an offset from the player, everything else asleep */
function lone(type, off = [0, 0, -10]) {
  const w = arena(); start(w); calm(w);
  const e = w.enemies.find(x => x.type === type), p = w.player.body.pos;
  e.alive = true; e.stun = 0; e.t = 0; e.cs = null; e.pos = { x: p.x + off[0], y: p.y + off[1], z: p.z + off[2] }; e.base = { ...e.pos };
  return { w, e, p };
}

test('a splitter breaks into two small mites when killed', () => {
  const { w, e } = lone('splitter', [0, 0, -5]);
  let evs = stepWorld(w, inp({ strikePressed: true }), h);
  for (let k = 0; k < 60 && !evs.some(x => x.type === 'kill'); k++) evs = stepWorld(w, inp(), h);
  assert.ok(evs.some(x => x.type === 'kill' && x.enemy === e));
  const small = awake(w, 'mite').filter(m => m.small);
  assert.equal(small.length, 2);
  for (const m of small) assert.ok(Math.hypot(m.pos.x - e.pos.x, m.pos.z - e.pos.z) < 2, 'born where it died');
});

test('a charger winds up (a tell you can see), then charges fast in a straight line, then tires', () => {
  const { w, e } = lone('charger', [0, 0, -11]);
  const seen = new Set(); let top = 0;
  for (let k = 0; k < 400 && w.state === 'running'; k++) { const x0 = e.pos.x, z0 = e.pos.z; stepWorld(w, inp(), h); seen.add(e.cs); top = Math.max(top, Math.hypot(e.pos.x - x0, e.pos.z - z0) / h); if (e.cs === 'tired') break; }
  assert.ok(seen.has('wind') && seen.has('charge'), [...seen].join());
  assert.ok(top > 15, `charge speed ${top}`);
});

test('a hunter heads for where you are going, not where you are', () => {
  const { w, e, p } = lone('hunter', [0, 1.5, -20]);
  w.player.body.vel = { x: 9, y: 0, z: 0 };
  const x0 = e.pos.x; stepWorld(w, inp({ move: { x: 1, z: 0 } }), h * 4);
  for (let k = 0; k < 20; k++) stepWorld(w, inp({ move: { x: 1, z: 0 } }), h);
  assert.ok(e.pos.x - x0 > (p.x - x0) * 0.2 || e.pos.x > p.x - 1, 'leads you');
  assert.ok(e.pos.x > x0, 'moves toward your heading');
});

test('standing still too long sets the swarm on you', () => {
  const w = arena(); start(w); calm(w);
  let evs = steps(w, SURV.campTime + 0.5);
  assert.ok(has(evs, 'camping')); assert.ok(w.surv.camping);
  w.player.body.pos.x += SURV.campRadius + 2;
  steps(w, h * 2);
  assert.equal(w.surv.camping, false);
});

test('about once a minute something happens, then it passes', () => {
  const w = arena(); start(w); calm(w);
  w.surv.t = 59.9; w.surv.nextEvent = 60;
  const evs = steps(w, 0.3);
  const s = evs.find(e => e.type === 'surge'); assert.ok(s); assert.ok(EVENTS.includes(s.kind), s.kind);
  assert.ok(w.surv.event);
  steps(w, SURV.eventTime + 0.2);
  assert.equal(w.surv.event, null);
});

test('low gravity: you fall slower', () => {
  const fall = low => { const w = arena(); start(w); calm(w); if (low) w.surv.event = { kind: 'lowGravity', t: 99 }; w.surv.nextEvent = 1e9;
    const b = w.player.body; b.pos = { x: 0, y: 30, z: 30 }; b.vel = { x: 0, y: 0, z: 0 }; b.onGround = false; steps(w, 0.5); return 30 - b.pos.y; };
  assert.ok(fall(true) < fall(false) * 0.7);
});

test('touching one side-on is the end of the run', () => {
  const w = arena(); start(w); calm(w);
  const m = w.enemies.find(e => e.type === 'mite'); m.alive = true; m.stun = 0;
  const p = w.player.body.pos; m.pos = { x: p.x + 0.5, y: p.y, z: p.z }; m.base = { ...m.pos };
  const evs = steps(w, 0.05);
  assert.ok(has(evs, 'caught')); assert.equal(w.state, 'dead');
});

/** drop the player onto a lone mite from just above, slamming or not; returns the events and the world */
function dropOnto(slam) {
  const w = arena(); start(w); calm(w);
  const m = w.enemies.find(e => e.type === 'mite'); m.alive = true;
  const b = w.player.body; b.pos = { x: 0, y: 6, z: 30 }; b.vel = { x: 0, y: -2, z: 0 }; b.onGround = false;
  m.pos = { x: 0, y: 4.2, z: 30 }; m.base = { ...m.pos }; m.stun = 0;
  if (slam) steps(w, h, inp({ slamPressed: true }));
  let evs = []; for (let k = 0; k < 120 && !has(evs, 'bounce') && w.state === 'running'; k++) { m.pos.y = 4.2; evs = evs.concat(stepWorld(w, inp(), h)); }
  return { w, m, evs, b };
}

test('only a Slam bounces you off one: it lives, dazed, and you go high', () => {
  const { w, m, evs, b } = dropOnto(true);
  const bounce = evs.find(e => e.type === 'bounce');
  assert.ok(bounce); assert.equal(bounce.big, true);
  assert.ok(b.vel.y >= SURV.slamBounce - 1, `vel ${b.vel.y}`);
  assert.equal(m.alive, true); assert.ok(m.stun > 0);
  assert.equal(w.state, 'running');
});

test('just landing on one (no Slam) is touching it: the run ends', () => {
  const { w, evs } = dropOnto(false);
  assert.ok(!has(evs, 'bounce'));
  assert.ok(has(evs, 'caught')); assert.equal(w.state, 'dead');
});

test('the Slam has a cooldown: a second one too soon does nothing, then it is ready again', () => {
  const w = arena(); start(w); calm(w);
  const b = w.player.body, air = () => { b.pos.y = 12; b.vel.y = 0; b.onGround = false; w.player.slamming = false; };
  air(); steps(w, h, inp({ slamPressed: true }));
  assert.ok(w.player.slamming, 'first slam');
  air(); const evs = steps(w, h, inp({ slamPressed: true }));
  assert.ok(!w.player.slamming, 'too soon'); assert.ok(has(evs, 'slamWait'));
  steps(w, SURV.slamCooldown); air(); steps(w, h, inp({ slamPressed: true }));
  assert.ok(w.player.slamming, 'ready again');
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

test('the floor is tiles; random tiles and platforms crack (with a warning) and fall away, different each run', () => {
  const w = arena(5); start(w); calm(w);
  const tiles = w.blocks.filter(b => b.id.startsWith('tile'));
  assert.ok(tiles.length >= 64);
  let evs = steps(w, 70);
  const cracked = evs.filter(e => e.type === 'tileCrack'), fell = evs.filter(e => e.type === 'tileFall');
  assert.ok(cracked.length >= 4, `cracked ${cracked.length}`); assert.ok(fell.length >= 3);
  for (const f of fell) assert.ok(f.block.broken);
  assert.ok(!w.blocks.find(b => b.id === 'tower').broken, 'the tower stays');
  const order = seed => { const v = arena(seed); start(v); calm(v); return steps(v, 70).filter(e => e.type === 'tileCrack').map(e => e.block.id).join(); };
  assert.notEqual(order(5), order(9));
  restart(w); start(w);
  assert.ok(w.blocks.every(b => !b.broken), 'a restart makes the floor whole');
});

test('a restart puts the platforms and the swarm back', () => {
  const w = arena(); start(w); steps(w, 5);
  restart(w); start(w);
  const lift = w.blocks.find(b => b.id === 'liftN'), def = ARENAS[0].blocks.find(b => b.id === 'liftN');
  assert.ok(Math.abs(lift.max[1] - (def.max[1] + def.move.base + Math.sin(def.move.phase) * def.move.amp)) < 0.2);
  assert.ok(awake(w).length <= 2); assert.equal(w.surv.wave, 1); assert.equal(w.surv.kills, 0);
  assert.ok(w.time < 0.05);
});

test('the same inputs and seed give the same run', () => {
  const run = () => { const w = arena(); start(w); steps(w, 6, inp({ move: { x: 0.3, z: -1 } })); return JSON.stringify([w.player.body.pos, w.enemies.map(e => e.alive && [e.pos.x, e.pos.z])]); };
  assert.equal(run(), run());
});

test('without a fixed seed each run is different', () => {
  const l = structuredClone(ARENAS[0]); delete l.survival.seed;
  const a = createWorld(l).surv.seed, b = createWorld(structuredClone(l)).surv.seed;
  assert.notEqual(a, b);
});

test('the Dash is weaker in Survival and Inkstorm than in the stages', async () => {
  const { STORMS } = await import('../src/sim/inkstorm.js');
  const { LEVELS } = await import('../src/sim/levels.js');
  // dash straight along open floor from standing; how far does it carry in its first 0.25 s?
  const reach = l => {
    const w = createWorld(structuredClone(l)); if (l.survival) { l.survival.seed = 3; }
    steps(w, h, inp({ move: { x: 0.05, z: 0 } }));
    for (const e of w.enemies) e.alive = false; if (w.surv) w.surv.noSpawn = true;
    w.player.body.vel = { x: 0, y: 0, z: 0 };
    const p0 = { ...w.player.body.pos }, f = { x: 0, y: 0, z: -1 };
    steps(w, h, inp({ dashPressed: true, forward: f }));
    let top = 0; for (let k = 0; k < 30; k++) { steps(w, h, inp({ forward: f })); top = Math.max(top, Math.hypot(w.player.body.vel.x, w.player.body.vel.z)); }
    return { top, far: Math.hypot(w.player.body.pos.x - p0.x, w.player.body.pos.z - p0.z) };
  };
  const stage = reach(LEVELS.find(l => !l.tutorial)), surv = reach(ARENAS[0]), storm = reach(STORMS[0]);
  assert.ok(Math.abs(stage.top - TUNE.dashSpeed) < 0.5, `stage dash ${stage.top}`);
  for (const [name, r] of [['survival', surv], ['inkstorm', storm]]) {
    assert.ok(Math.abs(r.top - TUNE.dashSpeed * SURV.dashScale) < 0.5, `${name} dash ${r.top.toFixed(1)} m/s`);
    assert.ok(r.far < stage.far * 0.8, `${name} carries ${r.far.toFixed(1)} m against ${stage.far.toFixed(1)}`);
  }
});

test('the swarm moves with purpose: mites start near a jog and top out close to a run', () => {
  assert.ok(SURV.mite.speed0 >= 6.5, `mite start ${SURV.mite.speed0}`);
  assert.ok(SURV.mite.speedMax >= 12 && SURV.mite.speedMax < TUNE.groundSpeed, `mite max ${SURV.mite.speedMax}`);
  assert.ok(SURV.charger.speed >= 5 && SURV.spitter.speed >= 5);
});

/** one mite against a player who never fights and just runs laps round the edge: seconds until caught (or Infinity in 40 s) */
function lapDuel(wave, from) {
  const w = arena(5); start(w); w.surv.crackT = Infinity; calm(w); w.surv.wave = wave;
  const m = w.enemies.find(e => e.type === 'mite'); m.alive = true; m.stun = 0; m.pos = { ...from }; m.base = { ...from };
  for (let k = 0; k < 40 * 120; k++) {
    const p = w.player.body.pos, r = Math.hypot(p.x, p.z) || 1;
    // round anticlockwise, steering back to a 34 m ring
    let mx = -p.z / r + (34 - r) / r * p.x / 10, mz = p.x / r + (34 - r) / r * p.z / 10; const ml = Math.hypot(mx, mz); mx /= ml; mz /= ml;
    if (stepWorld(w, inp({ move: { x: mx, z: mz }, forward: { x: mx, y: 0, z: mz } }), h).some(e => e.type === 'death')) return k * h;
  }
  return Infinity;
}
test('running laps round the edge does not save you: you run slower here and the mites cut you off', () => {
  const cases = [[1, { x: 0, y: 1, z: 0 }], [1, { x: 0, y: 1, z: 20 }], [3, { x: 0, y: 1, z: 0 }], [6, { x: 0, y: 1, z: 20 }]];
  for (const [wave, from] of cases) { const t = lapDuel(wave, from); assert.ok(t < 20, `wave ${wave}: still running after ${t} s`); }
  // the old tuning (full speed, mites aiming where you are) let you run laps for ever: this test catches that coming back
  const was = { run: SURV.runScale, lead: SURV.mite.lead };
  SURV.runScale = 1; SURV.mite.lead = 0;
  try { for (const [wave, from] of cases) assert.equal(lapDuel(wave, from), Infinity, 'the old tuning could be outrun'); }
  finally { SURV.runScale = was.run; SURV.mite.lead = was.lead; }
});
