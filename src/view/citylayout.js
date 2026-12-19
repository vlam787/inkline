// Where the city's towers stand. Pure and seeded, so the same city comes back every time, and testable:
// nothing may stand on the course (which stays within about 20 m of x = 0).
export const CITY_SPAN = 900;   // the city repeats every this many metres along z, around the player

export function cityLayout(seed, count) {
  let s = seed * 7919 + 17; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1, near = r() < 0.35;
    const w = 10 + r() * 24, d = 10 + r() * 24;
    const x = side * ((near ? 75 : 120) + r() * (near ? 60 : 220));
    const h = 50 + Math.pow(r(), 1.7) * (near ? 150 : 260);
    const z = -CITY_SPAN / 2 + (i + r()) / count * CITY_SPAN;
    out.push({ x, z, w, d, h, seed: r(), neon: r() < 0.55, sign: r() < 0.4 });
  }
  return out;
}

/** z moved by whole spans so it lies within half a span of the camera */
export function wrapZ(z, camZ, span = CITY_SPAN) {
  const lo = camZ - span / 2;
  return lo + ((((z - lo) % span) + span) % span);
}

/**
 * The ground a course covers, in 10 m cells with a margin: onCourse(x, z, w, d) says whether a w x d footprint centred
 * there would stand on it. The city's towers and the forest's trees are left out where it says so, so a long or
 * winding course (Cadence's roads, the race) passes between them instead of through them.
 */
export function courseGrid(blocks, margin = 8, cell = 10) {
  const cells = new Set(), key = (cx, cz) => cx * 100003 + cz;
  for (const b of blocks || []) {
    if (b.kind === 'kill' || b.kind === 'barrier' || b.min[1] < -400) continue;
    for (let cx = Math.floor((b.min[0] - margin) / cell); cx <= Math.floor((b.max[0] + margin) / cell); cx++)
      for (let cz = Math.floor((b.min[2] - margin) / cell); cz <= Math.floor((b.max[2] + margin) / cell); cz++) cells.add(key(cx, cz));
  }
  return (x, z, w, d) => {
    for (let cx = Math.floor((x - w / 2) / cell); cx <= Math.floor((x + w / 2) / cell); cx++)
      for (let cz = Math.floor((z - d / 2) / cell); cz <= Math.floor((z + d / 2) / cell); cz++) if (cells.has(key(cx, cz))) return true;
    return false;
  };
}
