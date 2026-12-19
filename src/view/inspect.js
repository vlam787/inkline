// Inspect: press the key (I by default) and the hands show off what they hold. Pure data and maths, no three.js.
// Each animation is a set of keyframes for a hand, written for the RIGHT hand in camera space (+x right, +y up,
// -z forward); the viewmodel mirrors them for the left. A keyframe is a wrist position p, the direction the tip
// points, the way the edge faces, and three extras for the weapon in the hand: spin (radians about its own pivot,
// in the blade's plane), lift (m straight up, for a toss) and ext (0..1, how far claws are out).
// One weapon type in both hands plays that weapon's pair animation; two different ones play each hand's own in turn.

const v = (x, y, z) => [x, y, z];
const TAU = Math.PI * 2;
export const REST = { p: v(0.29, -0.26, -0.55), tip: v(0.02, 0.36, -1), edge: v(-1, 0.35, 0.2) };
const LOW = { p: v(0.36, -0.48, -0.5), tip: v(0.1, 0.05, -1), edge: v(-1, 0.3, 0) };
const K = (t, pose, x = {}) => ({ t, p: pose.p, tip: pose.tip, edge: pose.edge, ...x });
const P = (p, tip, edge) => ({ p, tip, edge });

// twirls in the screen plane, `turns` times, a quarter turn every `quarter` seconds: the hand holds still, blade
// plane flat to you, and the weapon turns in the loosened fingers (spin), so the wrist never has to wind round
function twirl(p, t0, quarter, turns) {
  const H = P(p, v(-0.1, 1, -0.25), v(-1, 0, 0));
  return [K(t0, H, { spin: 0 }), K(t0 + turns * 4 * quarter, H, { spin: turns * TAU, lin: true })];
}

