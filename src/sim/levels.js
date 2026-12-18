import { TUNE } from './config.js';

// Levels are built from "beats": short pieces that each teach or test one thing.
// Forward is -z. The builder keeps a cursor: the z where the last platform ended and its top height.
// Every beat also appends the steps of its intended route (used by the route tests' bot).
const HY = TUNE.bodyHalf.y;
const half = x => Math.round(x * 2) / 2;
/** Medal times from a clean route-bot run (see tests/routes.test.js): gold = clean x1.10, silver = gold x1.35, bronze = gold x1.8, ace = clean x0.92. */
function medalsFrom(clean) {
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
      L.gate = { min: [-5, L.top, gz - 0.6], max: [5, L.top + 7, gz + 0.6] };   // tall, so a big launch can't sail over it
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


// ---------------- stages: everything from the tutorials, combined, longer and less forgiving ----------------
const stage = (id, name, startInk, clean, hint, build, killY = -24) => {
  const L = build(builder(id.slice(0, 3))).done();
  return { id, name, startInk, killY, spawn: [0, HY, 0], hint, ...L, medals: medalsFrom(clean) };
};

const margin = stage('margin', 'Margin', 1, 20.64, 'Stage 1. No more hand-holding: chains zig-zag and the gaps are wider.', B => B
  .plat(14).run(16, [[0.4, -2], [0.85, 2]])
  .chain(4, 8, 0.4, 'blot', 10, 2)
  .bonus(-3, 6, 3.5)
  .blotGap(11).blotGap(11, 1)
  .run(14, [[0.5, 2.5]])
  .dashGap(13)
  .run(12, [[0.3, -2], [0.7, 2]])
  .chain(3, 8.5, 0.6, 'floater', 10, 2)
  .bonus(4, -5.5, 5)
  .ledge(3.5)
  .run(12, [[0.5]])
  .blotGap(12, 1.5).blotGap(11)
  .run(14, [[0.4, 2], [0.8, -2]])
  .chain(5, 7.5, 0.3, 'blot', 10, 2)
  .bonus(-12, 0, -5)
  .dashGap(13)
  .run(12, [[0.5]])
  .blotGap(11, 1)
  .gate(16));

const bleed = stage('bleed', 'Bleed', 1, 22.85, 'Stage 2. Sentries guard the long runs: keep moving or take cover.', B => {
  B.plat(14).run(12, [[0.5]]);
  B.plat(40).scribbler(0.35, 3).scribbler(0.75, -3).cover(12, 0).cover(26, -1.5);
  B.bonus(30, -7, 0.5);
  B.run(10, [[0.5, 2]]).chain(3, 8, 0.5, 'floater', 10, 2).ledge(3.5);
  B.plat(36).scribbler(0.4, -2.5).scribbler(0.85, 2.5).cover(14, 1.5);
  B.run(10, [[0.5]]).dashGap(12).bonus(8, 0, -4).run(12, [[0.5]]).blotGap(10, 1)
   .chain(4, 8, 0.4, 'blot', 10, 2);
  B.plat(40).scribbler(0.3, 0).scribbler(0.6, -3).scribbler(0.9, 3).cover(10, 0).cover(22, 2).cover(32, -2);
  B.bonus(20, 7.5, 2);
  return B.run(10, [[0.5]]).ledge(3.5).run(12, [[0.5, -2]]).blotGap(11, 1).gate(16);
});

const crosshatch = stage('crosshatch', 'Crosshatch', 1, 22.5, 'Stage 3. Shields in a row: slam them, strike from above, or pierce with Ink.', B => B
  .plat(14).run(10, [[0.5]])
  .shield(12, 'slam')
  .shield(12, 'above')
  .bonus(-6, 5.5, 3)
  .chain(3, 8, 0.5, 'blot', 10, 2.5)
  .shield(12, 'slam')
  .run(10, [[0.5, -2]])
  .dashGap(12)
  .run(10, [[0.5]])
  .shield(12, 'above')
  .bonus(5, -5, 4.5)
  .chain(3, 8.5, 0.6, 'floater', 10, 2)
  .shield(12, 'slam').shield(12, 'slam')
  .run(12, [[0.4, 2], [0.8, -2]])
  .blotGap(11, 1)
  .shield(12, 'above')
  .chain(4, 7.5, 0.4, 'blot', 10, 2)
  .bonus(-3, 6, 4)
  .shield(14, 'slam')
  .run(10, [[0.5]])
  .blotGap(11)
  .gate(16));

const undertow = stage('undertow', 'Undertow', 1, 26.52, 'Stage 4. Down through the floors and back up again, three times.', B => B
  .plat(14).run(10, [[0.5]])
  .scribbleDrop(22, 2)
  .bonus(10, 3.5, -2.5)
  .run(10, [[0.5, 2]])
  .chain(3, 7.5, 0.6, 'blot', 10, 2)
  .scribbleDrop(22, 3)
  .bonus(10, -3.5, -2.5)
  .ledge(3.5)
  .run(12, [[0.5]])
  .blotGap(11, 1)
  .run(10, [[0.5, -2]])
  .scribbleDrop(24, 3)
  .run(10, [[0.5]])
  .dashGap(12)
  .run(12, [[0.4, 2], [0.8, -2]])
  .chain(4, 8, 0.6, 'floater', 10, 2)
  .bonus(5, 0, 5.5)
  .ledge(3.5)
  .run(10, [[0.5]])
  .blotGap(12, 1)
  .gate(16));

const wetEdge = stage('wet-edge', 'Wet Edge', 1, 24.97, 'Stage 5. Ring to ring over the void. Let go late, strike early.', B => B
  .plat(14).run(10, [[0.5]])
  .grapples(2)
  .bonus(14, 0, 8.5)
  .run(10, [[0.5, -2]])
  .chain(3, 8, 0.6, 'floater', 10, 2)
  .run(10, [[0.5]])
  .grapples(2, 16)
  .bonus(-3, 5, 4)
  .run(12, [[0.5]])
  .dashGap(12)
  .run(10, [[0.5, 2]])
  .chain(4, 7.5, 0.5, 'blot', 10, 2)
  .grapples(2, 17)
  .run(10, [[0.5]])
  .blotGap(10, 1)
  .run(10, [[0.5]])
  .grapples(2, 16)
  .bonus(14, 3, 8)
  .run(12, [[0.4, -2], [0.8, 2]])
  .chain(3, 8, 0.8, 'floater', 10, 2)
  .ledge(3.5)
  .run(10, [[0.5]])
  .grapples(2, 17)
  .run(10, [[0.5]])
  .blotGap(11, 1)
  .gate(16));

const gutter = stage('gutter', 'Gutter', 1, 31.91, 'Stage 6. Long. Sentries, floors and shields in one breath.', B => {
  B.plat(14).run(12, [[0.4, 2], [0.8, -2]]);
  B.plat(38).scribbler(0.4, -3).scribbler(0.85, 3).cover(14, 1);
  B.bonus(22, 7, 0.5);
  B.run(10, [[0.5]]).scribbleDrop(20, 2).bonus(9, -3.5, -2.5)
   .shield(12, 'slam').chain(4, 8, 0.6, 'floater', 10, 2).ledge(3.5)
   .run(12, [[0.5, -2]]).dashGap(12).bonus(8, 3, -4.5)
   .run(10, [[0.5]]).grapples(2).run(10, [[0.5, 2]]).shield(12, 'above').run(10, [[0.5, 2]]);
  B.plat(32).scribbler(0.5, 0).cover(10, 0);
  B.run(10, [[0.5]]).scribbleDrop(22, 3).shield(12, 'slam').run(10, [[0.5]])
   .chain(4, 8, 0.5, 'blot', 10, 2).bonus(-4, -6, 4).dashGap(12).run(12, [[0.5]]);
  return B.blotGap(11, 1.5).gate(16);
});

const overprint = stage('overprint', 'Overprint', 2, 29.37, 'Stage 7. Climb. Every chain goes up; miss one and you are on the floor below.', B => B
  .plat(14).run(10, [[0.5]])
  .chain(4, 7.5, 1.0, 'blot', 10, 2)
  .ledge(3.5)
  .chain(3, 8, 1.2, 'floater', 10, 2)
  .bonus(5, 0, 6)
  .ledge(3.5)
  .run(10, [[0.5, 2]])
  .chain(5, 7.5, 0.8, 'blot', 10, 2)
  .bonus(-4, -6, 4)
  .ledge(3.5)
  .run(10, [[0.5]])
  .dashGap(12)
  .run(10, [[0.5]])
  .chain(3, 8, 1.0, 'floater', 10, 2)
  .ledge(3.5)
  .chain(4, 7.5, 1.0, 'blot', 10, 2)
  .bonus(5, 4, 6)
  .ledge(3.5).ledge(3.5)
  .run(12, [[0.4, 2], [0.8, -2]])
  .chain(5, 7.5, 0.8, 'floater', 10, 2)
  .ledge(3.5)
  .run(10, [[0.5]])
  .blotGap(12, 1.5)
  .gate(16));

const blackletter = stage('blackletter', 'Blackletter', 2, 26.54, 'Stage 8. Dash, dash, dash. Kills are your only refills.', B => B
  .plat(14).run(10, [[0.5]])
  .dashGap(13).run(16, [[0.5]])
  .dashGap(13).run(16, [[0.5]])
  .bonus(-14, 0, -5)
  .chain(3, 8, 0.5, 'floater', 10, 2)
  .run(10, [[0.5]])
  .dashGap(13).blotGap(11, 1)
  .run(10, [[0.5]])
  .dashGap(13).run(16, [[0.5]])
  .bonus(4, 5, 4.5)
  .shield(12, 'above')
  .run(10, [[0.5]])
  .dashGap(13).run(12, [[0.5, 2]])
  .chain(4, 7.5, 0.6, 'blot', 10, 2)
  .run(16, [[0.3], [0.75]])
  .dashGap(12).run(16, [[0.5]])
  .dashGap(13).run(16, [[0.5]])
  .bonus(-13, 0, -5)
  .dashGap(12).run(12, [[0.4], [0.8]])
  .chain(3, 8, 0.5, 'floater', 10, 2)
  .run(10, [[0.5]])
  .dashGap(13).run(16, [[0.5]])
  .blotGap(11, 1)
  .gate(16));

const longStroke = stage('long-stroke', 'Long Stroke', 1, 51.79, 'Stage 9. A marathon. Pace your Ink.', B => {
  B.plat(14).run(14, [[0.3, -2], [0.75, 2]]).chain(4, 8, 0.5, 'blot', 10, 2).run(10, [[0.5]]).dashGap(12);
  B.plat(38).scribbler(0.35, 3).scribbler(0.8, -3).cover(12, -1);
  B.bonus(28, -7, 0.5);
  B.run(10, [[0.5]]).scribbleDrop(22, 3).shield(12, 'slam')
   .run(10, [[0.5]]).grapples(2).bonus(14, 0, 8.5).run(10, [[0.5, 2]])
   .chain(4, 8, 0.8, 'floater', 10, 2).ledge(3.5).run(12, [[0.5]])
   .dashGap(12).run(10, [[0.5]]).shield(12, 'above').chain(3, 8, 0.5, 'blot', 10, 2)
   .scribbleDrop(20, 2).bonus(9, 3.5, -2.5).ledge(3.5);
  B.plat(34).scribbler(0.5, 2.5).cover(12, 0);
  B.run(10, [[0.5]]).grapples(3, 16).run(10, [[0.5]]).blotGap(11, 1)
   .chain(5, 7.5, 0.6, 'floater', 10, 2).ledge(3.5).run(10, [[0.5, -2]])
   .dashGap(12).run(12, [[0.4, 2], [0.8, -2]]).shield(12, 'slam').bonus(-5, 5.5, 3)
   .scribbleDrop(22, 2).run(10, [[0.5]]);
  return B.grapples(2, 17).blotGap(11, 1).gate(16);
});

const smudge = stage('smudge', 'Smudge', 2, 34.51, 'Stage 10. Down, up, across. Drop through the floors and grapple back out.', B => {
  B.plat(14).run(12, [[0.4, -2], [0.8, 2]]).scribbleDrop(20, 2).shield(12, 'slam')
   .run(10, [[0.5]]).grapples(2, 16).run(10, [[0.5]]).bonus(-4, -5, 4)
   .scribbleDrop(22, 3).shield(12, 'slam').run(10, [[0.5, 2]])
   .chain(4, 8, 0.8, 'floater', 10, 2).ledge(3.5).run(10, [[0.5]])
   .grapples(3, 16).run(10, [[0.5]]).bonus(9, 3.5, -2.5)
   .scribbleDrop(20, 2).shield(12, 'above').run(10, [[0.5]])
   .dashGap(12).run(12, [[0.5]]).chain(3, 8, 0.6, 'blot', 10, 2)
   .bonus(-5, 5.5, 3).run(10, [[0.5]]).grapples(2, 17).run(10, [[0.5]]);
  return B.blotGap(11, 1).gate(16);
});

const deadline = stage('deadline', 'Deadline', 2, 36.67, 'Stage 11. Crowded pages. Sentries everywhere; keep moving or get pinned.', B => {
  B.plat(14).run(12, [[0.3, 2], [0.7, -2]]);
  B.plat(40).scribbler(0.25, -3).scribbler(0.55, 3).scribbler(0.9, 0).cover(10, 1.5).cover(26, -1.5);
  B.bonus(30, -7, 0.5);
  B.run(10, [[0.5]]).chain(5, 7.5, 0.6, 'blot', 10, 2).ledge(3.5).run(10, [[0.5, -2]])
   .dashGap(13).run(10, [[0.5]]).shield(12, 'above').shield(12, 'slam');
  B.plat(36).scribbler(0.3, 3).scribbler(0.7, -3).cover(12, 0);
  B.bonus(22, 7, 0.5);
  B.run(10, [[0.5]]).grapples(2, 16).run(10, [[0.5]]).chain(4, 8, 1.0, 'floater', 10, 2).ledge(3.5)
   .run(12, [[0.5]]).dashGap(13).run(10, [[0.5]]).bonus(-4, -6, 4).scribbleDrop(22, 3).shield(12, 'slam');
  B.plat(40).scribbler(0.3, 0).scribbler(0.6, 3).scribbler(0.9, -3).cover(12, -1.5).cover(28, 1.5);
  return B.run(10, [[0.5]]).chain(4, 7.5, 0.6, 'floater', 10, 2).ledge(3.5).run(10, [[0.5]]).blotGap(11, 1).gate(16);
});

const finalDraft = stage('final-draft', 'Final Draft', 2, 63.3, 'Stage 12, the last. Everything, at full length. Good luck.', B => {
  B.plat(14).run(12, [[0.4, 2], [0.8, -2]]).chain(5, 7.5, 0.8, 'blot', 10, 2).ledge(3.5);
  B.plat(40).scribbler(0.3, -3).scribbler(0.65, 3).scribbler(0.95, 0).cover(10, 1.5).cover(24, -1.5);
  B.bonus(30, 7, 0.5);
  B.run(10, [[0.5]]).dashGap(13).run(10, [[0.5, 2]]).dashGap(13)
   .run(10, [[0.5]]).shield(12, 'slam').shield(12, 'above').bonus(-5, -5.5, 3.5)
   .scribbleDrop(22, 3).run(10, [[0.5, -2]])
   .grapples(3, 16).bonus(-3, 5, 4).run(10, [[0.5]]).chain(4, 8, 1.0, 'floater', 10, 2).ledge(3.5)
   .run(12, [[0.5]]).dashGap(13).run(10, [[0.5]]).chain(3, 8, 0.6, 'blot', 10, 2)
   .scribbleDrop(20, 2).bonus(9, -3.5, -2.5).shield(12, 'slam');
  B.plat(34).scribbler(0.5, -2.5).cover(12, 0);
  B.run(10, [[0.5]]).grapples(2, 17).run(10, [[0.5]]).chain(4, 7.5, 1.0, 'blot', 10, 2).ledge(3.5).ledge(3.5)
   .run(12, [[0.5, 2]]).dashGap(13).run(10, [[0.5, -2]]).dashGap(13).run(10, [[0.5]])
   .shield(12, 'above').shield(12, 'slam').scribbleDrop(24, 3).bonus(10, 3.5, -2.5)
   .run(10, [[0.5]]).grapples(3, 16).run(10, [[0.5]]);
  B.plat(40).scribbler(0.3, 3).scribbler(0.6, -3).scribbler(0.9, 0).cover(12, -1.5).cover(26, 1.5);
  return B.run(10, [[0.5]]).chain(5, 7.5, 0.6, 'floater', 10, 2).ledge(3.5).run(10, [[0.5]]).blotGap(12, 1.5).gate(18);
});

const ALL = [firstLine, inkWell, fullPage, margin, bleed, crosshatch, undertow, wetEdge, gutter, overprint, blackletter, longStroke, smudge, deadline, finalDraft];
for (const l of [firstLine, inkWell, fullPage]) l.tutorial = true;

/** Levels are laid out at the original speed, then stretched along z to match the faster v2 movement. */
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
for (const l of ALL) { delete l.z; delete l.top; delete l.lastLen; stretch(l, LEVEL_STRETCH); }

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
  if (!l.enemies || l.enemies.length < 1) probs.push('no enemies');
  const g = l.gate;
  if (!g || [0, 1, 2].some(i => !(g.max[i] > g.min[i]))) probs.push('empty gate');
  const m = l.medals;
  if (!(m.bronze > m.silver && m.silver > m.gold && m.gold > m.ace)) probs.push('medals not decreasing');
  const ids = (l.anchors || []).map(a => a.id);
  if (new Set(ids).size !== ids.length) probs.push('duplicate anchor id');
  for (const e of l.enemies || []) if (e.pos[1] <= l.killY) probs.push(`enemy below killY at ${e.pos}`);
  return probs;
}
