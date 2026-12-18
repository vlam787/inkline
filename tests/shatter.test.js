import test from 'node:test';
import assert from 'node:assert/strict';
import { shatterPieces, wallPieces } from '../src/view/shatter.js';

const slab = { min: [-6, 4.5, -40], max: [6, 5, -16] };
const seeded = (s = 3) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('the chunks cover the whole floor, no more and no less', () => {
  const ps = shatterPieces(slab, { x: 0, z: -20 }, seeded());
  const area = ps.reduce((a, p) => a + p.w * p.d, 0);
  assert.ok(Math.abs(area - 12 * 24) < 1e-6, `area ${area}`);
  for (const p of ps) {
    assert.ok(p.x - p.w / 2 >= -6 - 1e-9 && p.x + p.w / 2 <= 6 + 1e-9, 'inside in x');
    assert.ok(p.z - p.d / 2 >= -40 - 1e-9 && p.z + p.d / 2 <= -16 + 1e-9, 'inside in z');
    assert.equal(p.y, 4.75); assert.equal(p.h, 0.5);
  }
  assert.ok(ps.length >= 20 && ps.length <= 120, `${ps.length} chunks`);
});

test('chunks by the impact pop up harder and fly away from it', () => {
  const ps = shatterPieces(slab, { x: 0, z: -20 }, seeded());
  const near = ps.filter(p => Math.hypot(p.x, p.z + 20) < 3), far = ps.filter(p => Math.hypot(p.x, p.z + 20) > 12);
  const avg = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length;
  assert.ok(near.length && far.length);
  assert.ok(avg(near, p => p.vy) > avg(far, p => p.vy) + 1, 'near ones pop up more');
  for (const p of ps) {
    const dx = p.x, dz = p.z + 20;
    if (Math.hypot(dx, dz) > 2) assert.ok(p.vx * dx + p.vz * dz > 0, 'moving away from the impact');
  }
});

test('a very short floor still breaks into several pieces', () => {
  const ps = shatterPieces({ min: [-6, 0, -3], max: [6, 0.5, 0] }, { x: 0, z: -1 }, seeded());
  assert.ok(ps.length >= 4);
});

test('a cracked wall bursts into pieces that fill it and fly the way you dashed', () => {
  const wall = { min: [-4, 0, -6.5], max: [4, 5, -6] };
  const ps = wallPieces(wall, { x: 0, y: 1, z: -6 }, { x: 0, z: -1 }, (() => { let s = 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; })());
  assert.ok(ps.length >= 6);
  const vol = ps.reduce((a, p) => a + p.w * p.h * p.d, 0);
  assert.ok(Math.abs(vol - 8 * 5 * 0.5) < 1e-6, `pieces fill the wall: ${vol}`);
  for (const p of ps) {
    assert.ok(p.vz < -2, `flies forward: ${p.vz}`);
    assert.ok(p.x >= -4 && p.x <= 4 && p.y >= 0 && p.y <= 5);
  }
});

test('a wall burst at dash speed throws the bricks by the hole ahead with you, so you see them go', () => {
  const wall = { min: [-4, 0, -6.5], max: [4, 5, -6] };
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const ps = wallPieces(wall, { x: 0, y: 1, z: -6 }, { x: 0, z: -1 }, rnd, 33);
  const near = ps.filter(p => p.dist < 2.2);
  assert.ok(near.length >= 2, `${near.length} bricks by the hole`);
  for (const p of near) assert.ok(-p.vz >= 33 * 0.75, `keeps up: ${p.vz.toFixed(1)}`);
  for (const p of ps) assert.ok(-p.vz <= 33 * 1.2 && p.vz < -2, `forward, not past all reason: ${p.vz.toFixed(1)}`);
  assert.ok(Math.max(...near.map(p => p.delay)) < 0.03, 'the bricks you hit go at once');
});