// ---------------- one hand ----------------
const SOLO = {
  blade: {
    dur: 2.3,
    track: [
      K(0, REST),
      K(0.35, P(v(0.12, -0.13, -0.45), v(-0.7, 0.7, -0.2), v(0.7, 0.7, 0.1))),     // across the view, flat to you
      K(0.75, P(v(0.11, -0.12, -0.44), v(-0.7, 0.7, -0.2), v(0.1, 0.15, 1))),       // rolling over
      K(1.1, P(v(0.11, -0.12, -0.44), v(-0.7, 0.7, -0.2), v(-0.7, -0.7, -0.1))),    // the other face
      K(1.45, P(v(0.14, -0.1, -0.48), v(-0.15, 1, -0.3), v(-1, 0.1, -0.1))),        // stood up, edge in
      K(1.8, P(v(0.14, -0.1, -0.48), v(-0.15, 1, -0.3), v(-1, 0.1, -0.1))),
      K(2.3, REST),
    ],
    cues: [[0.08, 'inspectWhoosh'], [1.35, 'shing']],
  },
  claws: {
    dur: 2.4,
    track: (() => {
      const S = P(v(0.12, -0.14, -0.42), v(-0.35, 0.85, -0.4), v(-0.9, -0.3, 0.3)), F = P(v(0.12, -0.13, -0.47), S.tip, S.edge);
      return [K(0, REST, { ext: 1 }), K(0.35, S, { ext: 1 }), K(0.55, S, { ext: 0 }), K(0.85, S, { ext: 0 }), K(0.95, F, { ext: 1 }),
        K(1.25, S, { ext: 1 }), K(1.42, S, { ext: 0 }), K(1.6, S, { ext: 0 }), K(1.7, F, { ext: 1 }), K(2.0, S, { ext: 1 }), K(2.4, REST, { ext: 1 })];
    })(),
    cues: [[0.42, 'clawsIn'], [0.87, 'snikt'], [1.3, 'clawsIn'], [1.62, 'snikt']],
  },
  scythe: {
    dur: 2.6,
    track: [K(0, REST), ...twirl(v(0.14, -0.16, -0.5), 0.35, 0.15, 2),
      K(1.9, P(v(0.3, -0.04, -0.32), v(-0.25, 0.6, 0.75), v(-1, 0, 0))),          // rested on the shoulder
      K(2.2, P(v(0.3, -0.04, -0.32), v(-0.25, 0.6, 0.75), v(-1, 0, 0))), K(2.6, REST)],
    cues: [[0.4, 'spinWhoosh'], [0.7, 'spinWhoosh'], [1.0, 'spinWhoosh'], [1.3, 'spinWhoosh'], [1.8, 'inspectWhoosh']],
  },
  karambit: {
    dur: 2.3,
    track: (() => {
      const H = P(v(0.14, -0.17, -0.45), v(-0.2, 0.9, -0.4), v(-1, -0.2, 0));
      return [K(0, REST), K(0.35, H, { spin: 0 }), K(1.0, H, { spin: 3 * TAU, lin: true }), K(1.15, H, { spin: 3 * TAU }),
        K(1.5, H, { spin: 2 * TAU, lin: true }), K(1.8, H, { spin: 2 * TAU }), K(2.3, REST, { spin: 2 * TAU })];
    })(),
    cues: [[0.42, 'spinWhoosh'], [0.64, 'spinWhoosh'], [0.86, 'spinWhoosh'], [1.22, 'spinWhoosh'], [1.5, 'catch']],
  },
  lightblade: {
    dur: 2.4,
    track: (() => {
      const H = P(v(0.15, -0.17, -0.5), v(-0.1, 1, -0.2), v(-1, 0, 0)), U = P(v(0.1, -0.12, -0.45), v(0, 1, -0.15), v(-1, 0, 0));
      return [K(0, REST), K(0.3, H, { spin: 0 }), K(1.0, H, { spin: 2 * TAU, lin: true }), K(1.35, U, { spin: 2 * TAU }), K(1.9, U, { spin: 2 * TAU }), K(2.4, REST, { spin: 2 * TAU })];
    })(),
    cues: [[0.32, 'beamSpin'], [0.66, 'beamSpin'], [1.3, 'beamHum']],
  },
  kunai: {
    dur: 2.2,
    track: (() => {
      const H = P(v(0.15, -0.18, -0.46), v(0, 1, -0.25), v(-1, 0, 0));
      return [K(0, REST), K(0.3, H, { spin: 0 }), K(0.4, H, { spin: 0 }), K(0.62, H, { lift: 0.3, spin: TAU, lin: true }), K(0.84, H, { lift: 0, spin: 2 * TAU, lin: true }),
        K(1.0, H, { spin: 2 * TAU }), K(1.4, H, { spin: 4 * TAU, lin: true }), K(1.7, H, { spin: 4 * TAU }), K(2.2, REST, { spin: 4 * TAU })];
    })(),
    cues: [[0.42, 'spinWhoosh'], [0.84, 'catch'], [1.05, 'spinWhoosh'], [1.25, 'spinWhoosh']],
  },
  fists: {
    dur: 2.0,
    track: (() => {
      const T = v(-0.3, 0.5, -1), at = e => P(v(0.13, -0.15, -0.42), T, e);
      return [K(0, REST), K(0.3, at(v(0, 1, 0.3))), K(0.55, at(v(-1, 0.4, 0))), K(0.8, at(v(1, 0.4, 0.2))), K(1.0, at(v(0, 1, 0.3))),
        K(1.18, P(v(0.1, -0.11, -0.62), v(-0.1, 0.2, -1), v(0, 1, 0)), { lin: true }), K(1.4, at(v(0, 1, 0.3))), K(2.0, REST)];
    })(),
    cues: [[0.78, 'crack'], [0.98, 'crack'], [1.12, 'inspectWhoosh']],
  },
  mace: {
    // weighs it: stood up, one slow heavy turn, raised high, then brought down hard on an imaginary anvil
    dur: 2.6,
    track: (() => {
      const U = P(v(0.14, -0.2, -0.48), v(-0.15, 1, -0.2), v(-1, 0, 0)), Hi = P(v(0.2, 0.02, -0.38), v(-0.1, 0.8, 0.55), v(-1, 0, 0)), D = P(v(0.12, -0.36, -0.62), v(-0.05, -0.55, -1), v(-1, 0, 0));
      return [K(0, REST), K(0.35, U, { spin: 0 }), K(1.15, U, { spin: TAU }), K(1.55, Hi, { spin: TAU }), K(1.72, D, { spin: TAU, lin: true }), K(2.05, D, { spin: TAU }), K(2.6, REST, { spin: TAU })];
    })(),
    cues: [[0.4, 'spinWhoosh'], [0.8, 'spinWhoosh'], [1.6, 'inspectWhoosh'], [1.72, 'thud']],
  },
  bat: {
    // taps the ground twice, points it at the sky (calling the shot), then rests it on the shoulder
    dur: 2.8,
    track: (() => {
      const Up = P(v(0.2, -0.3, -0.5), v(-0.15, -0.2, -1), v(-1, 0, 0)), Tap = P(v(0.18, -0.42, -0.62), v(-0.1, -0.75, -0.65), v(-1, 0, 0));
      const Sky = P(v(0.18, -0.02, -0.62), v(-0.05, 0.75, -0.65), v(-1, 0, 0)), Sh = P(v(0.3, -0.05, -0.32), v(-0.25, 0.6, 0.75), v(-1, 0, 0));
      return [K(0, REST), K(0.3, Up), K(0.42, Tap, { lin: true }), K(0.58, Up), K(0.7, Tap, { lin: true }), K(1.0, Up), K(1.3, Sky), K(1.8, Sky), K(2.15, Sh), K(2.4, Sh), K(2.8, REST)];
    })(),
    cues: [[0.42, 'woodTap'], [0.7, 'woodTap'], [1.2, 'inspectWhoosh'], [2.0, 'inspectWhoosh']],
  },
};

