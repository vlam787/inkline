import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHER, constellation, glassCracks, inkSplats, seeded } from '../src/finisherplan.js';

const IDS = ['x-dragon', 'x-night', 'x-storm', 'x-ember', 'x-void'];

test('every Mythic finisher has a length long enough for its story, and its shakes land inside it', () => {
  for (const id of IDS) {
    const f = FINISHER[id]; assert.ok(f, id);
    assert.ok(f.ms >= 2800 && f.ms <= 5000, `${id} ${f.ms}`);
    for (const [ms, k] of f.kicks) { assert.ok(ms >= 0 && ms < f.ms, `${id} kick at ${ms}`); assert.ok(k > 0 && k <= 1.2); }
  }
  assert.ok(FINISHER['x-dragon'].ms > FINISHER['x-night'].ms, 'the dragon climbs, dives and crashes: it needs the longest');
});

test('the constellation spreads its stars over the whole screen, apart from each other', () => {
  const c = constellation(seeded(7));
  assert.ok(c.stars.length >= 12);
  for (const s of c.stars) { assert.ok(s.x > 0.04 && s.x < 0.96 && s.y > 0.06 && s.y < 0.9, JSON.stringify(s)); }
  for (let i = 0; i < c.stars.length; i++) for (let j = i + 1; j < c.stars.length; j++)
    assert.ok(Math.hypot(c.stars[i].x - c.stars[j].x, c.stars[i].y - c.stars[j].y) > 0.08, 'no two stars crowd each other');
  const xs = c.stars.map(s => s.x), ys = c.stars.map(s => s.y);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.7 && Math.max(...ys) - Math.min(...ys) > 0.55, 'it fills the screen');
});

test('its lines join every star into one figure, each drawn from a star already lit', () => {
  const c = constellation(seeded(3)), n = c.stars.length;
  assert.ok(c.lines.length >= n - 1 && c.lines.length <= n + 2);
  const lit = new Set([c.lines[0].a]);
  for (const l of c.lines) { assert.ok(lit.has(l.a), 'drawn out of a lit star'); lit.add(l.b); }
  assert.equal(lit.size, n, 'one connected figure');
  for (let i = 1; i < c.lines.length; i++) assert.ok(c.lines[i].at >= c.lines[i - 1].at, 'drawn in order');
});

test('glass cracks run out from the strike to the edges of the screen, with rings between them', () => {
  const k = glassCracks(0.5, 0.45, seeded(11));
  const rays = k.filter(c => c.kind === 'ray'), rings = k.filter(c => c.kind === 'ring');
  assert.ok(rays.length >= 7 && rings.length >= 6);
  for (const r of rays) {
    assert.deepEqual(r.pts[0], [0.5, 0.45]);
    const [x, y] = r.pts.at(-1); assert.ok(x <= 0.02 || x >= 0.98 || y <= 0.02 || y >= 0.98, 'reaches an edge');
  }
  for (const c of k) assert.ok(c.at >= 0 && c.at <= 1, 'spreads outward over the crack time');
});

test('ink splats land all over the screen, big ones with drips', () => {
  const s = inkSplats(seeded(5));
  assert.ok(s.length >= 8);
  assert.ok(s.some(b => b.x < 0.35) && s.some(b => b.x > 0.65) && s.some(b => b.y < 0.35) && s.some(b => b.y > 0.6));
  assert.ok(s.filter(b => b.drips.length).length >= 3);
  for (const b of s) assert.ok(b.r > 0 && b.drops.length >= 3);
});

test('the same seed gives the same shapes', () => {
  assert.deepEqual(constellation(seeded(1)), constellation(seeded(1)));
  assert.deepEqual(glassCracks(0.3, 0.6, seeded(2)), glassCracks(0.3, 0.6, seeded(2)));
});
