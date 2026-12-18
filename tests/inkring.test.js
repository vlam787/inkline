import test from 'node:test';
import assert from 'node:assert/strict';
import { inkArcs } from '../src/view/inkring.js';

const ends = d => { const n = d.match(/-?\d+(\.\d+)?/g).map(Number); return { sx: n[0], sy: n[1], ex: n.at(-2), ey: n.at(-1) }; };
const ang = (x, y, c) => (Math.atan2(x - c, -(y - c)) * 180 / Math.PI + 360) % 360;   // 0 = top, clockwise

test('the ring is one arc per ink charge, the first starting at the top and going clockwise', () => {
  const arcs = inkArcs(3, 10, 12, 14);
  assert.equal(arcs.length, 3);
  const a0 = ends(arcs[0]);
  assert.ok(Math.abs(ang(a0.sx, a0.sy, 14) - 6) < 0.5, `starts half a gap after the top: ${ang(a0.sx, a0.sy, 14)}`);
  assert.ok(Math.abs(ang(a0.ex, a0.ey, 14) - 114) < 0.5, `ends half a gap before 120°: ${ang(a0.ex, a0.ey, 14)}`);
});

test('every arc point lies on the circle and the arcs leave even gaps between them', () => {
  const arcs = inkArcs(3, 10, 12, 14);
  const angles = [];
  for (const d of arcs) {
    const e = ends(d);
    for (const [x, y] of [[e.sx, e.sy], [e.ex, e.ey]]) assert.ok(Math.abs(Math.hypot(x - 14, y - 14) - 10) < 0.01);
    angles.push([ang(e.sx, e.sy, 14), ang(e.ex, e.ey, 14)]);
  }
  for (let i = 0; i < 3; i++) {
    const gap = (angles[(i + 1) % 3][0] - angles[i][1] + 360) % 360;
    assert.ok(Math.abs(gap - 12) < 0.5, `gap ${gap}`);
  }
});