// ---------------- both hands, same weapon ----------------
const PAIR = {
  blade: (() => {
    const X = P(v(0.17, -0.12, -0.5), v(-0.65, 0.75, -0.25), v(0, 0.3, -1)), O = P(v(0.26, -0.16, -0.48), v(-0.35, 0.9, -0.25), v(-1, 0.3, 0));
    const tr = [K(0, REST), K(0.4, X), K(0.55, X), K(0.85, O, { lin: true }), K(1.2, X), K(1.5, O, { lin: true }),
      K(1.9, P(v(0.22, -0.18, -0.5), v(-0.1, 1, -0.2), v(-1, 0.2, 0))), K(2.4, REST)];
    return { dur: 2.4, R: tr, L: tr, cues: [[0.4, 'clang'], [0.6, 'shing'], [1.2, 'clang'], [1.3, 'shing']] };
  })(),
  claws: (() => {
    // sharpening: right claws above pointing left, left claws below pointing right, drawn apart and back
    const r = x => P(v(x, -0.07, -0.5 - (0.22 - x) * 0.3), v(-0.85, 0.25, -0.45), v(0, -1, 0.2));
    const l = x => P(v(x, -0.17, -0.5 - (0.22 - x) * 0.3), v(-0.85, 0.15, -0.45), v(0, 1, 0.2));
    const go = f => [K(0, REST, { ext: 1 }), K(0.4, f(0.1)), K(0.65, f(0.22)), K(0.85, f(0.04)), K(1.1, f(0.22)), K(1.3, f(0.04)), K(1.55, f(0.22)), K(1.8, f(0.1)), K(2.6, REST)];
    return { dur: 2.6, R: go(r), L: go(l), cues: [[0.1, 'snikt'], [0.45, 'scrape'], [0.9, 'scrape'], [1.33, 'scrape']] };
  })(),
  scythe: {
    dur: 2.7,
    R: [K(0, REST), ...twirl(v(0.16, -0.16, -0.5), 0.35, 0.15, 2), K(1.85, P(v(0.15, -0.1, -0.5), v(-0.55, 0.8, -0.2), v(0, 0.3, -1))),
      K(2.2, P(v(0.15, -0.1, -0.5), v(-0.55, 0.8, -0.2), v(0, 0.3, -1))), K(2.7, REST)],
    cues: [[0.4, 'spinWhoosh'], [0.7, 'spinWhoosh'], [1.0, 'spinWhoosh'], [1.3, 'spinWhoosh'], [1.85, 'clang']],
  },
  karambit: (() => {
    const H = P(v(0.15, -0.17, -0.45), v(-0.2, 0.9, -0.4), v(-1, -0.2, 0));
    const R = [K(0, REST), K(0.35, H, { spin: 0 }), K(0.85, H, { spin: 2 * TAU, lin: true }), K(1.3, H, { spin: 2 * TAU }), K(1.8, H, { spin: 4 * TAU, lin: true }), K(2.1, H, { spin: 4 * TAU }), K(2.6, REST, { spin: 4 * TAU })];
    const L = [K(0, REST), K(0.35, H, { spin: 0 }), K(0.75, H, { spin: 0 }), K(1.25, H, { spin: 2 * TAU, lin: true }), K(1.3, H, { spin: 2 * TAU }), K(1.8, H, { spin: 4 * TAU, lin: true }), K(2.1, H, { spin: 4 * TAU }), K(2.6, REST, { spin: 4 * TAU })];
    return { dur: 2.6, R, L, cues: [[0.45, 'spinWhoosh'], [0.7, 'spinWhoosh'], [0.9, 'spinWhoosh'], [1.1, 'spinWhoosh'], [1.4, 'spinWhoosh'], [1.6, 'spinWhoosh'], [1.8, 'catch']] };
  })(),
  lightblade: (() => {
    const X = P(v(0.18, -0.12, -0.55), v(-0.6, 0.75, -0.25), v(0, 0.3, -1)), X2 = P(v(0.17, -0.115, -0.55), X.tip, X.edge);
    const H = P(v(0.17, -0.15, -0.5), v(0, 1, -0.2), v(-1, 0, 0));
    const tr = [K(0, REST), K(0.4, X), K(0.6, X2), K(0.8, X), K(1.0, X2), K(1.15, X), K(1.4, H, { spin: 0 }), K(2.0, H, { spin: 2 * TAU, lin: true }), K(2.6, REST, { spin: 2 * TAU })];
    return { dur: 2.6, R: tr, L: tr, cues: [[0.4, 'beamClash'], [0.75, 'beamCrackle'], [1.45, 'beamSpin'], [1.75, 'beamSpin']] };
  })(),
  kunai: (() => {
    const H = P(v(0.15, -0.18, -0.46), v(0, 1, -0.25), v(-1, 0, 0));
    const R = [K(0, REST), K(0.3, H, { spin: 0 }), K(0.55, H, { lift: 0.3, spin: TAU, lin: true }), K(0.8, H, { lift: 0, spin: 2 * TAU, lin: true }), K(1.3, H, { spin: 2 * TAU }), K(1.7, H, { spin: 4 * TAU, lin: true }), K(1.9, H, { spin: 4 * TAU }), K(2.4, REST, { spin: 4 * TAU })];
    const L = [K(0, REST), K(0.3, H, { spin: 0 }), K(0.6, H, { spin: 0 }), K(0.85, H, { lift: 0.3, spin: TAU, lin: true }), K(1.1, H, { lift: 0, spin: 2 * TAU, lin: true }), K(1.3, H, { spin: 2 * TAU }), K(1.7, H, { spin: 4 * TAU, lin: true }), K(1.9, H, { spin: 4 * TAU }), K(2.4, REST, { spin: 4 * TAU })];
    return { dur: 2.4, R, L, cues: [[0.35, 'spinWhoosh'], [0.8, 'catch'], [0.65, 'spinWhoosh'], [1.1, 'catch'], [1.4, 'spinWhoosh']] };
  })(),
  fists: (() => {
    // knuckles to knuckles in front of you, three times, the last one harder
    const T = v(-1, 0, -0.15), E = v(0, 1, 0), at = x => P(v(x, -0.15, -0.45), T, E);
    const tr = [K(0, REST), K(0.3, at(0.16)), K(0.42, at(0.068), { lin: true }), K(0.58, at(0.15)), K(0.7, at(0.068), { lin: true }), K(0.86, at(0.18)), K(1.0, at(0.066), { lin: true }), K(1.35, at(0.08)), K(1.9, REST)];
    return { dur: 1.9, R: tr, L: tr, cues: [[0.42, 'fistBump'], [0.7, 'fistBump'], [1.0, 'fistBumpBig']] };
  })(),
  mace: (() => {
    // heads knocked together twice, then ground against each other
    const T = v(-0.8, 0.55, -0.3), E = v(0, 0.3, -1), at = (x, y = -0.12) => P(v(x, y, -0.5), T, E);
    const tr = [K(0, REST), K(0.35, at(0.2)), K(0.5, at(0.12), { lin: true }), K(0.7, at(0.21)), K(0.86, at(0.12), { lin: true }), K(1.1, at(0.13, -0.1)), K(1.35, at(0.13, -0.15)), K(1.6, at(0.13, -0.1)), K(1.85, at(0.2)), K(2.4, REST)];
    return { dur: 2.4, R: tr, L: tr, cues: [[0.5, 'heavyClang'], [0.86, 'heavyClang'], [1.15, 'scrape'], [1.45, 'scrape']] };
  })(),
  bat: (() => {
    // crossed into an X, both flipped over in the hand, then knocked together
    const X = P(v(0.16, -0.2, -0.55), v(-0.6, 0.75, -0.3), v(0, 0.3, -1)), K2 = P(v(0.11, -0.2, -0.55), v(-0.75, 0.6, -0.3), v(0, 0.3, -1));
    const H = P(v(0.2, -0.22, -0.5), v(-0.1, 1, -0.2), v(-1, 0, 0));
    const tr = [K(0, REST), K(0.4, X), K(0.75, X), K(1.0, H, { spin: 0 }), K(1.6, H, { spin: TAU, lin: true }), K(1.8, X, { spin: TAU }), K(1.95, K2, { spin: TAU, lin: true }), K(2.15, X, { spin: TAU }), K(2.7, REST, { spin: TAU })];
    return { dur: 2.7, R: tr, L: tr, cues: [[0.4, 'woodKnock'], [1.05, 'spinWhoosh'], [1.35, 'spinWhoosh'], [1.95, 'woodKnock']] };
  })(),
};
for (const k of Object.keys(PAIR)) if (!PAIR[k].L) PAIR[k].L = PAIR[k].R;

