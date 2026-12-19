import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPlan, sampleTrack, pairAnim, soloAnim, INSPECT_WEAPONS, REST } from '../src/view/inspect.js';
import { WEAPONS } from '../src/weapons.js';
import { DEFAULT_BINDS, loadBinds } from '../src/keybinds.js';

const ids = WEAPONS.map(w => w.id);
const close = (a, b, eps = 1e-6) => a.every((x, i) => Math.abs(x - b[i]) < eps);

test('every weapon has its own inspect and a pair inspect', () => {
  for (const id of ids) {
    assert.ok(INSPECT_WEAPONS.includes(id), id);
    assert.ok(soloAnim(id).dur >= 1.5, id);
    assert.ok(pairAnim(id), `pair ${id}`);
  }
});

test('the same weapon in both hands plays the pair; different ones play each in turn', () => {
  assert.equal(inspectPlan('fists', 'fists').dur, pairAnim('fists').dur);
  assert.equal(inspectPlan('claws', 'claws').dur, pairAnim('claws').dur);
  const mix = inspectPlan('fists', 'scythe');
  assert.equal(mix.dur, soloAnim('scythe').dur + soloAnim('fists').dur);
  // the scythe (right) shows first: its sounds come before the fists' sounds
  assert.ok(mix.cues.some(([t, n]) => n === 'crack' && t > soloAnim('scythe').dur));
});

test('every inspect starts and ends at rest, with the weapon back to normal', () => {
  for (const L of ids) for (const R of ids) {
    const plan = inspectPlan(L, R);
    for (const s of ['L', 'R']) {
      const tr = plan[s];
      for (let i = 1; i < tr.length; i++) assert.ok(tr[i].t >= tr[i - 1].t, `${L}/${R} ${s} keys in order`);
      const a = sampleTrack(tr, 0), b = sampleTrack(tr, plan.dur + 0.01);
      assert.ok(close(a.p, REST.p), `${L}/${R} ${s} starts at rest`);
      assert.ok(close(b.p, REST.p), `${L}/${R} ${s} ends at rest`);
      const turns = b.spin / (Math.PI * 2);
      assert.ok(Math.abs(turns - Math.round(turns)) < 1e-6, `${L}/${R} ${s} ends on a whole turn (${turns})`);
      assert.equal(b.lift, 0); assert.equal(b.ext, 1);
    }
    for (const [t] of plan.cues) assert.ok(t >= 0 && t <= plan.dur, `${L}/${R} cue in range`);
  }
});

test('sampled directions are unit length all the way through', () => {
  for (const id of ids) {
    const plan = inspectPlan(id, id);
    for (let t = 0; t <= plan.dur; t += 0.02) for (const s of ['L', 'R']) {
      const k = sampleTrack(plan[s], t);
      assert.ok(Math.abs(Math.hypot(...k.tip) - 1) < 1e-6 && Math.abs(Math.hypot(...k.edge) - 1) < 1e-6, `${id} ${s} at ${t}`);
    }
  }
});

test('the claws retract and come back out during their inspect', () => {
  const plan = inspectPlan('claws', 'blade');   // claws in the left hand show second
  const start = soloAnim('blade').dur;
  let min = 1;
  for (let t = start; t < plan.dur; t += 0.01) min = Math.min(min, sampleTrack(plan.L, t).ext);
  assert.ok(min < 0.05);
});

test('Inspect is a rebindable action on I by default', () => {
  assert.deepEqual(DEFAULT_BINDS.inspect, ['KeyI']);
  assert.deepEqual(loadBinds(null).inspect, ['KeyI']);
});

test('the hand turns smoothly through every inspect: no flips between frames', () => {
  const ang = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
  for (const L of ids) for (const R of ids) {
    const plan = inspectPlan(L, R);
    for (const s of ['L', 'R']) {
      let last = sampleTrack(plan[s], 0);
      for (let t = 1 / 120; t <= plan.dur; t += 1 / 120) {
        const k = sampleTrack(plan[s], t);
        assert.ok(ang(k.tip, last.tip) < 8 && ang(k.edge, last.edge) < 8, `${L}/${R} ${s} at ${t.toFixed(3)}: turned ${ang(k.tip, last.tip).toFixed(1)}/${ang(k.edge, last.edge).toFixed(1)} degrees in one frame`);
        assert.ok(Math.abs(k.tip[0] * k.edge[0] + k.tip[1] * k.edge[1] + k.tip[2] * k.edge[2]) < 1e-6, 'edge square to the tip');
        last = k;
      }
    }
  }
});
