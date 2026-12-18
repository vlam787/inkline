import test from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../src/sim/course.js';
import { TUNE } from '../src/sim/config.js';

const H = TUNE.bodyHalf;
const inside = (p, b) => p[0] + H.x > b.min[0] + 1e-6 && p[0] - H.x < b.max[0] - 1e-6 && p[1] + H.y > b.min[1] + 1e-6 && p[1] - H.y < b.max[1] - 1e-6 && p[2] + H.z > b.min[2] + 1e-6 && p[2] - H.z < b.max[2] - 1e-6;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('the cursor walks north, turns right to face east, then left to face north again', () => {
  const C = course('t').pad(10);
  assert.deepEqual([C.cursor.x, C.cursor.z, C.cursor.d], [0, -6, 0]);
  C.turn('right');                                   // 8 m corner: centre at z -10, then 4 m east
  let k = C.cursor; assert.ok(near(k.x, 4) && near(k.z, -10) && k.d === 1, JSON.stringify(k));
  C.pad(12); k = C.cursor; assert.ok(near(k.x, 16) && near(k.z, -10));
  C.turn('left'); k = C.cursor; assert.ok(near(k.x, 20) && near(k.z, -14) && k.d === 0, JSON.stringify(k));
});

test('pads laid after a turn run along the new heading', () => {
  const L = course('t').pad(10).turn('right').pad(12).done();
  const last = L.blocks.at(-1);
  assert.ok(near(last.min[0], 4) && near(last.max[0], 16), `east: ${last.min} ${last.max}`);
  assert.ok(near(last.min[2], -14) && near(last.max[2], -6), `centred on the corner: ${last.min} ${last.max}`);
});

test('a spiral climbs around a tower that fills its middle; nothing on the path is inside a block', () => {
  const L = course('t').pad(14).spiral(2, { side: 16, rise: 2.5 }).pad(10).done();
  const tops = L.blocks.map(b => b.max[1]);
  assert.ok(Math.max(...tops) >= 20 - 1e-6, `climbs 2 laps x 4 sides x 2.5 m: ${Math.max(...tops)}`);
  const tower = L.blocks.reduce((a, b) => (b.max[1] - b.min[1] > a.max[1] - a.min[1] ? b : a));
  assert.ok(tower.max[1] - tower.min[1] > 20, 'a tall tower');
  // standing points along the route and on every step are clear of all blocks (tower included)
  for (const s of L.route) if (s.to) for (const b of L.blocks) assert.ok(!inside(s.to, b), `route point ${s.to} inside ${b.id}`);
  for (const b of L.blocks) if (b !== tower) {
    const p = [(b.min[0] + b.max[0]) / 2, b.max[1] + H.y + 0.01, (b.min[2] + b.max[2]) / 2];
    assert.ok(!inside(p, tower), `standing on ${b.id} would be inside the tower`);
  }
  // and the second lap passes over the first with room to stand
  const pads = L.blocks.filter(b => b !== tower);
  for (const a of pads) for (const b of pads) {
    if (a === b || b.max[1] <= a.max[1]) continue;
    const overlapXZ = a.min[0] < b.max[0] && a.max[0] > b.min[0] && a.min[2] < b.max[2] && a.max[2] > b.min[2];
    if (overlapXZ) assert.ok(b.min[1] - a.max[1] >= 2 * H.y + 0.5 || b.min[1] >= a.max[1] - 1e-6 && b.min[1] - a.max[1] < 1e-6 || b.max[1] - a.max[1] <= 0.35 + 1e-6, `${b.id} hangs too low over ${a.id}`);
  }
});

test('a cracked wall sits across its pad, with a dash step through it', () => {
  const L = course('t').pad(10).turn('left').crack(16).done();
  const wall = L.blocks.find(b => b.kind === 'crack');
  assert.ok(wall, 'has a crack wall');
  const step = L.route.find(s => s.dashFrom);
  assert.ok(step && !step.jump);
  // heading west: the dash goes from larger x to smaller x, through the wall
  assert.ok(step.dashFrom[0] > wall.max[0] && step.dashTo[0] < wall.min[0], JSON.stringify({ step, wall }));
});

test('a swing puts a beam over the gap and a hook step under it', () => {
  const L = course('t').pad(10).swing(20, { height: 9 }).done();
  const hook = L.route.find(s => s.hook);
  const beam = L.blocks.find(b => b.min[1] >= 8.9);
  assert.ok(hook && beam);
  assert.ok(near(hook.hook[1], beam.min[1]), 'hooks the underside');
});

test('the gate faces along the heading at the end', () => {
  const L = course('t').pad(10).turn('right').gate(16).done();
  const g = L.gate;
  assert.ok(g.max[0] - g.min[0] < 2 && g.max[2] - g.min[2] > 9, `gate spans across the eastbound path: ${g.min} ${g.max}`);
});
