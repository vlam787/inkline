import { TUNE } from './config.js';
import { STAGE_DEFS } from './stages.js';
import { course } from './course.js';

// Levels are built from "beats": short pieces that each teach or test one thing.
// Forward is -z. The builder keeps a cursor: the z where the last platform ended and its top height.
// Every beat also appends the steps of its intended route (used by the route tests' bot).
const HY = TUNE.bodyHalf.y;
const half = x => Math.round(x * 2) / 2;
/** Medal times from a clean route-bot run (see tests/routes.test.js): gold = clean x1.10, silver = gold x1.35, bronze = gold x1.8, ace = clean x0.92. */
export function medalsFrom(clean) {
  const gold = half(clean * 1.1);
  return { bronze: half(gold * 1.8), silver: half(gold * 1.35), gold, ace: half(clean * 0.92) };
}

function builder(seedPrefix) {
  let n = 0;
  const L = { blocks: [], enemies: [], anchors: [], route: [], z: 4, top: 0 };
  const box = (x0, y0, z0, x1, y1, z1, kind = 'solid') => {
    const b = { id: `${seedPrefix}${n++}`, kind, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] };
    L.blocks.push(b); return b;
  };
  const enemy = (type, x, y, z, facing, bonus) => { L.enemies.push({ type, pos: [x, y, z], ...(facing !== undefined ? { facing } : {}), ...(bonus ? { bonus: true } : {}) }); return L.enemies.length - 1; };
  const on = top => top + HY;

  const B = {
    /** solid platform from the cursor, `len` long, at height `top` */
    plat(len, top = L.top, w = 4, kind = 'solid', thick = 1) { box(-w, top - thick, L.z, w, top, L.z - len, kind); L.z -= len; L.top = top; return B; },
    gap(len) { L.z -= len; return B; },
    /** blots standing on the next platform at the given fractions of its length */
    run(len, blotsAt = [], w = 4) {
      const z0 = L.z; B.plat(len, L.top, w);
      blotsAt.forEach(([f, x = 0]) => L.route.push({ kill: enemy('blot', x, on(L.top), z0 - len * f) }));
      return B;
    },
    /** a blot hovering mid-gap: strike it to cross */
    blotGap(gap, rise = 0, type = 'blot') {
      const zMid = L.z - gap / 2;
      L.route.push({ kill: enemy(type, 0, L.top + 1.8 + Math.max(0, rise), zMid) });
      B.gap(gap); B.plat(8, L.top + rise);
      return B;
    },
    /** n hovering enemies over a void, `spacing` apart, each `climb` higher; land on a platform after */
    chain(count, spacing, climb = 0, type = 'blot', landLen = 10, zig = 0) {
      let z = L.z, y = L.top + 1.8;
      for (let i = 0; i < count; i++) { z -= spacing; y += climb; L.route.push({ kill: enemy(type, zig && i < count - 1 ? (i % 2 ? zig : -zig) : 0, y, z) }); }   // the last one is centred so you exit straight
      L.z = z - 4.5;
      B.plat(landLen, Math.max(L.top, Math.round((y - 1.8) * 2) / 2));
      return B;
    },
    /** a vertical face that needs a jump plus an Up Stroke */
    ledge(rise, len = 12) {
      const top = L.top + rise;
      box(-4, L.top, L.z, 4, top, L.z - 1);
      L.route.push({ to: [0, on(top), L.z - 3] });
      L.z -= 1; B.plat(len - 1, top);
      return B;
    },
    /** a gap too wide to jump: jump then Dash Line */
    dashGap(gap, len = 12) {
      L.route.push({ dashAt: L.z - 0.5 });
      B.gap(gap); B.plat(len, L.top);
      return B;
    },
    /** scribble floor over a lower chamber; a wall stops the upper route; steps climb back up */
    scribbleDrop(len, blotsBelow = 2) {
      const top = L.top, z0 = L.z, low = top - 6;
      box(-6, top - 0.5, z0, 6, top, z0 - len, 'scribble');
      box(-6, low - 1, z0, 6, low, z0 - len - 6);
      box(-6, top - 2, z0 - len, 6, top + 3, z0 - len - 1);   // low enough to jump and mantle
      L.route.push({ slam: [0, z0 - 4] });
      for (let i = 0; i < blotsBelow; i++) L.route.push({ kill: enemy('blot', i % 2 ? 3 : -3, on(low), z0 - len * (0.35 + 0.4 * i / Math.max(1, blotsBelow - 1))) });
      L.z = z0 - len - 6; L.top = low;
      for (let s = 1; s <= 4; s++) { B.plat(2, low + 1.5 * s, 6, 'solid', 1.5 * s + 1); L.route.push({ to: [0, on(L.top), L.z + 1] }); }
      return B;
    },
    /** a Shield Doodle guarding a platform; beat it from above (jump + strike) or with a Slam */
    shield(len = 12, how = 'slam') {
      const z0 = L.z; B.plat(len, L.top, 5);
      const i = enemy('shield', 0, on(L.top), z0 - len * 0.55, 0);
      L.route.push(how === 'slam' ? { slamKill: i } : { killAbove: i });
      return B;
    },
    /** blue rings over a void: grapple from one to the next */
    grapples(count, spacing = 16, height = 7, landLen = 12) {
      let z = L.z;
      for (let i = 0; i < count; i++) {
        z -= spacing - (i === 0 ? 4 : 0);
        const id = `${seedPrefix}a${L.anchors.length}`;
        L.anchors.push({ id, pos: [0, L.top + height, z] });
        L.route.push({ grapple: id });
      }
      L.z = z - 12; B.plat(landLen, L.top);
      return B;
    },
    scribbler(fraction, x = 0) { L.route.push({ kill: enemy('scribbler', x, on(L.top), L.z + L.lastLen * (1 - fraction)) }); return B; },
    /** low cover block `fromStart` metres into the last platform */
    cover(fromStart, x = 0) { const z = L.z + L.lastLen - fromStart; box(x - 2, L.top, z, x + 2, L.top + 1.6, z - 1); return B; },
    /**
     * an optional bonus target in a risky spot: not needed for the gate, takes time off the clock.
     * dz: metres from the cursor (negative = further ahead, positive = back over the last platform);
     * dy: height above the current floor's standing height.
     */
    bonus(dz, x = 0, dy = 0, type = 'blot') { enemy(type, x, on(L.top) + dy, L.z + dz, undefined, true); return B; },
    /** final platform with the gate */
    gate(len = 16) {
      const z0 = L.z; B.plat(len, L.top, 5);
      const gz = z0 - len + 3;
      L.gate = { min: [-5, L.top, gz - 0.6], max: [5, L.top + 7, gz + 0.6], face: [0, -1] };   // tall, so a big launch can't sail over it
      return B;
    },
    done: () => L,
  };
  // remember the length of the last platform for helpers that place things on it
  const plat = B.plat;
  B.plat = (len, ...rest) => { L.lastLen = len; return plat(len, ...rest); };
  return B;
}

