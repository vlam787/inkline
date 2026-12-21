import { TUNE } from './config.js';

// The stage builder. A cursor walks the course: a point on the path's centre line, the height of the floor
// there, and a heading (north = -z, east = +x, south = +z, west = -x). Pieces are laid ahead of it in its
// own frame (`a` metres forward, `b` metres to the right), and it turns left or right at corner pads, so
// a stage can wind, double back and spiral up around towers instead of running in a straight line.
// Every piece also appends the steps of its intended route (for the route-test bot), in world coordinates.
const HY = TUNE.bodyHalf.y;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // N E S W as (x, z)
const RAMP_SLICE = 0.1;   // m each ramp slice rises

export function course(prefix) {
  let n = 0;
  const L = { blocks: [], enemies: [], anchors: [], route: [], shortcuts: [], ramps: [] };
  const c = { x: 0, z: 4, top: 0, d: 0, lastLen: 0 };
  const fw = () => DIRS[c.d], rt = () => DIRS[(c.d + 1) % 4];
  /** world (x, z) of the point `a` ahead of the cursor and `b` to its right */
  const at = (a, b = 0) => { const [fx, fz] = fw(), [rx, rz] = rt(); return [c.x + fx * a + rx * b, c.z + fz * a + rz * b]; };
  const pt = (a, b, y) => { const [x, z] = at(a, b); return [x, y, z]; };
  const on = top => top + HY;
  const box = (x0, y0, z0, x1, y1, z1, kind = 'solid') => {
    const b = { id: `${prefix}${n++}`, kind, min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] };
    L.blocks.push(b); return b;
  };
  /** a block in the cursor's frame: forward a0..a1, right b0..b1, height y0..y1 */
  const rect = (a0, a1, b0, b1, y0, y1, kind) => { const [x0, z0] = at(a0, b0), [x1, z1] = at(a1, b1); return box(x0, y0, z0, x1, y1, z1, kind); };
  const enemy = (type, a, b, y, extra = {}) => { const [x, z] = at(a, b); L.enemies.push({ type, pos: [x, y, z], ...extra }); return L.enemies.length - 1; };
  const advance = len => { const [fx, fz] = fw(); c.x += fx * len; c.z += fz * len; };
  const towardUs = () => { const [fx, fz] = fw(); return Math.atan2(-fx, -fz); };   // facing back down the path

  const C = {
    get cursor() { return { ...c }; },
    /** platform from the cursor, `len` long; blots: [[fraction of len, metres right]] */
    pad(len, { w = 4, top = c.top, blots = [], kind = 'solid', thick = 1 } = {}) {
      rect(0, len, -w, w, top - thick, top, kind);
      for (const [f, b = 0] of blots) L.route.push({ kill: enemy('blot', len * f, b, on(top)) });
      advance(len); c.top = top; c.lastLen = len; return C;
    },
    gap(len, rise = 0) { advance(len); c.top += rise; return C; },
    /** a square corner pad, then face left or right; the route touches its middle */
    turn(side, { size = 8, top = c.top, blots = [], far = true, outer = false, wallH = 4.5 } = {}) {
      rect(0, size, -size / 2, size / 2, top - 1, top);
      // a wall across the far side of the corner (and, if asked, its outside) catches you if you come in too fast
      const o = side === 'left' ? 1 : -1;
      if (far) rect(size - 0.6, size, -size / 2, size / 2, top, top + wallH);
      if (outer) rect(0, size - (far ? 0.6 : 0), o * (size / 2 - 0.6), o * size / 2, top, top + wallH);
      for (const [f, b = 0] of blots) L.route.push({ kill: enemy('blot', size * f, b, on(top)) });
      L.route.push({ to: pt(size / 2, 0, on(top)), corner: true });
      advance(size / 2); c.d = (c.d + (side === 'left' ? 3 : 1)) % 4; advance(size / 2);
      c.top = top; c.lastLen = size; return C;
    },
    /** a ramp climbing `rise` over `len`. For the physics it is a run of thin slices (each a small rise you glide
     *  up), tagged with the way up so running up it can bleed your speed; the view draws it as one smooth slope. */
    ramp(len, rise, { w = 4, blots = [] } = {}) {
      const k = Math.max(1, Math.ceil(Math.abs(rise) / RAMP_SLICE)), dep = len / k, top0 = c.top, id = `${prefix}ramp${L.ramps.length}`;
      const [fx, fz] = fw(), up = rise >= 0 ? [fx, fz] : [-fx, -fz];
      for (let i = 0; i < k; i++) {
        const s = rect(i * dep, (i + 1) * dep, -w, w, top0 + rise * (i + 1) / k - 1, top0 + rise * (i + 1) / k);
        s.ramp = id; s.rampDir = up.map(v => v + 0);   // + 0: no -0
      }
      L.ramps.push({ id, corners: [at(0, -w), at(0, w), at(len, w), at(len, -w)], y0: top0, y1: top0 + rise });
      for (const [f, b = 0] of blots) L.route.push({ kill: enemy('blot', len * f, b, on(top0 + rise * Math.min(k, Math.floor(f * k) + 1) / k)) });
      advance(len); c.top = top0 + rise; c.lastLen = len; return C;
    },
    /** a face that needs a jump plus a mantle (rise up to ~3.5) or an Up Stroke (more) */
    ledge(rise, len = 12, { w = 4 } = {}) {
      const top = c.top + rise;
      rect(0, 1, -w, w, c.top - 1, top);
      L.route.push({ to: pt(3, 0, on(top)) });
      advance(1); c.top = top; C.pad(len - 1, { w }); return C;
    },
    /** a blot hovering mid-gap: strike it to cross */
    blotGap(gap, rise = 0, type = 'blot', land = 8) {
      L.route.push({ kill: enemy(type, gap / 2, 0, c.top + 1.8 + Math.max(0, rise)) });
      advance(gap); C.pad(land, { top: c.top + rise }); return C;
    },
    /** hovering enemies over a void, `spacing` apart, each `climb` higher, zig-zagging `zig` to the sides */
    chain(count, spacing, climb = 0, type = 'blot', land = 10, zig = 0) {
      let a = 0, y = c.top + 1.8;
      for (let i = 0; i < count; i++) { a += spacing; y += climb; L.route.push({ kill: enemy(type, a, zig && i < count - 1 ? (i % 2 ? zig : -zig) : 0, y) }); }
      advance(a + 4.5);
      C.pad(land, { top: Math.max(c.top, Math.round((y - 1.8) * 2) / 2) }); return C;
    },
    /** too wide to jump: jump at the edge, then Dash Line */
    dashGap(gap, land = 12) {
      L.route.push({ dashFrom: pt(-0.6, 0, on(c.top)), dashTo: pt(gap + 4, 0, on(c.top)), jump: true });
      advance(gap); C.pad(land); return C;
    },
    /** a pad with a cracked wall across it: Dash (or dash-strike) through it */
    crack(len = 16, { w = 4, h = 5 } = {}) {
      const m = len * 0.55;
      rect(m, m + 0.8, -w - 0.5, w + 0.5, c.top, c.top + h, 'crack');
      L.route.push({ dashFrom: pt(m - 4.5, 0, on(c.top)), dashTo: pt(m + 5, 0, on(c.top)), jump: false });
      C.pad(len, { w }); return C;
    },
    /** a gap with a beam high over it: hook the beam's underside and swing across */
    swing(gap, { height = 9, land = 12, rise = 0, beamW = 7, hookFrom } = {}) {
      const y = c.top + height;
      rect(gap * 0.45 - 0.7, gap * 0.45 + 0.7, -beamW, beamW, y, y + 1.4);
      L.route.push(hookFrom ? { hook: pt(gap * 0.45, 0, y), hookFrom } : { hook: pt(gap * 0.45, 0, y) });
      advance(gap); C.pad(land, { top: c.top + rise, w: 6 }); return C;
    },
    /** rings over a void: grapple from one to the next */
    rings(count, spacing = 16, height = 7, land = 18, rise = 0) {
      let a = 0;
      for (let i = 0; i < count; i++) {
        a += spacing - (i === 0 ? 4 : 0);
        const id = `${prefix}a${L.anchors.length}`;
        L.anchors.push({ id, pos: pt(a, 0, c.top + height) });
        L.route.push({ grapple: id });
      }
      advance(a + 12); C.pad(land, { w: 6, top: c.top + rise }); return C;
    },
    /** a scribbled floor over a lower chamber: Slam through, clear it, climb the steps back up */
    drop(len, below = 2) {
      const top = c.top, low = top - 6;
      rect(0, len, -6, 6, top - 0.5, top, 'scribble');
      rect(0, len + 6, -6, 6, low - 1, low);
      rect(len, len + 1, -6, 6, top - 2, top + 3);   // the far wall: low enough to jump and mantle back out
      L.route.push({ slam: [at(4)[0], at(4)[1]] });
      for (let i = 0; i < below; i++) L.route.push({ kill: enemy('blot', len * (0.35 + 0.4 * i / Math.max(1, below - 1)), i % 2 ? 3 : -3, on(low)) });
      advance(len + 6); c.top = low;
      for (let s = 1; s <= 4; s++) { C.pad(2, { top: low + 1.5 * s, w: 6, thick: 1.5 * s + 1 }); L.route.push({ to: pt(-1, 0, on(c.top)) }); }
      return C;
    },
    /** a Shield guarding a platform: Slam it, or strike it from above */
    shield(len = 12, how = 'slam') {
      const i = enemy('shield', len * 0.55, 0, on(c.top), { facing: towardUs() });
      L.route.push(how === 'slam' ? { slamKill: i } : { killAbove: i });
      C.pad(len, { w: 5 }); return C;
    },
    /** a sentry on the last platform (fraction of its length back from the cursor) */
    scribbler(f, b = 0) { L.route.push({ kill: enemy('scribbler', -c.lastLen * (1 - f), b, on(c.top)) }); return C; },
    /** a Carapace on the last platform (fraction of its length back from the cursor): land on its crown */
    carapace(f, b = 0) { L.route.push({ stomp: enemy('carapace', -c.lastLen * (1 - f), b, on(c.top)) }); return C; },
    /** a mirror turret only a deflected shot can kill: stand where it can see you and send its shot back */
    mirror(a, b = 0, dy = 0) { L.route.push({ deflect: enemy('mirror', a, b, on(c.top) + dy) }); return C; },
    /** low cover `from` metres into the last platform */
    cover(from, b = 0) { const a = -c.lastLen + from; rect(a, a + 1, b - 2, b + 2, c.top, c.top + 1.6); return C; },
    /** an optional bonus target: `a` metres ahead of the cursor (negative = behind), `b` right, `dy` above standing height */
    bonus(a, b = 0, dy = 0, type = 'blot') { enemy(type, a, b, on(c.top) + dy, { bonus: true }); return C; },
    /** solid scenery in the cursor's frame (towers, walls, beams) that is not part of the route */
    solid(a0, a1, b0, b1, y0, y1, kind = 'solid') { rect(a0, a1, b0, b1, c.top + y0, c.top + y1, kind); return C; },
    /** an extra route step at a point in the cursor's frame (to steer the bot through a turn or a shortcut) */
    via(a, b = 0, dy = 0) { L.route.push({ to: pt(a, b, on(c.top) + dy) }); return C; },
    /**
     * wind up around a tower: `laps` times round a square, each side `side` long and climbing `rise`
     * (as a ramp of small steps), turning `turn` at each corner; the tower fills the middle.
     * blots: per side, [[fraction, metres right]], cycled.
     */
    spiral(laps, { side = 16, rise = 2.5, turn = 'right', size = 8, blots = [], towerExtra = 6, crown = null, sides = Math.round(laps * 4) } = {}) {
      const sgn = turn === 'left' ? -1 : 1, inner = size / 2 + 0.4;
      const startTop = c.top, total = sides * rise;
      rect(0.4, side - 0.4, sgn * inner, sgn * (inner + side - 0.8), startTop - 1, startTop + total + towerExtra);
      if (crown) crown(C, { side, size, sgn, top: startTop + total + towerExtra });
      for (let k = 0; k < sides; k++) {
        const bl = blots.length ? blots[k % blots.length] : [];
        // going up: a ramp. Going down: a flat run, then drop onto the next corner
        // (running down steps at speed launches you off every edge, and in the air you can't steer)
        if (rise >= 0) { C.ramp(side, rise, { blots: bl }); C.turn(turn, { size }); }
        else { C.pad(side, { blots: bl }); C.turn(turn, { size, top: c.top + rise }); }
      }
      return C;
    },
    /**
     * the path steps aside around a block building and back; straight ahead, a tunnel runs through it, shut
     * by a cracked wall: Dash through for a shortcut. `off`: how far aside, `len`: the building's depth.
     */
    detour(side, { off = 6, len = 16, bonus = true } = {}) {
      const top = c.top, from = L.route.length, s = side === 'left' ? -1 : 1;
      rect(8, 8 + len, -4, 4, top - 1, top);                          // tunnel floor
      rect(8, 8 + len, -4.8, -4, top, top + 5); rect(8, 8 + len, 4, 4.8, top, top + 5);
      rect(8, 8 + len, -4.8, 4.8, top + 5, top + 5.8);                // roof
      rect(8, 8.8, -4, 4, top, top + 5, 'crack');
      const alt = [{ dashFrom: pt(3.5, 0, on(top)), dashTo: pt(14, 0, on(top)), jump: false }, { to: pt(12 + len, 0, on(top)), corner: true }];
      if (bonus) enemy('blot', 8 + len / 2, s * (8 + off), on(top) + 2.5, { bonus: true });   // something for the long way round
      C.turn(side, { far: false }).pad(off).turn(side === 'left' ? 'right' : 'left').pad(len).turn(side === 'left' ? 'right' : 'left').pad(off).turn(side);
      L.shortcuts.push({ from, to: L.route.length, steps: alt });
      return C;
    },
    /**
     * a U-turn round a gap `width` wide, then `leg` metres back alongside where you came from; jump and
     * Dash straight across the gap for a shortcut. blots: on the way back, [[fraction, metres right]].
     */
    uturn(side, { width = 10, leg = 16, blots = [] } = {}) {
      const top = c.top, from = L.route.length, s = side === 'left' ? -1 : 1;
      const alt = [{ dashFrom: pt(-3, s * 3.4, on(top)), dashTo: pt(-6, s * (8 + width), on(top)), jump: true }];
      C.turn(side).pad(width).turn(side);
      const to = L.route.length;
      // the way back is a touch wider, with a wall along its outside to land against after the Dash across
      const o = side === 'left' ? 1 : -1;
      rect(0, leg, o * 4.4, o * 5, top, top + 3);
      C.pad(leg, { blots, w: 4.4 });
      L.shortcuts.push({ from, to, steps: alt });
      return C;
    },
    /** a watcher (a hazard: it shoots you in the air) `a` ahead of the cursor, `b` right, raised `dy`;
     *  kill: true puts it on the route, to be Slammed */
    watcher(a, b = 0, dy = 0, { kill = false } = {}) {
      const i = enemy('watcher', a, b, on(c.top) + dy);
      if (kill) L.route.push({ slamKill: i });
      return C;
    },
    /** a drummer on the floor here (its rings run along this floor), `beat`: seconds into its first beat */
    drummer(a, b = 0, { beat = 0, kill = false } = {}) {
      const i = enemy('drummer', a, b, on(c.top), { beat });
      if (kill) L.route.push(kill === 'slam' ? { slamKill: i } : { kill: i });   // kill: true strikes it, 'slam' Slams it
      return C;
    },
    /** step down `drop` onto a pad `len` long (walk off the edge) */
    stepDown(drop, len = 12, { w = 4, blots = [], onto = null } = {}) {
      const top = c.top - drop;
      // onto: a blot standing `onto` metres past the edge, to Slam onto (the kill gives the Ink back)
      if (onto !== null) L.route.push({ slamKill: enemy('blot', onto, 0, on(top)) });
      else L.route.push({ to: pt(3, 0, on(top)) });
      C.pad(len, { top, w, blots });
      return C;
    },
    /**
     * a trapdoor: a scribbled patch `len` long, walled in, over a corridor `depth` below that runs on `run`
     * under a roof. The only way on is down through the patch: Slam it.
     */
    trapdoor(len = 8, { depth = 6, run = 16, w = 4 } = {}) {
      const top = c.top, low = top - depth;
      rect(0, len, -w, w, top - 0.5, top, 'scribble');
      rect(0, len + run, -w, w, low - 1, low);                                    // the corridor floor
      rect(0, len + run, -w - 0.6, -w, low, top + 4); rect(0, len + run, w, w + 0.6, low, top + 4);   // its sides
      rect(len, len + run, -w, w, top - 0.5, top);                                // its roof
      rect(len, len + 0.6, -w, w, top, top + 4);                                  // a wall past the patch
      L.route.push({ slam: at(len / 2) });
      L.route.push({ to: pt(len + 3, 0, on(low)) });
      advance(len + run); c.top = low; c.lastLen = len + run; return C;
    },
    /**
     * Carapaces standing on thin pillars over a void, `spacing` apart: no floor to land on, only their
     * crowns. Stomp one and it throws you to the next. Each pillar's top is `drop` below the cursor's floor.
     */
    shells(count, spacing = 8, { drop = 1.5, land = 12, rise = 0 } = {}) {
      let a = 0; const top = c.top - drop;
      for (let i = 0; i < count; i++) {
        a += spacing; const t = top + rise * i;
        rect(a - 0.5, a + 0.5, -0.5, 0.5, t - 14, t);
        L.route.push({ stomp: enemy('carapace', a, 0, on(t)) });
      }
      advance(a + spacing * 0.55); C.pad(land, { top: top + rise * (count - 1) + drop }); return C;
    },
    /** a Shield `a` metres into the last platform (negative: back from its end), facing back down the path */
    guard(a, b = 0, { how = 'slam' } = {}) {
      const i = enemy('shield', a < 0 ? a : -c.lastLen + a, b, on(c.top), { facing: towardUs() });
      L.route.push(how === 'slam' ? { slamKill: i } : how === 'none' ? { to: pt(a < 0 ? a : -c.lastLen + a, b, on(c.top)) } : { killAbove: i });
      return C;
    },
    /** a tight group of Shields `a` metres into the last platform, at `spots` [[forward, right]] round it:
     *  one Slam in the middle takes them all */
    phalanx(a, spots = [[0, 0], [-1.6, -1.9], [-1.6, 1.9]], { b = 0 } = {}) {
      const at0 = -c.lastLen + a;
      spots.forEach(([da, db]) => enemy('shield', at0 + da, b + db, on(c.top), { facing: towardUs() }));
      const ma = spots.reduce((n, q) => n + q[0], 0) / spots.length, mb = spots.reduce((n, q) => n + q[1], 0) / spots.length;
      L.route.push({ slam: at(at0 + ma, b + mb) });   // the middle of the group
      return C;
    },
    /** the last platform, with the exit gate */
    gate(len = 16) {
      const top = c.top;
      rect(0, len, -5, 5, top - 1, top);
      const [x0, z0] = at(len - 3.6, -5), [x1, z1] = at(len - 2.4, 5);
      L.gate = { min: [Math.min(x0, x1), top, Math.min(z0, z1)], max: [Math.max(x0, x1), top + 7, Math.max(z0, z1)], face: [...fw()] };
      advance(len); return C;
    },
    done() { return L; },
  };
  return C;
}
