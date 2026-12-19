// The arms' skeleton and poses, as pure maths (no three.js), so the tests can check them.
// Camera space: +x right, +y up, -z forward. Every pose is written for the RIGHT hand; the left mirrors it (x flips).
// A pose is where the hand is (p: the middle of the grip), the way the business end points (tip) and the way the
// edge faces (edge). Each arm hangs from a fixed shoulder: a two-bone chain (upper arm, forearm) reaches the
// wrist, so the hands never come away from the body however far a cut throws them.

export const v = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const perp = (a, u) => sub(a, mul(u, dot(a, u)));   // a with its part along unit u taken out

// ---------------- the skeleton ----------------
export const ARM = {
  shoulder: v(0.34, -0.5, 0.18),   // right shoulder, below and just behind the eye, out of view
  upper: 0.46, fore: 0.5,          // bone lengths (m)
  protract: 0.14,                  // how far the shoulder can roll forward after a far reach
  bendMax: 1.05,                   // the most the wrist bends off the line of the forearm (rad)
};
export const shoulderOf = sx => v(sx * ARM.shoulder[0], ARM.shoulder[1], ARM.shoulder[2]);
// where the wrist joint is in a hand's own frame, and which way the forearm leaves it: a hand closed round a grip
// (the grip along z, knuckles toward the edge, +y) has its wrist under the heel of the palm; a fist (knuckles
// forward, -z) has it straight behind
export const HAND = {
  grip: { wrist: v(0.012, -0.075, 0.012), back: norm(v(0.1, -1, 0.42)) },
  fist: { wrist: v(0, -0.006, 0.085), back: norm(v(0, -0.28, 1)) },
};
/** a hand's wrist point and forearm direction for side sx (the left hand mirrors the right); gripR: the grip's radius (a thicker one moves the palm, and the wrist, out) */
export const handOf = (fist, sx, gripR = 0.016) => {
  const h = fist ? HAND.fist : HAND.grip, dy = fist ? 0 : gripR - 0.016;
  return { wrist: v(sx * h.wrist[0], h.wrist[1] - dy, h.wrist[2]), back: v(sx * h.back[0], h.back[1], h.back[2]) };
};

/** the hand's frame for a pose: columns [x, y, z] with the tip along -z and the edge along +y */
export function frameOf(tip, edge) {
  const z = mul(norm(tip), -1);
  let y = perp(edge, z);
  if (len(y) < 1e-6) y = perp(Math.abs(z[1]) < 0.9 ? v(0, 1, 0) : v(1, 0, 0), z);
  y = norm(y);
  return [cross(y, z), y, z];
}
export const toWorld = (F, a) => add(add(mul(F[0], a[0]), mul(F[1], a[1])), mul(F[2], a[2]));

/**
 * Two-bone reach from shoulder S0 to wrist W. hint: which way the elbow should go (any length; only its part
 * across the shoulder-wrist line counts). A wrist out of reach first rolls the shoulder forward, then (rarely)
 * stretches both bones a little: the chain never breaks. Returns { S, E, W, stretch }.
 */
export function solveArm(S0, W, hint, sx = 1) {
  const reach = ARM.upper + ARM.fore;
  let S = S0, d = sub(W, S0), dist = len(d);
  const u = dist > 1e-6 ? mul(d, 1 / dist) : v(0, 0, -1);
  if (dist > reach * 0.97) { const m = Math.min(ARM.protract, dist - reach * 0.97); S = add(S0, mul(u, m)); dist -= m; }
  const stretch = Math.max(1, dist / (reach * 0.995)), a = ARM.upper * stretch, b = ARM.fore * stretch;
  dist = Math.max(dist, Math.abs(a - b) + 1e-4);
  const x = (dist * dist + a * a - b * b) / (2 * dist), r = Math.sqrt(Math.max(0, a * a - x * x));
  let h = perp(hint, u);
  if (len(h) < 1e-5) h = perp(v(sx * 0.4, -1, 0.1), u);
  if (len(h) < 1e-5) h = perp(v(sx, 0, 0), u);
  h = norm(h);
  const C = add(S, mul(u, x)), at = k => add(C, mul(k, r));
  // the elbow stays below the hand (and below the eye line): an elbow flung up beside the head fills the view.
  // Round the circle the elbow can sit on, only an arc about its lowest point is low enough; an elbow that wants to be
  // outside it is drawn in to its edge, and back toward the bottom the further over the top it would go, so it moves
  // continuously however the hand turns (never hopping from one side to the other)
  const yMax = Math.min(W[1] - ELBOW_DROP, ELBOW_TOP);
  let d0 = perp(v(sx * 0.8, -1, 0.1), u);
  if (len(d0) > 1e-5 && r > 1e-6) {
    d0 = norm(d0); const e2 = cross(u, d0);
    const A = d0[1], Bv = e2[1], R = Math.hypot(A, Bv), c = R > 1e-9 ? (yMax - C[1]) / (r * R) : 2;
    if (c < 1) {
      const low = Math.atan2(Bv, A) + Math.PI, half = c <= -1 ? 0 : Math.PI - Math.acos(c);
      let rel = Math.atan2(dot(h, e2), dot(h, d0)) - low;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (Math.abs(rel) > half) rel = Math.sign(rel) * half * Math.min(1, (Math.PI - Math.abs(rel)) / Math.min(OVER_TOP, Math.PI - half || 1));
      const ph = low + rel;
      h = add(mul(d0, Math.cos(ph)), mul(e2, Math.sin(ph)));
    }
  }
  return { S, E: at(h), W, stretch };
}
const ELBOW_DROP = 0.12, ELBOW_TOP = -0.24, OVER_TOP = 0.6;   // OVER_TOP: the elbow crosses back under within this far of straight over the top (rad)