export const INSPECT_WEAPONS = Object.keys(SOLO);
export const soloAnim = id => SOLO[id] || SOLO.blade;
export const pairAnim = id => PAIR[id] || null;

const shift = (track, dt) => track.map(k => ({ ...k, t: k.t + dt }));
const last = track => track[track.length - 1];

/**
 * The whole inspect for a loadout: { dur, R, L, cues } with R and L keyframe tracks (right-hand space) and cues as
 * [time, soundName] in time order. A matching pair plays together; otherwise the right hand shows off first while
 * the left drops out of the way, then they swap.
 */
export function inspectPlan(L, R) {
  if (L === R && PAIR[R]) { const a = PAIR[R]; return { dur: a.dur, R: a.R, L: a.L, cues: [...a.cues].sort((x, y) => x[0] - y[0]) }; }
  const a = soloAnim(R), b = soloAnim(L), dR = a.dur, dL = b.dur, end = dR + dL;
  const keep = (k, t, pose) => ({ ...K(t, pose), spin: k.spin ?? 0, ext: k.ext ?? 1 });
  const rTrack = [...a.track, keep(last(a.track), dR + 0.3, LOW), keep(last(a.track), end - 0.3, LOW), keep(last(a.track), end, REST)];
  const lTrack = [K(0, REST), K(0.3, LOW), K(dR - 0.25, LOW), ...shift(b.track, dR).map((k, i) => (i === 0 ? { ...k } : k))];
  const cues = [...a.cues, ...b.cues.map(([t, n]) => [t + dR, n])].sort((x, y) => x[0] - y[0]);
  return { dur: end, R: rTrack, L: lTrack, cues };
}