const firstLine = (() => {
  const L = builder('fl')
    .plat(16).run(20, [[0.3], [0.8, 2]])
    .bonus(-4.5, 4.5, -3.5)            // low over the first gap: dive for it, then strike up out of the void
    .blotGap(9).blotGap(9, 1.5)
    .run(16, [[0.6, -1.5]])
    .bonus(-2, -6.5, 3)                // wide and high off the edge
    .chain(3, 8, 0.5, 'blot', 10, 1.5)
    .bonus(5, 6, 6)                    // above the landing: jump + Up Stroke, then strike for a big launch
    .blotGap(10)
    .run(20, [[0.3, 2], [0.75, -2]])
    .bonus(-11, 0, -5.5)               // deep under the chain: drop in, strike up the chain
    .chain(4, 7.5, 0.6, 'blot', 10, 1.5)
    .run(14, [[0.5]])
    .bonus(-5, 5, 4.5)
    .blotGap(10, 1)
    .gate(18).done();
  return {
    id: 'first-line', name: 'First Line', startInk: 0, killY: -20, spawn: [0, HY, 0],
    hint: 'Strike (click) the ink things to cross the gaps. Kill them all to unlock the EXIT.',
    ...L, medals: medalsFrom(14.22),
  };
})();

const inkWell = (() => {
  const B = builder('iw').plat(14).run(14, [[0.5]]);
  B.plat(44).scribbler(0.45, -3).scribbler(0.9, 3);
  B.bonus(24, 7, 0.5);                 // off the side of the platform, right in the sentries' line of fire
  const L = B.run(10, [[0.5]])
    .chain(3, 7, 0.5, 'floater', 10, 1.5)
    .ledge(3.5)
    .bonus(5, 0, 5.5)                  // high over the ledge top: launch off it across the next gap
    .run(12, [[0.6]])
    .dashGap(12)
    .bonus(14, 3, -4.5)                // under the dash gap
    .blotGap(9).run(16, [[0.4, 2]])
    .chain(4, 7, 0.6, 'floater', 10, 1.5)
    .run(10, [[0.5]])
    .ledge(3.5)
    .dashGap(12)
    .bonus(14, -3, 3.5)
    .run(12, [[0.5, -2]])
    .bonus(-4, 5, 4)
    .gate(16).done();
  return {
    id: 'ink-well', name: 'Ink Well', startInk: 1, killY: -20, spawn: [0, HY, 0],
    hint: 'Shift = Dash Line. Space in the air = Up Stroke. Each costs 1 Ink; kills refill it.',
    ...L, medals: medalsFrom(17.38),
  };
})();