// the natural elbow: down and out to the side, a little back
export const POLE = norm(v(0.55, -1, 0.15));
/**
 * Which way to push the elbow for a hand whose forearm leaves along `back`: from the natural elbow, turned round the
 * shoulder-wrist line toward where the forearm would carry straight on from the hand (no bent-back wrist). It turns
 * less the further round that is, and not at all when it is straight opposite, so the elbow never flips from one
 * side to the other as the hand turns.
 */
export function elbowHint(S, W, back, sx) { return elbowAt(S, W, sx, elbowTurn(S, W, back, sx)); }
/** the natural elbow's direction across the shoulder-wrist line */
function poleAcross(u, sx) {
  const p = perp(v(sx * POLE[0], POLE[1], POLE[2]), u);
  return norm(len(p) < 1e-6 ? perp(v(sx, 0, 0), u) : p);
}
/** elbowHint as an angle: how far round the shoulder-wrist line from the natural elbow (rad) */
export function elbowTurn(S, W, back, sx) {
  const u = norm(sub(W, S)), pole = poleAcross(u, sx), b = perp(back, u), lb = len(b);
  if (lb < 1e-6) return 0;
  const bn = mul(b, 1 / lb), th = Math.atan2(dot(cross(pole, bn), u), dot(pole, bn));
  const w = Math.min(1, lb / 0.5) * 0.95, k = 1 - (Math.abs(th) / Math.PI) ** 6;
  return th * w * k;
}
/** the elbow direction `turn` radians round the shoulder-wrist line from the natural elbow */
export function elbowAt(S, W, sx, turn) { const u = norm(sub(W, S)); return rotate(poleAcross(u, sx), u, turn); }

/** the whole arm for a pose: { S, E, W, stretch, bend } with bend the wrist's angle off the forearm (rad) */
export function armFor(pose, fist, sx) {
  const F = frameOf(pose.tip, pose.edge), h = handOf(fist, sx);
  const W = add(pose.p, toWorld(F, h.wrist)), back = toWorld(F, h.back), S0 = shoulderOf(sx);
  const arm = solveArm(S0, W, elbowHint(S0, W, back, sx), sx);
  arm.bend = Math.acos(Math.max(-1, Math.min(1, dot(back, norm(sub(arm.E, W))))));
  arm.back = back;
  return arm;
}

// ---------------- poses ----------------
export const mirror = pose => ({ p: v(-pose.p[0], pose.p[1], pose.p[2]), tip: v(-pose.tip[0], pose.tip[1], pose.tip[2]), edge: v(-pose.edge[0], pose.edge[1], pose.edge[2]) });
const Q = (p, tip, edge) => ({ p, tip, edge });

export const POSES = {
  rest: Q(v(0.29, -0.26, -0.55), v(0.02, 0.36, -1), v(-1, 0.35, 0.2)),   // edge (and any hook) turned in toward the middle
  run: Q(v(0.3, -0.25, -0.52), v(0.2, -0.35, -0.9), v(-0.6, 0.7, -0.2)),       // blade held low and forward while sprinting
  dash: Q(v(0.34, -0.27, -0.5), v(0.3, -0.45, -0.85), v(-0.5, 0.7, -0.3)),   // dropped low and out of the way
  // diving into a Slam: hands up in front, forearms upright, each weapon tipped down ahead, ready to be driven into the ground
  slamUp: Q(v(0.2, -0.02, -0.5), v(-0.1, -0.55, -0.83), v(-0.41, 0.91, 0.11)),
};
// a fist can't point down past its own wrist: for a Slam it rises in a guard, knuckles up, and pounds down
export const FIST_POSES = {
  slamUp: Q(v(0.22, -0.12, -0.5), v(-0.1, 0.45, -0.9), v(0.49, -0.42, -0.76)),
};