const smooth = u => u * u * (3 - 2 * u);
const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The hand turns between keyframes as one rotation (a quaternion slerp), never by blending the tip and the edge
// apart: blended apart they can line up part-way and flip the hand over in a single frame.
/** a keyframe's hand rotation as a quaternion [x, y, z, w]: the tip along -z, the edge along +y */
function quatOf(tip, edge) {
  const z = norm(tip).map(c => -c), e = norm(edge), d = dot(e, z);
  let y = [e[0] - z[0] * d, e[1] - z[1] * d, e[2] - z[2] * d];
  if (Math.hypot(...y) < 1e-6) y = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  y = norm(y); const x = cross(y, z);
  const m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / S, (z[0] - x[2]) / S, (x[1] - y[0]) / S, 0.25 * S]; }
  else if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [0.25 * S, (y[0] + x[1]) / S, (z[0] + x[2]) / S, (y[2] - z[1]) / S]; }
  else if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(y[0] + x[1]) / S, 0.25 * S, (z[1] + y[2]) / S, (z[0] - x[2]) / S]; }
  else { const S = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + x[2]) / S, (z[1] + y[2]) / S, 0.25 * S, (x[1] - y[0]) / S]; }
  return q;
}
function slerp(a, b, u) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map(c => -c); d = -d; }
  if (d > 0.9995) { const q = a.map((c, i) => c + (b[i] - c) * u), l = Math.hypot(...q); return q.map(c => c / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - u) * th) / s, wb = Math.sin(u * th) / s;
  return a.map((c, i) => c * wa + b[i] * wb);
}
/** rotate vector v by quaternion q */
function turn(q, v) {
  const [x, y, z, w] = q, t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + (y * t[2] - z * t[1]), v[1] + w * t[1] + (z * t[0] - x * t[2]), v[2] + w * t[2] + (x * t[1] - y * t[0])];
}

