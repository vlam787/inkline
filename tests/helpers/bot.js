// A scripted player that drives the real sim through a level along a waypoint route.
import { TUNE } from '../../src/sim/config.js';
import { createWorld, stepWorld, usesLeft } from '../../src/sim/world.js';
import { HAZARD } from '../../src/sim/enemies.js';

const h = 1 / 120;
const HY = TUNE.bodyHalf.y;

function support(blocks, x, z, belowY) {
  let top = null;
  for (const b of blocks) {
    if (b.broken || b.kind === 'kill') continue;
    if (x < b.min[0] || x > b.max[0] || z < b.min[2] || z > b.max[2]) continue;
    if (b.max[1] <= belowY + 0.05 && (top === null || b.max[1] > top)) top = b.max[1];
  }
  return top;
}

/** where a ballistic arc from here first comes down on something (null: nothing within 2.5 s) */
function landing(blocks, pos, vel) {
  let x = pos.x, y = pos.y, z = pos.z, vy = vel.y;
  for (let t = 0; t < 2.5; t += 1 / 30) {
    const ny = y + vy / 30 - TUNE.gravity / 1800; vy -= TUNE.gravity / 30;
    const nx = x + vel.x / 30, nz = z + vel.z / 30;
    const top = support(blocks, nx, nz, y - HY);
    if (top !== null && ny - HY <= top) return { x: nx, z: nz, top };
    x = nx; y = ny; z = nz;
  }
  return null;
}

/**
 * route: array of steps
 *  { kill: i }            strike enemy i (by index)
 *  { slamKill: i }        slam onto enemy i
 *  { stomp: i }           jump and land on enemy i's crown (a Carapace)
 *  { to: [x,y,z] }        walk/jump to a point
 *  { slam: [x,z] }        go above x,z and slam (breaks scribble floors)
 *  { grapple: 'id' }      grapple the anchor with this id
 *  { dashAt: z }          dash when passing z (for long gaps)
 *  { dashFrom, dashTo, jump }  run to dashFrom, (jump,) then Dash toward dashTo (gaps, cracked walls)
 *  { hook: [x,y,z] }      fire the grappling hook at that point (a beam) and swing on past it
 *  { deflect: i }         face mirror turret i and send its shot back
 * Returns { finished, time, log, world }.
 */
/** Like a player, the bot only strikes once the enemy is within the turn a kill can give it (strikeMaxTurn of
 *  its heading); one further round, behind it, it steers round to first, since the kill would not turn it. */
function turnable(b, at) {
  const sp = Math.hypot(b.vel.x, b.vel.z);
  if (sp <= TUNE.strikeKeepHeading) return true;
  const dx = at.x - b.pos.x, dz = at.z - b.pos.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return true;
  return (b.vel.x * dx + b.vel.z * dz) / (sp * d) >= Math.cos(TUNE.strikeMaxTurn * Math.PI / 180);
}