// cuts: [from, to]; each a pose. A cut swings from one to the other in its weapon's time, out through the front.
// Written so the edge leads and the forearm trails behind the hand all the way (the hand never turns back on its arm).
export const CUTS = {
  sweep: [Q(v(0.46, -0.08, -0.4), v(0.85, 0.12, -0.5), v(-0.45, 0.1, -0.9)), Q(v(-0.1, -0.22, -0.62), v(-0.4, 0.1, -0.9), v(-0.6, 0.7, 0.3))],
  diagonal: [Q(v(0.4, 0.12, -0.42), v(0.45, 0.85, -0.3), v(-0.55, -0.35, -0.75)), Q(v(-0.16, -0.34, -0.56), v(-0.55, -0.6, -0.55), v(-0.91, 0.27, 0.12))],
  rising: [Q(v(0.22, -0.44, -0.42), v(0.3, -0.55, -0.78), v(-0.1, 0.8, -0.6)), Q(v(0.14, -0.02, -0.6), v(-0.1, 0.9, -0.42), v(-0.77, -0.25, -0.59))],
  backhand: [Q(v(-0.08, -0.06, -0.52), v(-0.8, 0.25, -0.55), v(0.55, 0.15, -0.8)), Q(v(0.36, -0.2, -0.56), v(0.8, -0.1, -0.6), v(-0.11, 0.93, -0.24))],
  thrust: [Q(v(0.3, -0.24, -0.3), v(-0.05, 0.05, -1), v(-0.2, 1, 0)), Q(v(0.1, -0.13, -0.8), v(-0.1, 0.03, -1), v(-0.2, 1, 0))],
  // claws: steep raking slashes, top to bottom and back up
  rake: [Q(v(0.4, 0.18, -0.4), v(0.15, 1, -0.5), v(-0.2, -0.5, -0.85)), Q(v(-0.06, -0.38, -0.62), v(-0.12, -0.3, -0.95), v(0.25, 0.97, -0.02))],
  rakeUp: [Q(v(0.2, -0.4, -0.54), v(0.1, -0.3, -0.95), v(0.54, 0.84, 0.11)), Q(v(0.32, 0.06, -0.58), v(0.35, 1, -0.45), v(-0.83, 0.22, -0.49))],
  // scythe: a wide reaping sweep from out to the side, and a chop down from overhead
  reap: [Q(v(0.56, 0.02, -0.26), v(0.85, 0.4, -0.1), v(-0.1, 0.1, -1)), Q(v(-0.32, -0.12, -0.56), v(-0.75, 0.15, -0.6), v(0.01, 0.93, 0.3))],
  overhead: [Q(v(0.28, 0.24, -0.32), v(0.1, 0.95, 0.15), v(0, 0.2, -1)), Q(v(0.08, -0.28, -0.68), v(0, -0.55, -0.83), v(-0.42, 0.91, 0.06))],
  // karambit: a tight hooking circle and a short wrist flick
  hook: [Q(v(0.26, -0.04, -0.46), v(0.55, 0.6, -0.45), v(-0.6, -0.4, -0.6)), Q(v(0.02, -0.26, -0.58), v(-0.45, -0.65, -0.55), v(-0.5, 0.69, 0.44))],
  flick: [Q(v(0.24, -0.2, -0.44), v(0.65, -0.15, -0.7), v(-0.4, 0.9, 0)), Q(v(0.14, -0.12, -0.62), v(-0.35, 0.25, -0.9), v(-0.3, 0.95, 0.1))],
  // kunai: a straight stab low and fast
  stab: [Q(v(0.3, -0.32, -0.28), v(0.05, -0.05, -1), v(-0.2, 1, 0)), Q(v(0.12, -0.2, -0.8), v(0, -0.05, -1), v(-0.2, 1, 0))],
  // light blade: a flowing figure through the full circle, high to low across you
  twirl: [Q(v(0.42, 0.12, -0.42), v(0.7, 0.6, -0.4), v(-0.7, 0.15, -0.55)), Q(v(-0.28, -0.22, -0.6), v(-0.6, -0.6, -0.5), v(-0.61, 0.65, 0.41))],
  // fists: knuckles forward, punched out
  jab: [Q(v(0.3, -0.26, -0.36), v(0, 0.05, -1), v(0.64, 0.77, 0)), Q(v(0.12, -0.14, -0.84), v(0, 0.05, -1), v(0, 1, 0))],
  cross: [Q(v(0.36, -0.22, -0.3), v(-0.2, 0.05, -1), v(0.15, 1, 0)), Q(v(-0.02, -0.11, -0.78), v(-0.15, 0.05, -1), v(0.15, 1, 0))],
  uppercut: [Q(v(0.26, -0.5, -0.42), v(0, 0.2, -1), v(0, 1, 0.2)), Q(v(0.1, 0.04, -0.7), v(0, 1, -0.3), v(0, 0.3, 1))],
  // mace: a big overhead smash; bat: a full swing round from out at the shoulder
  smash: [Q(v(0.32, 0.28, -0.3), v(0.1, 0.95, 0.25), v(0, 0.25, -1)), Q(v(0.06, -0.3, -0.7), v(0, -0.6, -0.8), v(-0.34, 0.94, 0.04))],
  homer: [Q(v(0.5, -0.02, -0.28), v(0.85, 0.35, 0), v(-0.3, 0.1, -1)), Q(v(-0.3, -0.12, -0.58), v(-0.85, 0.1, -0.5), v(0.02, 0.98, 0.15))],
  // the Slam landing: both weapons driven straight down into the ground
  plunge: [Q(v(0.2, -0.02, -0.5), v(-0.1, -0.55, -0.83), v(-0.41, 0.91, 0.11)), Q(v(0.14, -0.4, -0.62), v(-0.05, -0.85, -0.5), v(-0.28, 0.95, 0.11))],
  plungeFist: [Q(v(0.22, -0.12, -0.5), v(-0.1, 0.45, -0.9), v(0.49, -0.42, -0.76)), Q(v(0.14, -0.4, -0.62), v(-0.05, -0.6, -0.8), v(0, 0.8, -0.6))],
};

