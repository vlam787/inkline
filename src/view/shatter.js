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
