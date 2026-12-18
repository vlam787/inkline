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