const fullPage = (() => {
  const L = builder('fp')
    .plat(14).run(10, [[0.5]])
    .scribbleDrop(24, 2)
    .bonus(11, 3.5, -2.5)              // in the pit by the far wall: strike it from the floor to fly out over the steps
    .shield(12, 'slam')
    .run(10, [[0.5, 2]])
    .grapples(2)
    .bonus(15, 0, 8.5)                 // between the last ring and the landing: let go and strike it
    .run(12, [[0.5]])
    .shield(12, 'above')
    .bonus(-4, -5.5, -3)
    .chain(2, 8, 0.5, 'floater', 10, 1.5)
    .scribbleDrop(18, 2)
    .bonus(11, -3.5, -2.5)
    .run(10, [[0.5]])
    .grapples(2, 17)
    .bonus(14, 4, 7)
    .blotGap(9)
    .gate(16).done();
  return {
    id: 'full-page', name: 'Full Page', startInk: 1, killY: -24, spawn: [0, HY, 0],
    hint: 'C / right-click in the air = Slam: smash scribbled floors. E = Grapple to rings. Shields: strike through them with Ink, or Dash through.',
    ...L, medals: medalsFrom(19.57),
  };
})();


// ---------------- stages (v3): built with the turning, climbing course builder in course.js ----------------
/** move a level sideways so it is centred on x = 0, between the city's two rows of buildings */
export function recentre(l) {
  const xs = l.blocks.flatMap(b => [b.min[0], b.max[0]]), dx = -(Math.min(...xs) + Math.max(...xs)) / 2;
  const sx = p => { if (p) p[0] += dx; };
  for (const b of l.blocks) { b.min[0] += dx; b.max[0] += dx; }
  for (const e of l.enemies) e.pos[0] += dx;
  for (const a of l.anchors) a.pos[0] += dx;
  l.gate.min[0] += dx; l.gate.max[0] += dx; l.spawn[0] += dx;
  for (const r of l.ramps || []) for (const c of r.corners) c[0] += dx;
  for (const r of [...l.route, ...l.shortcuts.flatMap(c => c.steps)]) { sx(r.to); sx(r.slam); sx(r.dashFrom); sx(r.dashTo); sx(r.hook); }
}
const STAGES = STAGE_DEFS.map((d, i) => {
  const L = d.build(), tops = L.blocks.map(b => b.max[1]), n = i + 1;
  const hint = `Stage ${n}${n === STAGE_DEFS.length ? ', the last' : ''}. ${d.hint}`;
  const l = { id: d.id, name: d.name, startInk: d.startInk, killY: Math.floor(Math.min(...tops)) - 18, spawn: [0, HY, 0], hint, ...L, medals: medalsFrom(d.clean) };
  recentre(l);
  return l;
});

const TUTORIALS = [firstLine, inkWell, fullPage];
for (const l of TUTORIALS) l.tutorial = true;

/** The tutorials were laid out at the original speed, then stretched along z to match the faster v2 movement. */
export const LEVEL_STRETCH = 1.4;
function stretch(l, k) {
  const sz = z => z * k;
  for (const b of l.blocks) { b.min[2] = sz(b.min[2]); b.max[2] = sz(b.max[2]); }
  for (const e of l.enemies) e.pos[2] = sz(e.pos[2]);
  for (const a of l.anchors) a.pos[2] = sz(a.pos[2]);
  l.gate.min[2] = sz(l.gate.min[2]); l.gate.max[2] = sz(l.gate.max[2]);
  for (const r of l.route) {
    if (r.to) r.to[2] = sz(r.to[2]);
    if (r.slam) r.slam[1] = sz(r.slam[1]);
    if (r.dashAt !== undefined) r.dashAt = sz(r.dashAt);
  }
}
for (const l of TUTORIALS) { delete l.z; delete l.top; delete l.lastLen; stretch(l, LEVEL_STRETCH); l.shortcuts = []; }

