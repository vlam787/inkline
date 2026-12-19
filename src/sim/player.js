import { TUNE } from './config.js';
import { createBody, stepBody, groundTopBelow, freeAt } from './physics.js';
import { pickTarget, pickAnchor, rayHit } from './targeting.js';
import { v, sub, len, norm, scale, hlen } from './vec.js';
import { killableBy } from './enemies.js';

export function createPlayer(spawn, startInk) {
  return {
    body: createBody(v(spawn[0], spawn[1], spawn[2])),
    ink: startInk, airStrokeUsed: false, jumped: false, jumpCut: false,
    jumpBuffer: 0, strikeCooldown: 0,
    lunge: null, dash: null, slamming: false, grapple: null,
    facing: Math.PI, dead: false, target: null, anchor: null, hookAim: null, hookCd: 0, deflectT: 0, deflectCd: 0,
  };
}

const anyStrike = () => true;

/** Falling onto ground within the jump-buffer window: a jump press should buffer, not spend an Up Stroke. */
function landingSoon(b, blocks) {
  if (b.vel.y >= 0) return false;
  const top = groundTopBelow(b.pos, blocks);
  if (top === null) return false;
  const t = TUNE.jumpBuffer, fall = -b.vel.y * t + 0.5 * TUNE.gravity * t * t;
  return (b.pos.y - TUNE.bodyHalf.y) - top <= fall;
}

/** Where a hook fired along the crosshair would catch a solid surface (within range), or null. */
export function wallHook(pos, forward, blocks) {
  const f = norm(forward), R = TUNE.grappleRange, eye = v(pos.x, pos.y + 0.6, pos.z);
  const t = rayHit(eye, v(eye.x + f.x * R, eye.y + f.y * R, eye.z + f.z * R), blocks);
  return t !== null && t > 0 ? v(eye.x + f.x * R * t, eye.y + f.y * R * t, eye.z + f.z * R * t) : null;
}

function spendInk(p, evs) {
  if (p.ink < 1) { evs.push({ type: 'noInk' }); return false; }
  p.ink -= 1; return true;
}

function killEnemy(p, e, evs, via = 'strike') {
  if (!killableBy(e, via)) return false;
  e.alive = false;
  p.ink = Math.min(TUNE.maxInk, p.ink + 1);
  p.airStrokeUsed = false;
  evs.push({ type: 'kill', enemy: e, via });
  return true;
}

/**
 * Which way a strike sends you on. Running, a kill turns you toward the enemy (up to strikeMaxTurn, enough to take a
 * corner through it); for one you have already passed the turn fades away to nothing by strikeNoTurn: you keep
 * going the way you were instead of being flung back round (turning to hit one you just ran by, say).
 */
