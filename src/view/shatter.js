// How a broken scribble floor comes apart: the slab is cut into staggered chunks (like broken paving)
// that together cover it exactly; each gets a velocity away from the impact, a spin, and a short delay
// so the break races outward from where you landed. Pure, so it can be tested.

/** slab: { min, max }; impact: { x, z }; rnd: () => 0..1 */
export function shatterPieces(slab, impact, rnd = Math.random) {
  const [x0, y0, z0] = slab.min, [x1, y1, z1] = slab.max;
  const W = x1 - x0, D = z1 - z0, h = y1 - y0, y = (y0 + y1) / 2;
  const cuts = (a, b, n) => {   // n pieces between a and b, cut points jittered
    const out = [a];
    for (let i = 1; i < n; i++) out.push(a + (b - a) * (i + (rnd() - 0.5) * 0.6) / n);
    out.push(b); return out;
  };
  const xs = cuts(x0, x1, Math.max(2, Math.round(W / 2.6)));
  const pieces = [];
  for (let c = 0; c < xs.length - 1; c++) {
    const zs = cuts(z0, z1, Math.max(2, Math.round(D / 2.4)));   // each column cut on its own: staggered seams
    for (let r = 0; r < zs.length - 1; r++) {
      const w = xs[c + 1] - xs[c], d = zs[r + 1] - zs[r], x = (xs[c] + xs[c + 1]) / 2, z = (zs[r] + zs[r + 1]) / 2;
      let dx = x - impact.x, dz = z - impact.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-6) { dx /= dist; dz /= dist; } else { const a = rnd() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); }
      const out = 1 + (2 + 5 * rnd()) / (1 + dist * 0.12);
      pieces.push({
        x, y, z, w, h, d, dist,
        vx: dx * out, vz: dz * out,
        vy: 7 * Math.exp(-dist / 4) + rnd() * 1.5 - 1,
        spin: [(rnd() - 0.5) * 6, (rnd() - 0.5) * 3, (rnd() - 0.5) * 6],
        delay: dist * 0.022,
      });
    }
  }
  return pieces;
}

/**
 * A cracked wall smashed by a dash: cut across its two long sides into bricks that fill it exactly, all
 * thrown the way you were dashing (harder near where you hit), tumbling, with the break racing outward.
 * wall: { min, max }; impact: { x, y, z }; dir: horizontal dash direction { x, z }
 */
export function wallPieces(wall, impact, dir, rnd = Math.random, speed = 0) {
  const [x0, y0, z0] = wall.min, [x1, y1, z1] = wall.max;
  const alongX = (x1 - x0) >= (z1 - z0);          // which horizontal side is the long one
  const [a0, a1] = alongX ? [x0, x1] : [z0, z1];
  const cuts = (a, b, n) => {
    const out = [a];
    for (let i = 1; i < n; i++) out.push(a + (b - a) * (i + (rnd() - 0.5) * 0.5) / n);
    out.push(b); return out;
  };
  const dl = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / dl, fz = dir.z / dl;
  const out = [];
  const as = cuts(a0, a1, Math.max(2, Math.round((a1 - a0) / 1.6)));
  for (let c = 0; c < as.length - 1; c++) {
    const ys = cuts(y0, y1, Math.max(2, Math.round((y1 - y0) / 1.3)));   // each column cut on its own
    for (let r = 0; r < ys.length - 1; r++) {
      const a = (as[c] + as[c + 1]) / 2, y = (ys[r] + ys[r + 1]) / 2, span = as[c + 1] - as[c], hgt = ys[r + 1] - ys[r];
      const x = alongX ? a : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : a;
      const dist = Math.hypot(x - impact.x, y - impact.y, z - impact.z);
      // the bricks you hit go with you (most of your speed, some faster), so the burst stays in view;
      // the further from the hole, the slower they're shoved out
      const near = 1 / (1 + dist * 0.35);
      const push = speed > 0 ? Math.max(4, speed * (0.75 + 0.4 * rnd()) * (dist < 2.2 ? 1 : near * 1.2)) : 6 + 10 * rnd() * near;
      out.push({
        x, y, z, dist,
        w: alongX ? span : x1 - x0, h: hgt, d: alongX ? z1 - z0 : span,
        vx: fx * push + (alongX ? (x - impact.x) : 0) * 0.8 + (rnd() - 0.5) * 2,
        vz: fz * push + (alongX ? 0 : (z - impact.z)) * 0.8 + (rnd() - 0.5) * 2,
        vy: 2 + rnd() * 4 - dist * 0.2,
        spin: [(rnd() - 0.5) * 8, (rnd() - 0.5) * 4, (rnd() - 0.5) * 8],
        delay: dist * 0.012, alongX,
      });
    }
  }
  return out;
}
