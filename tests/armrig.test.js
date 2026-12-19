import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARM, POSES, FIST_POSES, CUTS, FOLLOW, mirror, swingAlong, swingPose, armFor, shoulderOf, frameOf, dot, norm } from '../src/view/armrig.js';
import { inspectPlan, sampleTrack, looseAt } from '../src/view/inspect.js';
import { MOVESETS, CUT_NAMES } from '../src/movesets.js';
import { WEAPONS } from '../src/weapons.js';

const ids = WEAPONS.map(w => w.id);
const FIST = new Set(['fists', 'claws']);
const deg = r => r * 180 / Math.PI;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const cutFor = (id, name) => (FIST.has(id) && CUTS[name + 'Fist']) || CUTS[name];
const poseFor = (id, name) => (FIST.has(id) && FIST_POSES[name]) || POSES[name];

/** every pose a hand holding `id` takes: its stances, every frame of its cuts, its inspects (solo and pair) */
function* posesOf(id) {
  for (const k of Object.keys(POSES)) yield [`${k}`, poseFor(id, k)];
  const ms = MOVESETS[id];
  for (const c of new Set([...ms.cuts, ms.pair, ms.guard, 'plunge', 'thrust', 'overhead', 'cross'])) {
    const [from, to] = cutFor(id, c);
    for (let u = 0; u <= 1 + FOLLOW + 1e-9; u += 0.02) yield [`${c} u=${u.toFixed(2)}`, swingPose(from, to, u, ms.arc)];
  }
  for (const plan of [inspectPlan(id, id), inspectPlan('blade', id)]) for (let t = 0; t <= plan.dur; t += 0.02) yield [`inspect t=${t.toFixed(2)}`, sampleTrack(plan.R, t)];
}

test('every cut a weapon can name has poses', () => {
  for (const c of CUT_NAMES) assert.ok(CUTS[c], c);
  for (const id of ids) for (const c of [...MOVESETS[id].cuts, MOVESETS[id].pair, MOVESETS[id].guard]) assert.ok(cutFor(id, c), `${id} ${c}`);
});

test('the arms stay on: every pose, swing frame and inspect frame is reached from the shoulder by an unbroken arm', () => {
  for (const id of ids) for (const sx of [1, -1]) for (const [name, pose0] of posesOf(id)) {
    const pose = sx === 1 ? pose0 : mirror(pose0), a = armFor(pose, FIST.has(id), sx), at = `${id} ${sx > 0 ? 'R' : 'L'} ${name}`;
    // the shoulder barely moves from its place (it can roll forward a little on a long reach)
    assert.ok(dist(a.S, shoulderOf(sx)) <= ARM.protract + 1e-9, `${at}: shoulder moved ${dist(a.S, shoulderOf(sx)).toFixed(3)}`);
    // both bones keep their length (bar a slight stretch at the very end of a lunge) and meet at the elbow
    assert.ok(a.stretch <= 1.03, `${at}: arm stretched ${a.stretch.toFixed(3)}`);
    assert.ok(Math.abs(dist(a.S, a.E) - ARM.upper * a.stretch) < 1e-6, `${at}: upper arm`);
    assert.ok(Math.abs(dist(a.E, a.W) - ARM.fore * a.stretch) < 1e-6, `${at}: forearm`);
  }
});

test('the hand always faces the way its arm lets it: the wrist never bends back on the forearm', () => {
  // the drawn hand is held to ARM.bendMax; the poses themselves stay close to that, so it never has to turn far
  for (const id of ids) for (const [name, pose] of posesOf(id)) {
    const a = armFor(pose, FIST.has(id), 1);
    assert.ok(deg(a.bend) <= 70, `${id} ${name}: wrist bent ${deg(a.bend).toFixed(0)} degrees off the forearm`);
  }
});

test('the elbow stays below the hand, out of the middle of the view', () => {
  for (const id of ids) for (const [name, pose] of posesOf(id)) {
    const a = armFor(pose, FIST.has(id), 1);
    assert.ok(a.E[1] <= a.W[1] - 0.05 || a.E[1] <= -0.24, `${id} ${name}: elbow at y ${a.E[1].toFixed(2)}, wrist at ${a.W[1].toFixed(2)}`);
    assert.ok(a.E[0] > -0.08, `${id} ${name}: elbow swung right across to the other side (x ${a.E[0].toFixed(2)})`);   // a backhand wind-up brings it to the middle, no further
  }
});

test('a cut runs on one smooth curve: no jumps, a short follow-through past the end, and it settles exactly on it', () => {
  assert.equal(swingAlong(0), 0);
  assert.equal(swingAlong(1), 1);
  assert.ok(Math.abs(swingAlong(1 + FOLLOW) - 1) < 1e-9);
  let peak = 0, prev = 0, prevV = null;
  const h = 1e-3;
  for (let u = h; u <= 1 + FOLLOW + 1e-9; u += h) {
    const e = swingAlong(u), vel = (e - prev) / h;
    peak = Math.max(peak, e);
    if (prevV !== null) assert.ok(Math.abs(vel - prevV) < 0.05, `speed jumps at u=${u.toFixed(3)} (${prevV.toFixed(2)} -> ${vel.toFixed(2)})`);
    prev = e; prevV = vel;
  }
  assert.ok(peak > 1.03 && peak < 1.12, `follow-through peak ${peak}`);
  // it leaves the wind-up already moving, and lands with the speed the follow-through carries on with
  assert.ok((swingAlong(0.01) - swingAlong(0)) / 0.01 > 0.4);
});

test('the weapon turns smoothly through every cut: tip and edge never flip, and stay square to each other', () => {
  for (const c of Object.keys(CUTS)) {
    const [from, to] = CUTS[c];
    let last = null;
    for (let u = 0; u <= 1 + FOLLOW + 1e-9; u += 0.01) {
      const p = swingPose(from, to, u, 0.15);
      assert.ok(Math.abs(dot(p.tip, p.edge)) < 1e-6, `${c} u=${u}: edge not square to the tip`);
      if (last) {
        const dt = deg(Math.acos(Math.min(1, dot(p.tip, last.tip)))), de = deg(Math.acos(Math.min(1, dot(p.edge, last.edge))));
        assert.ok(dt < 6 && de < 8, `${c} u=${u.toFixed(2)}: turned ${dt.toFixed(1)}/${de.toFixed(1)} degrees in one step`);
        assert.ok(dist(p.p, last.p) < 0.03, `${c} u=${u.toFixed(2)}: hand jumped`);
      }
      last = p;
    }
    // it ends exactly on the cut's end pose
    const end = swingPose(from, to, 1 + FOLLOW, 0.15), F = frameOf(to.tip, to.edge);
    assert.ok(dist(end.p, to.p) < 1e-9);
    assert.ok(dot(end.tip, norm(to.tip)) > 1 - 1e-9 && dot(end.edge, F[1]) > 1 - 1e-6, `${c} ends on its pose`);
  }
});

test('a weapon only twirls or leaves the hand while the hand has let go of it', () => {
  for (const L of ids) for (const R of ids) {
    const plan = inspectPlan(L, R);
    for (const s of ['L', 'R']) for (let t = 0; t < plan.dur; t += 0.01) {
      const a = sampleTrack(plan[s], t), b = sampleTrack(plan[s], t + 0.01);
      if (Math.abs(b.spin - a.spin) > 1e-4 || a.lift > 0) assert.ok(looseAt(plan[s], t), `${L}/${R} ${s} at ${t.toFixed(2)}`);
    }
  }
});