// ---------------- the swing ----------------
// A cut has three beats: a fast strike (accelerating, then easing as it lands), a short follow-through that
// carries a little past the end pose, and a settle back onto it, all on one curve with no jumps in speed.
export const FOLLOW = 0.9;     // the follow-through and settle take this much of the cut's time again
const OVER = 0.08;            // how far past the end pose the follow-through carries (fraction of the cut)
/** how far along a cut (0 at its start pose, 1 at its end) at time u (in cut durations; the swing ends at 1 + FOLLOW) */
const B = OVER * 27 / 4, M0 = 0.6, M1 = B / FOLLOW;
export function swingAlong(u) {
  if (u <= 0) return 0;
  if (u < 1) {   // the strike: a cubic leaving the wind-up already moving, fastest through the middle
    const u2 = u * u, u3 = u2 * u;
    return (u3 - 2 * u2 + u) * M0 + (3 * u2 - 2 * u3) + (u3 - u2) * M1;
  }
  // the follow-through: carries on at the strike's arrival speed, peaks OVER past the end, eases to rest on it
  const f = Math.min(1, (u - 1) / FOLLOW);
  return 1 + B * f * (1 - f) * (1 - f);
}
/**
 * The pose at time u (in cut durations) of a cut from `from` to `to` that bows `arc` metres out in front: the
 * hand travels on a curve through the front, the tip sweeps from one pose's direction to the other's out through
 * the front, and the edge turns with it (no extra roll of the wrist).
 */
export function swingPose(from, to, u, arc) {
  const e = swingAlong(u), bow = Math.sin(Math.PI * Math.min(1, Math.max(0, e)));
  const p = lerp(from.p, to.p, e); p[2] -= bow * arc;
  const tip = tipAlong(from, to, e);
  // the edge is carried along with the tip (turned only as much as the tip turns), plus an even share of
  // whatever roll the two poses differ by: a smooth turn of the wrist, never a flip through the middle
  const carried = carry(from, to, 1), want = norm(perp(to.edge, norm(to.tip)));
  const roll = Math.atan2(dot(cross(carried, want), norm(to.tip)), dot(carried, want));
  const edge = rotate(carry(from, to, e), tip, roll * Math.min(1, Math.max(0, e)));
  return { p, tip, edge };
}
const tipAlong = (from, to, e) => { const b = Math.sin(Math.PI * Math.min(1, Math.max(0, e))), t = lerp(norm(from.tip), norm(to.tip), e); t[2] -= b * 0.7; return norm(t); };
/** rotate a about unit axis k by angle th (Rodrigues) */
function rotate(a, k, th) { const c = Math.cos(th), s = Math.sin(th); return add(add(mul(a, c), mul(cross(k, a), s)), mul(k, dot(k, a) * (1 - c))); }
/** the start pose's edge carried along the tip's path up to e, turning only with the tip (parallel transport) */
function carry(from, to, e, n = 20) {
  let t0 = tipAlong(from, to, 0), E = norm(perp(from.edge, t0));
  for (let i = 1; i <= n; i++) {
    const t1 = tipAlong(from, to, e * i / n), ax = cross(t0, t1), s = len(ax);
    if (s > 1e-9) E = rotate(E, mul(ax, 1 / s), Math.atan2(s, dot(t0, t1)));
    E = norm(perp(E, t1)); t0 = t1;
  }
  return E;
}
