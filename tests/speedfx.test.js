import test from 'node:test';
import assert from 'node:assert/strict';
import { speedLook, vanishPoint, BURST } from '../src/view/speedfx.js';
import { cityLayout, wrapZ } from '../src/view/citylayout.js';

const on = { motionBlur: 0.7, speedLines: true };
test('standing still shows no speed effects', () => {
  assert.deepEqual(speedLook({ speedK: 0, burst: 0 }, on), { blur: 0, lines: 0, aberr: 0 });
});
test('speed effects grow with speed, and a dash burst pushes them further', () => {
  const slow = speedLook({ speedK: 0.3, burst: 0 }, on), fast = speedLook({ speedK: 0.9, burst: 0 }, on), dash = speedLook({ speedK: 0.9, burst: 1 }, on);
  assert.ok(fast.blur > slow.blur && fast.lines > slow.lines);
  assert.ok(dash.blur > fast.blur && dash.lines > fast.lines && dash.aberr > fast.aberr);
  for (const k of ['blur', 'lines', 'aberr']) assert.ok(dash[k] <= 1, k);
});
test('settings turn the blur and the lines off on their own', () => {
  const noBlur = speedLook({ speedK: 1, burst: 1 }, { motionBlur: 0, speedLines: true });
  assert.equal(noBlur.blur, 0); assert.equal(noBlur.aberr, 0); assert.ok(noBlur.lines > 0);
  const noLines = speedLook({ speedK: 1, burst: 1 }, { motionBlur: 1, speedLines: false });
  assert.equal(noLines.lines, 0); assert.ok(noLines.blur > 0);
});
test('a dash bursts harder than a strike', () => { assert.ok(BURST.dash > BURST.strike && BURST.dash <= 1); });
test('the blur centre follows where you are heading, stays on screen, and recentres when moving backwards', () => {
  assert.deepEqual(vanishPoint({ x: 0.2, y: -0.1, z: 0.5 }), { x: 0.6, y: 0.45 });
  const far = vanishPoint({ x: 5, y: -5, z: 0.5 });
  assert.ok(far.x <= 0.85 && far.y >= 0.15);
  assert.deepEqual(vanishPoint({ x: 0.2, y: 0.2, z: 1.5 }), { x: 0.5, y: 0.5 }, 'behind the camera');
});
test('the city never stands on the course and covers both sides', () => {
  const towers = cityLayout(7, 140);
  assert.equal(towers.length, 140);
  for (const t of towers) assert.ok(Math.abs(t.x) - t.w / 2 > 55, `tower at x ${t.x}`);
  assert.ok(towers.some(t => t.x < 0) && towers.some(t => t.x > 0));
  assert.deepEqual(cityLayout(7, 140), towers, 'same seed, same city');
});
test('wrapZ keeps things within half a span of the camera', () => {
  for (const z of [-5000, -10, 0, 333, 4999]) { const w = wrapZ(z, -1234, 900); assert.ok(Math.abs(w + 1234) <= 450, `${z} -> ${w}`); }
  assert.equal(wrapZ(100, 0, 900), 100);
});