/** a track at time t: { p, tip, edge, spin, lift, ext }; tip and edge are unit length and square to each other */
export function sampleTrack(track, t) {
  let i = 0;
  while (i < track.length - 2 && track[i + 1].t <= t) i++;
  const a = track[i], b = track[Math.min(i + 1, track.length - 1)];
  const raw = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1, u = b.lin ? raw : smooth(raw);
  const q = slerp(quatOf(a.tip, a.edge), quatOf(b.tip, b.edge), u);
  const num = (k, d) => (k ?? d);
  return {
    p: lerp3(a.p, b.p, u), tip: norm(turn(q, [0, 0, -1])), edge: norm(turn(q, [0, 1, 0])),
    spin: num(a.spin, 0) + (num(b.spin, num(a.spin, 0)) - num(a.spin, 0)) * u,
    lift: num(a.lift, 0) + (num(b.lift, 0) - num(a.lift, 0)) * u,
    ext: num(a.ext, 1) + (num(b.ext, num(a.ext, 1)) - num(a.ext, 1)) * u,
  };
}

/**
 * Should the hand be loose (fingers open, the weapon out at the palm) at time t: is the weapon turning in it, or
 * tossed out of it, within `ahead` seconds either side? Letting go a little early and closing a little late keeps
 * a twirling weapon from ever passing through closed fingers.
 */
export function looseAt(track, t, ahead = 0.14) {
  const a = sampleTrack(track, t - ahead), b = sampleTrack(track, t + ahead), c = sampleTrack(track, t);
  return Math.abs(b.spin - a.spin) > 0.05 || Math.abs(c.spin - a.spin) > 0.05 || Math.abs(b.spin - c.spin) > 0.05 || a.lift > 0.001 || b.lift > 0.001 || c.lift > 0.001;
}