// ---- the v3.1 tutorials: one move each, built at today's speed with the course builder (so not stretched) ----
const lesson = (id, name, startInk, clean, hint, build) => {
  const B = build(course(`${id}-`)).done(), tops = B.blocks.map(b => b.max[1]);
  const l = { id, name, startInk, killY: Math.floor(Math.min(...tops)) - 18, spawn: [0, HY, 0], hint, ...B, medals: medalsFrom(clean), tutorial: true };
  recentre(l); return l;
};
const LESSONS = [
  lesson('hook-and-eye', 'Hook and Eye', 1, 10.1,
    'E = Grapple. Look at a ring or beam and hold E to swing; let go past it, or jump off for a boost. To climb, Up Stroke at the top of the swing.',
    C => C.pad(16)
      .pad(14, { blots: [[0.6]] })
      .rings(1, 16, 7, 16).bonus(-14, 4, 3)
      .pad(12, { blots: [[0.5]] })
      .rings(2, 16, 7, 16).bonus(-3, -4, 4)
      .swing(20, { height: 9, land: 16, hookFrom: 13 }).bonus(-20, 0, -2)
      .pad(20, { blots: [[0.25]] })
      .swing(24, { height: 14, rise: 7, land: 14, hookFrom: 13 })
      .gate()),
  lesson('hard-cover', 'Hard Cover', 0, 7.1,
    'Shells shrug off strikes and Dashes. Jump and land on the glowing crown to crack them: it costs no Ink, gives you one, and bounces you up.',
    C => C.pad(16)
      .pad(20).carapace(0.6).bonus(-4, 5, 3)
      .pad(18, { blots: [[0.3]] }).carapace(0.75).bonus(-2, -5, 3)
      .ledge(3.5, 18).carapace(0.7).bonus(4, 0, 5)
      .pad(10)
      .gate()),
  lesson('return-address', 'Return Address', 1, 8.6,
    'Mirrors only die to their own shot. Right-click (Deflect) just as a shot reaches you to send it straight back. It works on every shot.',
    C => C.pad(24).mirror(10, 0, 0).bonus(-6, 5, 3)
      .pad(20, { blots: [[0.3]] }).mirror(12, 3, 2).bonus(-6, -5, 3)
      .pad(20).mirror(10, -3, 3).bonus(4, 4, 4)
      .pad(14)
      .gate()),
];

const RACE_CLEAN = 23.25;   // the route bot's time, no tricks: medals ask for better
// ---- One Line: a pure race. No enemies, so no refills: 3 Ink, the gate open from the start, and every trick you know ----
const RACE = (() => {
  const B = course('one-line-')
    .pad(24)
    .ramp(16, -3)                       // downhill: free speed
    .pad(14)
    .turn('right')
    .pad(14)
    .crack(16)                          // a Dash smashes it (or arrive at crack speed)
    .pad(12)
    .turn('left')
    .pad(10).via(-2)
    .ramp(18, 3).via(-12, 0, -2).via(-6, 0, -1)   // uphill bleeds speed unless you Dash up it
    .pad(16).via(-3)
    .ledge(2.5, 18)                     // jump and mantle (or Up Stroke over)
    .pad(10)
    .rings(2, 16, 7, 18)                // swing across
    .turn('left')
    .uturn('right', { width: 10, leg: 20 })   // or Dash straight across the gap between the legs
    .turn('right')
    .pad(14)
    .dashGap(14, 16)                    // too wide to jump: jump and Dash
    .ramp(16, -3)
    .pad(28)
    .turn('left')
    .pad(24)
    .gate()
    .done();
  const tops = B.blocks.map(b => b.max[1]);
  const l = { id: 'one-line', name: 'One Line', startInk: 3, killY: Math.floor(Math.min(...tops)) - 18, spawn: [0, HY, 0],
    hint: 'No enemies, no refills: 3 Ink and the open road. Get to the gate as fast as you can, any way you can.', ...B, medals: medalsFrom(RACE_CLEAN), race: true };
  l.shortcuts = [];   // the Dash across the U-turn is there for players, but with 3 Ink it costs you elsewhere: no bot shortcut
  recentre(l); return l;
})();

/** how many levels at the front of the list are tutorials */
export const TUTORIAL_COUNT = TUTORIALS.length + LESSONS.length;
const ALL = [...TUTORIALS, ...LESSONS, ...STAGES, RACE];   // the race is shown first, under its own heading, but kept last here so stage numbers never move
export const LEVELS = ALL;

const H = TUNE.bodyHalf;
export function validateLevel(l) {
  const probs = [];
  const [sx, sy, sz] = l.spawn;
  for (const b of l.blocks) {
    if (b.kind === 'kill') continue;
    if (sx + H.x > b.min[0] && sx - H.x < b.max[0] && sy + H.y > b.min[1] + 1e-6 && sy - H.y < b.max[1] - 1e-6 &&
        sz + H.z > b.min[2] && sz - H.z < b.max[2]) probs.push(`spawn inside block ${b.id}`);
  }
  if (!l.race && (!l.enemies || l.enemies.length < 1)) probs.push('no enemies');
  const g = l.gate;
  if (!g || [0, 1, 2].some(i => !(g.max[i] > g.min[i]))) probs.push('empty gate');
  const m = l.medals;
  if (!(m.bronze > m.silver && m.silver > m.gold && m.gold > m.ace)) probs.push('medals not decreasing');
  const ids = (l.anchors || []).map(a => a.id);
  if (new Set(ids).size !== ids.length) probs.push('duplicate anchor id');
  for (const e of l.enemies || []) if (e.pos[1] <= l.killY) probs.push(`enemy below killY at ${e.pos}`);
  return probs;
}