export function runRoute(level, route, { maxTime = 120, debug = false, storage } = {}) {
  const w = createWorld(level, storage);
  const log = [];
  let i = 0, t = 0, grappling = false, stuckT = 0, lastProgress = Infinity, lastSlamLand = -9;
  while (t < maxTime && w.state !== 'finished' && w.state !== 'dead') {
    const p = w.player, b = p.body, pos = b.pos, step = route[i];
    const gate = w.level.gate;
    let goal, wantEnemy = null, anchor = null;
    if (!step) goal = { x: (gate.min[0] + gate.max[0]) / 2, y: gate.min[1] + HY, z: (gate.min[2] + gate.max[2]) / 2 };
    else if (step.kill !== undefined || step.slamKill !== undefined || step.killAbove !== undefined || step.stomp !== undefined) { wantEnemy = w.enemies[step.kill ?? step.slamKill ?? step.killAbove ?? step.stomp]; goal = wantEnemy.pos; }
    else if (step.to) goal = { x: step.to[0], y: step.to[1], z: step.to[2] };
    else if (step.slam) goal = { x: step.slam[0], y: pos.y, z: step.slam[1] };
    else if (step.grapple) { anchor = w.anchors.find(a => a.id === step.grapple); goal = anchor.pos; }
    else if (step.hook) { anchor = { pos: { x: step.hook[0], y: step.hook[1], z: step.hook[2] } }; goal = anchor.pos; }
    else if (step.dashFrom) { const q = (step.phase ?? 0) === 0 ? step.dashFrom : step.dashTo; goal = { x: q[0], y: q[1], z: q[2] }; }
    else if (step.deflect !== undefined) { wantEnemy = null; goal = w.enemies[step.deflect].pos; }
    else if (step.dashAt !== undefined) goal = { x: 0, y: pos.y, z: step.dashAt - 10 };
    const dx = goal.x - pos.x, dy = goal.y - pos.y, dz = goal.z - pos.z;
    const hd = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy, dz);
    const fwd = d3 > 1e-6 ? { x: dx / d3, y: dy / d3, z: dz / d3 } : { x: 0, y: 0, z: -1 };
    const inp = { move: hd > 0.3 ? { x: dx / hd, z: dz / hd } : { x: 0, z: 0 }, jumpPressed: false, jumpHeld: true,
      strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, forward: fwd };
    const ahead = inp.move;
    const groundAhead = support(w.blocks, pos.x + ahead.x * 1.2, pos.z + ahead.z * 1.2, pos.y - HY);
    const watched = w.enemies.some(e => e.alive && e.type === 'watcher');
    // under a watcher, walk off a step onto the floor below rather than jump (less time in the air)
    const onEdge = b.onGround && (groundAhead === null || (!watched && groundAhead < pos.y - HY - 0.5));
    const below = support(w.blocks, pos.x, pos.z, pos.y - HY);
    const goalTop = goal.y - HY;

    if (wantEnemy) {
      if (!wantEnemy.alive) { i++; continue; }
      if (step.stomp !== undefined) {
        // a full held jump carries about half a second per 14 m/s before it comes down through crown height
        const sp = Math.hypot(b.vel.x, b.vel.z), reach = Math.max(3, sp * 0.5);
        if (b.onGround && hd <= reach && hd > 1.5) inp.jumpPressed = true;
        else if (onEdge) inp.jumpPressed = true;
        else if (!b.onGround) {
          // in the air: pace yourself to be over the crown as you come down to it (ease off, or push on)
          const crown = wantEnemy.pos.y + TUNE.crownHeight + 0.1, feet = pos.y - HY, g = TUNE.gravity;
          const disc = b.vel.y * b.vel.y + 2 * g * (feet - crown);
          if (disc > 0 && hd > 0.3) {
            const tl = (b.vel.y + Math.sqrt(disc)) / g, want = hd / Math.max(0.05, tl), sp = Math.hypot(b.vel.x, b.vel.z);
            if (sp > want + 0.5) inp.move = { x: -b.vel.x / (sp || 1), z: -b.vel.z / (sp || 1) };   // too fast: brake
          }
        }
      } else if (step.slamKill !== undefined) {
        if (hd < (watched ? TUNE.slamRadius * 0.8 : 1.0) && !b.onGround && !p.slamming) inp.slamPressed = true;
        else if (b.onGround && hd < 3 && !(watched && dy < -1)) inp.jumpPressed = true;   // a target below: just walk off
        else if (onEdge) inp.jumpPressed = true;
      } else if (step.killAbove !== undefined) {
        if (!b.onGround && pos.y - wantEnemy.pos.y >= 1.2 && p.target === wantEnemy && !p.lunge) inp.strikePressed = true;
        else if (b.onGround && hd < 4.5) inp.jumpPressed = true;
        else if (onEdge) inp.jumpPressed = true;
      } else if (p.target === wantEnemy && !p.lunge && turnable(b, wantEnemy.pos)) inp.strikePressed = true;
      else if (onEdge || (b.onGround && dy > 1.6 && hd < 6)) inp.jumpPressed = true;
    } else if (step && step.to) {
      if ((hd < (step.corner ? 3 : 1.2)) && Math.abs(dy) < 1.5) { i++; continue; }
      if (step.corner && b.onGround) { /* cutting a corner: never jump off its far side */ }
      else if (onEdge || (b.onGround && dy > 0.8 && hd < 4)) inp.jumpPressed = true;
      // a ledge taller than a jump: Up Stroke near the apex
      else if (!b.onGround && dy > 1.6 && b.vel.y < 1.5 && !p.airStrokeUsed && p.ink > 0) inp.jumpPressed = true;
      const slow = Math.min(1, hd / 3); inp.move = { x: inp.move.x * slow, z: inp.move.z * slow };
    } else if (step && step.slam) {
      if (p.slamming) { /* wait */ }
      else if (b.onGround && step.started) { i++; continue; }   // slammed and landed: on to the next step
      else if (hd < 1.0 && !b.onGround && !step.started) { inp.slamPressed = true; step.started = true; }
      else if (b.onGround && hd < 2.5) inp.jumpPressed = true;
      else if (onEdge) inp.jumpPressed = true;
    } else if (step && step.dashFrom) {
      const ph = step.phase ?? 0;
      if (ph === 0) {
        // on the dash line and level with (or already past) its start: go now
        const [fx, , fz] = step.dashFrom, [tx, , tz] = step.dashTo, ll = Math.hypot(tx - fx, tz - fz);
        const ux = (tx - fx) / ll, uz = (tz - fz) / ll, rx = pos.x - fx, rz = pos.z - fz;
        const along = rx * ux + rz * uz, lat = Math.abs(rx * uz - rz * ux);
        if ((hd < 1.5 || (along > -1.5 && along < ll - 2 && lat < 4)) && Math.abs(pos.y - step.dashFrom[1]) < 2) {
          const ax = tx - pos.x, az = tz - pos.z, al = Math.hypot(ax, az) || 1;   // straight at the far side from here
          inp.forward = { x: ax / al, y: 0, z: az / al }; inp.move = { x: ax / al, z: az / al };
          if (step.jump && b.onGround) { inp.jumpPressed = true; step.phase = 1; }
          else { inp.dashPressed = true; step.phase = 2; }
        } else if (onEdge) inp.jumpPressed = true;
      } else if (ph === 1) {
        const ax = step.dashTo[0] - pos.x, az = step.dashTo[2] - pos.z, al = Math.hypot(ax, az) || 1;
        inp.forward = { x: ax / al, y: 0, z: az / al }; inp.move = { x: ax / al, z: az / al };
        if (!b.onGround && b.vel.y < 4) { inp.dashPressed = true; step.phase = 2; }
      } else if (!p.dash && t > 0) {
        if (b.onGround || hd < 2) { step.phase = 0; i++; continue; }
      }
    } else if (step && step.deflect !== undefined) {
      const e = w.enemies[step.deflect];
      if (!e.alive) { i++; continue; }
      if (hd < 11) inp.move = { x: 0, z: 0 };          // stand where it can see you
      const near = w.projectiles.find(pr => !pr.reflected && Math.hypot(pr.pos.x - pos.x, pr.pos.y - pos.y, pr.pos.z - pos.z) < TUNE.deflectRadius * 0.8);
      if (near && p.deflectCd <= 0) inp.deflectPressed = true;
    } else if (step && (step.grapple || step.hook)) {
      // swing: hook the ring, hold E facing on down the course, let go past the ring as the arc levels out
      const hookPending = w.hitStop > 0 || (w.pending && w.pending.grapplePressed);   // the press waits out a hit stop
      if (grappling && !p.grapple && !hookPending) { grappling = false; i++; continue; }
      if (grappling && !p.grapple) inp.grappleHeld = true;
      else if (grappling) {
        inp.grappleHeld = true;
        // the course runs from this ring toward whatever the route wants next
        const nx = route[i + 1], gate2 = w.level.gate;
        const nextPos = !nx ? { x: (gate2.min[0] + gate2.max[0]) / 2, z: (gate2.min[2] + gate2.max[2]) / 2 }
          : nx.grapple ? w.anchors.find(a => a.id === nx.grapple).pos
          : nx.to ? { x: nx.to[0], z: nx.to[2] }
          : nx.hook ? { x: nx.hook[0], z: nx.hook[2] }
          : nx.dashFrom ? { x: nx.dashFrom[0], z: nx.dashFrom[2] }
          : nx.slam ? { x: nx.slam[0], z: nx.slam[1] }
          : (nx.kill ?? nx.slamKill ?? nx.killAbove ?? nx.deflect) !== undefined ? w.enemies[nx.kill ?? nx.slamKill ?? nx.killAbove ?? nx.deflect].pos
          : { x: anchor.pos.x, z: anchor.pos.z - 10 };
        // rings: the course runs from the ring on; a hook: aim from where you are, to work off any drift
        const from = step.hook ? pos : anchor.pos;
        let dirX = nextPos.x - from.x, dirZ = nextPos.z - from.z; const dl = Math.hypot(dirX, dirZ) || 1; dirX /= dl; dirZ /= dl;
        const ax = anchor.pos.x - pos.x, az = anchor.pos.z - pos.z;
        const along = -(ax * dirX + az * dirZ);   // metres past the ring, along the course
        inp.forward = { x: dirX, y: 0, z: dirZ }; inp.move = { x: dirX, z: dirZ };
        if (step.hook) {
          // face where the velocity should go, leaning against any sideways drift
          const sp = Math.hypot(b.vel.x, b.vel.z) || 1, cx = dirX * sp - b.vel.x, cz = dirZ * sp - b.vel.z;
          const fx = dirX + cx / sp * 1.5, fz = dirZ + cz / sp * 1.5, fl = Math.hypot(fx, fz) || 1;
          inp.forward = { x: fx / fl, y: 0, z: fz / fl };
        }
        const slack = Math.hypot(pos.x - anchor.pos.x, pos.y - anchor.pos.y, pos.z - anchor.pos.z) < p.grapple.len - 0.5;
        if (along > (step.release ?? 1) && (b.vel.y > 0 || slack)) {
          if (step.jumpOff ?? (pos.y < anchor.pos.y)) inp.jumpPressed = true;   // still under the ring: jump off for the boost
          else inp.grappleHeld = false;                                          // already level with it: just let go
        }
      } else if (step.grapple && p.anchor === anchor && !p.lunge) { inp.grapplePressed = true; inp.grappleHeld = true; grappling = true; }
      else if (step.hook && !b.onGround && !p.lunge && p.hookCd <= 0 && p.hookAim && hd < (step.hookFrom ?? Infinity) &&
               Math.hypot(p.hookAim.x - goal.x, p.hookAim.y - goal.y, p.hookAim.z - goal.z) < 2) { inp.grapplePressed = true; inp.grappleHeld = true; grappling = true; }
      else if (onEdge) inp.jumpPressed = true;
      // coming in hot (off another swing or the rings): ease off on the ground so the hook catches the beam
      else if (step.hook && b.onGround && Math.hypot(b.vel.x, b.vel.z) > 17 && !grappling) inp.move = { x: 0, z: 0 };
    } else if (step && step.dashAt !== undefined) {
      if (pos.z < step.dashAt) {
        if (b.onGround) inp.jumpPressed = true; else if (b.vel.y < 4) { inp.dashPressed = true; i++; }
      } else if (onEdge) inp.jumpPressed = true;
    } else {
      if (onEdge || (b.onGround && dy > 0.8 && hd < 4)) inp.jumpPressed = true;
    }
    // walked into something low: hop over it
    if (b.onGround && hd > 1.5 && Math.hypot(b.vel.x, b.vel.z) < 1 && t > 0.3 && !inp.strikePressed && t - lastSlamLand > 0.4) inp.jumpPressed = true;
    // falling short with nothing below: spend an Up Stroke
    if (!b.onGround && b.vel.y < -2 && !p.airStrokeUsed && p.ink > 0 && !p.lunge && !p.dash && !p.grapple && !p.slamming &&
        (below === null || below < goalTop - 3) && !(step && (step.slam || step.hook || step.stomp !== undefined))) {
      const land = landing(w.blocks, pos, b.vel);
      if (!land || land.top < goalTop - 3) inp.jumpPressed = true;   // only if this arc won't come down anywhere useful
    }

    // a reflex, like a player's: a shot about to hit you gets deflected (it just shatters unless you face its shooter)
    if (!inp.deflectPressed && p.deflectCd <= 0 && w.projectiles.some(pr => !pr.reflected &&
        Math.hypot(pr.pos.x - pos.x, pr.pos.y - pos.y, pr.pos.z - pos.z) < TUNE.deflectRadius * 0.9 &&
        (pr.vel.x * (pos.x - pr.pos.x) + pr.vel.y * (pos.y - pr.pos.y) + pr.vel.z * (pos.z - pr.pos.z)) > 0)) inp.deflectPressed = true;

    // puzzle hazards. A drummer's ring about to reach you on its floor: hop it.
    if (b.onGround && !inp.jumpPressed) {
      for (const e of w.enemies) {
        if (!e.alive || e.type !== 'drummer' || Math.abs((pos.y - HY) - (e.pos.y - HY)) > HAZARD.drumFeet) continue;
        const d = Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z), soon = HAZARD.drumSpeed * 0.1 + HAZARD.drumBand;
        const rings = [...e.waves.map(q => q.r), -(HAZARD.drumPeriod - e.beat) * HAZARD.drumSpeed];   // and the next beat
        if (rings.some(r0 => d - r0 > -HAZARD.drumBand && d - r0 < soon)) inp.jumpPressed = true;
      }
    }
    // a watcher locking on while you're over solid ground: Slam out of its aim (and don't bounce back up)
    const watchers = w.enemies.filter(e => e.alive && e.type === 'watcher');
    // with hazards about, land a Slam flat (held jump would bounce you back up, into a bolt or onto a ring)
    if (p.slamming && w.enemies.some(e => e.alive && (e.type === 'watcher' || e.type === 'drummer'))) inp.jumpHeld = false;
    if (watchers.length) {
      if (p.slamming) { /* landing flat, above */ }
      else if (!b.onGround && !p.grapple && !p.lunge && !p.dash && below !== null && usesLeft(w, 'slam') > 0 &&
               watchers.some(e => e.charge > HAZARD.watchCharge * (step?.watchSlam ?? 0.88))) { inp.slamPressed = true; inp.jumpPressed = false; }
    }

    const hadRope = !!p.grapple;
    if (debug && p.grapple && Math.round(w.time * 120) % 6 === 0) log.push(`${w.time.toFixed(2)} rope len=${p.grapple.len.toFixed(1)} pos=${pos.x.toFixed(1)},${pos.y.toFixed(1)},${pos.z.toFixed(1)} v=${b.vel.x.toFixed(1)},${b.vel.y.toFixed(1)},${b.vel.z.toFixed(1)} fwd=${inp.forward.x.toFixed(2)},${inp.forward.z.toFixed(2)} mv=${inp.move.x.toFixed(2)},${inp.move.z.toFixed(2)}`);
    const evs = stepWorld(w, inp, h);
    if (debug && hadRope && !p.grapple) log.push(`${w.time.toFixed(2)} ropeLost held=${!!inp.grappleHeld} jump=${inp.jumpPressed} dash=${!!p.dash} lunge=${!!p.lunge} z=${pos.z.toFixed(1)} y=${pos.y.toFixed(1)} vy=${b.vel.y.toFixed(1)} vz=${b.vel.z.toFixed(1)} vx=${b.vel.x.toFixed(1)}`);
    if (evs.some(e => e.type === 'slamLand')) lastSlamLand = t;
    for (const e of evs) if (debug && e.type !== 'land') log.push(`${w.time.toFixed(2)} ${e.type} z=${pos.z.toFixed(1)} y=${pos.y.toFixed(1)} step=${i}`);
    t += h;
    // stuck detection: no progress toward the current goal for 4 s
    if (hd < lastProgress - 0.5) { lastProgress = hd; stuckT = 0; } else stuckT += h;
    if (stuckT > 4) { log.push(`stuck at step ${i} pos ${pos.x.toFixed(1)},${pos.y.toFixed(1)},${pos.z.toFixed(1)}`); break; }
    if (i !== (route.__lastI ?? -1)) { route.__lastI = i; lastProgress = Infinity; stuckT = 0; }
  }
  if (w.state === 'dead') log.push(`died at step ${i} (${route[i] ? JSON.stringify(route[i]) : 'gate'}) pos ${w.player.body.pos.z.toFixed(1)}`);
  return { finished: w.state === 'finished', time: w.time, log, world: w };
}