function exitHeading(heading, toward) {
  if (!heading) return toward;   // standing still: along the line of the strike
  const cos = Math.max(-1, Math.min(1, heading.x * toward.x + heading.z * toward.z)), ang = Math.acos(cos);
  const max = TUNE.strikeMaxTurn * Math.PI / 180, fade = TUNE.strikeNoTurn * Math.PI / 180;
  const turn = ang <= max ? ang : Math.max(0, max * (fade - ang) / (fade - max));
  const side = Math.sign(heading.x * toward.z - heading.z * toward.x) || 1, c = Math.cos(turn), s = Math.sin(turn * side);
  // rotate heading by turn toward 'toward' (in the x-z plane)
  return v(heading.x * c - heading.z * s, 0, heading.x * s + heading.z * c);
}
function hdir(vec, fallbackYaw) {
  const l = Math.hypot(vec.x, vec.z);
  return l > 1e-6 ? v(vec.x / l, 0, vec.z / l) : v(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
}

function moveNormally(p, input, h, runScale = 1) {
  const G = TUNE.groundSpeed * runScale;   // a mode can slow the run (Survival)
  const b = p.body, vel = b.vel;
  const m = input.move, ml = Math.min(1, Math.hypot(m.x, m.z));
  const wd = ml > 1e-6 ? v(m.x / Math.hypot(m.x, m.z), 0, m.z / Math.hypot(m.x, m.z)) : v();
  const speed = hlen(vel);
  if (b.onGround) {
    const along = vel.x * wd.x + vel.z * wd.z;
    // up a ramp you run slower, and speed above that bleeds off fast
    const rd = b.groundBlock?.ramp ? b.groundBlock.rampDir : null, uphill = rd && (vel.x * rd[0] + vel.z * rd[1] > 0.5 || wd.x * rd[0] + wd.z * rd[1] > 0.3);
    const run = uphill ? G * TUNE.rampSlow : G, fric = uphill ? TUNE.rampDrag : TUNE.friction;
    if (speed > run && along > 0) {
      // keep momentum, bleed the excess slowly and steer toward input
      const ns = Math.max(run, speed - fric * h);
      const turn = Math.min(1, 6 * h);
      const dx = vel.x / speed * (1 - turn) + wd.x * turn, dz = vel.z / speed * (1 - turn) + wd.z * turn;
      const dl = Math.hypot(dx, dz) || 1;
      vel.x = dx / dl * ns; vel.z = dz / dl * ns;
    } else {
      const tx = wd.x * ml * run - vel.x, tz = wd.z * ml * run - vel.z;
      const tl = Math.hypot(tx, tz), mx = TUNE.groundAccel * h;
      if (tl <= mx) { vel.x += tx; vel.z += tz; } else { vel.x += tx / tl * mx; vel.z += tz / tl * mx; }
    }
  } else if (ml > 1e-6) {
    const along = vel.x * wd.x + vel.z * wd.z;
    const add = Math.min(TUNE.airAccel * h, Math.max(0, G * ml - along));
    vel.x += wd.x * add; vel.z += wd.z * add;
  }
}

/** Advance the player one fixed step. Returns events. */
export function updatePlayer(p, input, ctx, h) {
  const evs = [];
  if (p.dead) return evs;
  const b = p.body, canStrike = ctx.canStrike || anyStrike;

  p.sinceBurst = p.dash || p.lunge ? 0 : (p.sinceBurst ?? 99) + h;
  if (!p.dash && !p.lunge && !p.grapple && p.overspeed) {
    // the overspeed of a chained dash fades back to a normal dash's speed: momentum kept, not the boost
    const b0 = p.body, hv = Math.hypot(b0.vel.x, b0.vel.z);
    if (hv <= TUNE.dashSpeed) p.overspeed = false;
    else { const k = (TUNE.dashSpeed + (hv - TUNE.dashSpeed) * Math.exp(-h / TUNE.overspeedBleed)) / hv; b0.vel.x *= k; b0.vel.z *= k; }
  }
  p.jumpBuffer = input.jumpPressed ? TUNE.jumpBuffer : Math.max(0, p.jumpBuffer - h);
  p.strikeCooldown = Math.max(0, p.strikeCooldown - h);
  p.target = pickTarget(b.pos, input.forward, ctx.enemies, ctx.blocks, { ...(ctx.aim || {}), keep: p.target });
  p.anchor = pickAnchor(b.pos, input.forward, ctx.anchors, ctx.blocks);
  p.hookAim = p.anchor ? null : wallHook(b.pos, input.forward, ctx.blocks);

  // --- actions that start this step ---
  if (input.strikePressed && !p.lunge) {
    if (p.target) {
      const d = len(sub(p.target.pos, b.pos));
      const speed = Math.min(TUNE.lungeMaxSpeed, Math.max(d / TUNE.lungeTime, TUNE.strikeMinSpeed));
      const run = Math.hypot(b.vel.x, b.vel.z);
      p.lunge = { t: 0, target: p.target, speed, dur: d / speed, allowed: canStrike(p.target, b.pos), keep: run,
        heading: run > TUNE.strikeKeepHeading ? v(b.vel.x / run, 0, b.vel.z / run) : null };
      p.dash = null; p.grapple = null; p.slamming = false;
      evs.push({ type: 'strike', enemy: p.target });
    } else if (p.strikeCooldown <= 0) {
      p.strikeCooldown = TUNE.whiffCooldown;
      evs.push({ type: 'whiff' });
    }
  }
  if (input.dashPressed && !p.lunge && spendInk(p, evs)) {
    const m = input.move;
    const dir = Math.hypot(m.x, m.z) > 0.1 ? hdir(v(m.x, 0, m.z), p.facing) : hdir(input.forward, p.facing);
    // a dash keeps any faster speed you already had that way; chained onto a dash or strike it adds a little more
    const along = b.vel.x * dir.x + b.vel.z * dir.z, chained = p.sinceBurst < TUNE.dashChainWindow;
    const speed = Math.min(TUNE.dashMaxSpeed, Math.max(TUNE.dashSpeed, along) + (chained ? TUNE.dashChainBonus : 0));
    p.overspeed = speed > TUNE.dashSpeed;
    p.dash = { t: TUNE.dashTime, dir, speed, scale: ctx.dashScale ?? 1 }; p.grapple = null; p.slamming = false;   // a chain restarts the dash, it never stacks
    evs.push({ type: 'dash', dir });
  }
  if (input.slamPressed && !b.onGround && !p.slamming && !p.lunge && spendInk(p, evs)) {
    p.slamming = true; p.dash = null; p.grapple = null;
    evs.push({ type: 'slam' });
  }
  // grappling hook: a ring in the aim cone, else the first solid surface along the crosshair
  if (input.grapplePressed && !p.lunge) {
    const anchor = p.anchor || null, point = anchor ? { ...anchor.pos } : p.hookAim;
    if (point && (anchor || p.hookCd <= 0)) {   // rings are laid out as chains: no cooldown on them
      const to = sub(point, b.pos), d = len(to);
      p.grapple = { t: 0, anchor, point, len: Math.max(TUNE.ropeMin, d) };
      p.dash = null; p.slamming = false; p.jumped = false;
      if (d > 1e-6) { b.vel.x += to.x / d * TUNE.grappleYank; b.vel.y += to.y / d * TUNE.grappleYank; b.vel.z += to.z / d * TUNE.grappleYank; }
      evs.push({ type: 'grapple', anchor, point });
    }
  }
  if (!p.grapple && p.hookCd > 0) p.hookCd -= h;
  // letting go of E drops the rope; jumping off it gives a boost (and doesn't spend an Up Stroke)
  let jumpUsed = false;
  if (p.grapple && !input.grapplePressed) {
    if (input.jumpPressed) {
      p.grapple = null; jumpUsed = true; p.hookCd = TUNE.grappleCooldown;
      b.vel.y = Math.max(b.vel.y, 0) + TUNE.ropeJumpBoost; p.jumped = false; p.airStrokeUsed = false;
      evs.push({ type: 'grappleJump' });
    } else if (!input.grappleHeld) { p.grapple = null; p.hookCd = TUNE.grappleCooldown; }
  }

  // --- jumping ---
  const canGroundJump = !p.jumped && (b.onGround || b.sinceGround <= TUNE.coyote);
  if (jumpUsed) { /* the jump went into leaving the rope */ }
  else if (p.jumpBuffer > 0 && canGroundJump && !p.lunge) {
    b.vel.y = TUNE.jumpVel; p.jumpBuffer = 0; p.jumped = true; p.jumpCut = false;
    evs.push({ type: 'jump' });
  } else if (input.jumpPressed && !canGroundJump && !b.onGround && !p.airStrokeUsed && !p.lunge && !p.slamming && !landingSoon(b, ctx.blocks)) {
    if (spendInk(p, evs)) {
      b.vel.y = TUNE.airJumpVel; p.airStrokeUsed = true; p.jumped = true; p.jumpCut = false; p.jumpBuffer = 0;
      p.dash = null; p.grapple = null;
      evs.push({ type: 'airJump' });
    }
  }
  if (!input.jumpHeld && p.jumped && !p.jumpCut && b.vel.y > 0 && !p.grapple) { b.vel.y *= 0.5; p.jumpCut = true; }

  // --- velocity for this step ---
  b.gravityScale = 1;
  if (p.lunge) {
    const dir = norm(sub(p.lunge.target.pos, b.pos));
    const nv = scale(dir, p.lunge.speed);
    b.vel.x = nv.x; b.vel.y = nv.y; b.vel.z = nv.z; b.gravityScale = 0;
  } else if (p.dash) {
    const D = p.dash, over = Math.max(0, D.speed - TUNE.dashSpeed), prog = 1 - Math.max(0, D.t) / TUNE.dashTime;
    const sp = TUNE.dashSpeed + over * (1 - TUNE.dashTaper * prog) + Math.min(0, D.speed - TUNE.dashSpeed);   // extra speed eases off
    b.vel.x = D.dir.x * sp * D.scale; b.vel.z = D.dir.z * sp * D.scale; b.vel.y = 0; b.gravityScale = 0;
  } else if (p.grapple) {
    // a real rope: gravity and your facing swing you; the rope only pulls when taut, and slowly reels in
    const G = p.grapple; G.t += h;
    moveNormally(p, input, h, ctx.runScale ?? 1);
    // winch in while still swinging toward the hook and below it; past it the rope holds, so the arc carries you up
    // (a ring winches from any height and takes up slack, so it always flings you round it)
    const toHx = G.point.x - b.pos.x, toHz = G.point.z - b.pos.z, toward = b.vel.x * toHx + b.vel.z * toHz > 0;
    if (G.anchor && toward) G.len = Math.max(TUNE.ropeMin, Math.min(G.len, len(sub(b.pos, G.point))) - TUNE.ringReelSpeed * h);
    else if (!G.anchor && toward && b.pos.y < G.point.y - 1) G.len = Math.max(TUNE.ropeMin, G.len - TUNE.reelSpeed * h);   // winches you up to it, never into a loop over it
    b.vel.y -= TUNE.gravity * h; b.gravityScale = 0;
    const r = sub(b.pos, G.point), d = len(r);
    if (d > 1e-6) {
      const n = scale(r, 1 / d), f = input.forward, fn = f.x * n.x + f.y * n.y + f.z * n.z;
      const tx = f.x - n.x * fn, ty = f.y - n.y * fn, tz = f.z - n.z * fn, tl = Math.hypot(tx, ty, tz);
      // facing pushes you along the swing, in proportion to how much of it lies across the rope
      if (tl > 0.05) { const k = TUNE.swingAccel * h; b.vel.x += tx * k; b.vel.y += ty * k; b.vel.z += tz * k; }
      // where this step would end up; if past the rope, take out the outward speed and pull back onto it
      const nx = b.pos.x + b.vel.x * h - G.point.x, ny = b.pos.y + b.vel.y * h - G.point.y, nz = b.pos.z + b.vel.z * h - G.point.z;
      const nd = Math.hypot(nx, ny, nz);
      if (nd > G.len) {
        const m = { x: nx / nd, y: ny / nd, z: nz / nd };
        const vn = b.vel.x * m.x + b.vel.y * m.y + b.vel.z * m.z;
        if (vn > 0) { b.vel.x -= m.x * vn; b.vel.y -= m.y * vn; b.vel.z -= m.z * vn; }
        const over = Math.max(0, d - G.len) / h;
        b.vel.x -= n.x * over; b.vel.y -= n.y * over; b.vel.z -= n.z * over;
      }
      const sp = Math.hypot(b.vel.x, b.vel.y, b.vel.z);
      if (sp > TUNE.swingMaxSpeed) { const k = TUNE.swingMaxSpeed / sp; b.vel.x *= k; b.vel.y *= k; b.vel.z *= k; }
    }
  } else if (p.slamming) {
    b.vel.x *= 0.9; b.vel.z *= 0.9; b.vel.y = -TUNE.slamSpeed;
  } else {
    moveNormally(p, input, h, ctx.runScale ?? 1);
  }

  const preV = { x: b.vel.x, z: b.vel.z };
  const r = stepBody(b, ctx.blocks, h);

  // --- a ramp: running up it bleeds your speed down (a Dash, or a dash-strike, carries straight up it) ---
  const rg = b.onGround && b.groundBlock?.ramp ? b.groundBlock.rampDir : null;
  if (rg && !p.dash && !p.lunge && b.vel.x * rg[0] + b.vel.z * rg[1] > 0.5) {
    const sp = Math.hypot(b.vel.x, b.vel.z), cap = TUNE.groundSpeed * TUNE.rampSlow;
    if (sp > cap) { const k = Math.max(cap, sp - TUNE.rampDrag * h) / sp; b.vel.x *= k; b.vel.z *= k; }
  }

  // --- a Dash (or a dash-strike) smashes a cracked wall it runs into, and carries straight on; so does the
  //     speed a dash or a kill leaves you with, if you hit the wall before it fades ---
  if (r.hitWall && r.wallBlock && r.wallBlock.kind === 'crack' && (p.dash || p.lunge || Math.hypot(preV.x, preV.z) >= TUNE.crackSpeed)) {
    r.wallBlock.broken = true; r.hitWall = false;
    b.vel.x = preV.x; b.vel.z = preV.z;
    evs.push({ type: 'breakWall', block: r.wallBlock });
  }

  // --- mantle: pushing into a ledge just above your reach in the air pulls you up onto it ---
  const pushing = Math.hypot(input.move.x, input.move.z) > 0.1;
  if (r.hitWall && r.wallBlock && !b.onGround && pushing && !p.lunge && !p.dash && !p.slamming && !p.grapple && b.vel.y > -12) {
    const w = r.wallBlock, rise = w.max[1] - (b.pos.y - TUNE.bodyHalf.y);
    // only a real ledge: the thin top of a wall (a course edge) is not something to climb onto and over
    const deep = Math.abs(input.move.x) > Math.abs(input.move.z) ? w.max[0] - w.min[0] : w.max[2] - w.min[2];
    if (rise > 0 && rise <= TUNE.mantleHeight && deep >= TUNE.mantleMinDepth) {
      const ml = Math.hypot(input.move.x, input.move.z);
      const to = { x: b.pos.x + input.move.x / ml * 0.4, y: w.max[1] + TUNE.bodyHalf.y + 1e-3, z: b.pos.z + input.move.z / ml * 0.4 };
      if (freeAt(to, ctx.blocks)) {
        b.pos.x = to.x; b.pos.y = to.y; b.pos.z = to.z;
        const keep = Math.min(TUNE.groundSpeed, Math.max(Math.hypot(preV.x, preV.z) * 0.8, TUNE.groundSpeed * 0.6));
        b.vel.x = input.move.x / ml * keep; b.vel.z = input.move.z / ml * keep; b.vel.y = 3;
        evs.push({ type: 'mantle' });
      }
    }
  }

  // --- resolve after moving ---
  if (p.lunge) {
    const L = p.lunge, to = sub(L.target.pos, b.pos), d = len(to);
    L.t += h;
    if (d <= 1.2 || d < L.speed * h) {
      p.lunge = null;
      // a shield you hit head-on: with Ink you punch straight through it (the kill refunds the Ink)
      const pierce = !L.allowed && p.ink >= 1 && killableBy(L.target, 'pierce');
      if (pierce) { p.ink -= 1; evs.push({ type: 'pierce', enemy: L.target }); }
      if (L.allowed || pierce) {
        const inkBefore = p.ink;   // breaking a shield drains the Ink: that kill gives none back
        // carry momentum along the line of the strike: hit from below and you fly up and over,
        // hit level and you shoot forward; capped so it stays controllable
        const hd = exitHeading(L.heading, hdir(to, p.facing)), d3 = len(to) > 1e-6 ? norm(to) : { x: hd.x, y: 0, z: hd.z };
        const s = Math.min(TUNE.strikeMaxExit, Math.max(TUNE.strikeMinSpeed, L.keep));
        const vy = Math.max(-8, Math.min(TUNE.strikeMaxUp, d3.y * s + TUNE.strikePop));
        const hm = Math.min(Math.sqrt(Math.max(0, s * s - (d3.y * s) ** 2)), Math.sqrt(Math.max(0, TUNE.strikeMaxExit ** 2 - vy * vy)));
        b.vel.x = hd.x * hm; b.vel.z = hd.z * hm; b.vel.y = vy;
        p.jumped = false;
        killEnemy(p, L.target, evs);
        if (pierce) p.ink = inkBefore;
      } else {
        const back = norm(to);
        b.vel.x = -back.x * 6; b.vel.z = -back.z * 6; b.vel.y = 5;
        evs.push({ type: 'blocked', enemy: L.target });
      }
    } else if (L.t > Math.max(TUNE.lungeTime, L.dur) * 1.6 || !L.target.alive) {
      p.lunge = null;
    }
  }
  if (p.dash) {
    // a Dash Line cuts through anything in its way, shields included; a Carapace's armour throws you back
    for (const e of ctx.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z;
      if (Math.hypot(dx, dz) > TUNE.dashHitRadius || Math.abs(e.pos.y - b.pos.y) > 1.6) continue;
      if (e.type === 'carapace') {
        const l = Math.hypot(dx, dz) || 1;
        b.vel.x = -dx / l * 7; b.vel.z = -dz / l * 7; b.vel.y = 5; b.onGround = false;
        evs.push({ type: 'blocked', enemy: e });
        p.dash = null; break;
      }
      killEnemy(p, e, evs, 'dash');
    }
  }
  if (p.dash) {
    p.dash.t -= h; if (p.dash.t <= 0) p.dash = null;
  }
  if (p.slamming && b.onGround) {
    const g = b.groundBlock;
    if (g && g.kind === 'scribble') {
      g.broken = true; b.onGround = false;
      evs.push({ type: 'breakFloor', block: g });
    } else {
      p.slamming = false;
      const kills = [];
      for (const e of ctx.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, dy = e.pos.y - b.pos.y;
        if (Math.hypot(dx, dz) <= TUNE.slamRadius && Math.abs(dy) <= 2.5 && killEnemy(p, e, evs, 'slam')) kills.push(e);
      }
      b.vel.y = input.jumpHeld ? TUNE.jumpVel * 1.2 : 0;
      if (input.jumpHeld) { b.onGround = false; p.jumped = false; }
      evs.push({ type: 'slamLand', kills });
    }
  }
  // --- a stomp: come down on a Carapace's crown. It costs nothing, kills it, and bounces you up ---
  if (!b.onGround && b.vel.y < 0 && !p.slamming) {
    const feet = b.pos.y - TUNE.bodyHalf.y;
    for (const e of ctx.enemies) {
      if (!e.alive || e.type !== 'carapace') continue;
      const crown = e.pos.y + TUNE.crownHeight;
      if (Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) > TUNE.stompRadius || feet > crown + 0.35 || feet < crown - 0.9) continue;
      if (killEnemy(p, e, evs, 'stomp')) {
        b.vel.y = TUNE.stompBounce; p.jumped = false; p.airStrokeUsed = false;
        evs.push({ type: 'stomp', enemy: e });
        break;
      }
    }
  }
  if (b.onGround && b.vel.y <= 0) { p.jumped = false; p.airStrokeUsed = false; }
  if (r.landed) evs.push({ type: 'land' });
  if (hlen(b.vel) > 0.5) p.facing = Math.atan2(b.vel.x, b.vel.z);
  if (r.touchedKill) { p.dead = true; evs.push({ type: 'death', cause: 'hazard' }); }
  return evs;
}
