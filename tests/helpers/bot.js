// A scripted player that drives the real sim through a level along a waypoint route.
import { TUNE } from '../../src/sim/config.js';
import { createWorld, stepWorld } from '../../src/sim/world.js';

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

/**
 * route: array of steps
 *  { kill: i }            strike enemy i (by index)
 *  { slamKill: i }        slam onto enemy i
 *  { to: [x,y,z] }        walk/jump to a point
 *  { slam: [x,z] }        go above x,z and slam (breaks scribble floors)
 *  { grapple: 'id' }      grapple the anchor with this id
 *  { dashAt: z }          dash when passing z (for long gaps)
 * Returns { finished, time, log, world }.
 */
export function runRoute(level, route, { maxTime = 120, debug = false, storage } = {}) {
  const w = createWorld(level, storage);
  const log = [];
  let i = 0, t = 0, grappling = false, stuckT = 0, lastProgress = Infinity;
  while (t < maxTime && w.state !== 'finished' && w.state !== 'dead') {
    const p = w.player, b = p.body, pos = b.pos, step = route[i];
    const gate = w.level.gate;
    let goal, wantEnemy = null, anchor = null;
    if (!step) goal = { x: (gate.min[0] + gate.max[0]) / 2, y: gate.min[1] + HY, z: (gate.min[2] + gate.max[2]) / 2 };
    else if (step.kill !== undefined || step.slamKill !== undefined || step.killAbove !== undefined) { wantEnemy = w.enemies[step.kill ?? step.slamKill ?? step.killAbove]; goal = wantEnemy.pos; }
    else if (step.to) goal = { x: step.to[0], y: step.to[1], z: step.to[2] };
    else if (step.slam) goal = { x: step.slam[0], y: pos.y, z: step.slam[1] };
    else if (step.grapple) { anchor = w.anchors.find(a => a.id === step.grapple); goal = anchor.pos; }
    else if (step.dashAt !== undefined) goal = { x: 0, y: pos.y, z: step.dashAt - 10 };
    const dx = goal.x - pos.x, dy = goal.y - pos.y, dz = goal.z - pos.z;
    const hd = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy, dz);
    const fwd = d3 > 1e-6 ? { x: dx / d3, y: dy / d3, z: dz / d3 } : { x: 0, y: 0, z: -1 };
    const inp = { move: hd > 0.3 ? { x: dx / hd, z: dz / hd } : { x: 0, z: 0 }, jumpPressed: false, jumpHeld: true,
      strikePressed: false, dashPressed: false, slamPressed: false, grapplePressed: false, forward: fwd };
    const ahead = inp.move;
    const groundAhead = support(w.blocks, pos.x + ahead.x * 1.2, pos.z + ahead.z * 1.2, pos.y - HY);
    const onEdge = b.onGround && (groundAhead === null || groundAhead < pos.y - HY - 0.5);
    const below = support(w.blocks, pos.x, pos.z, pos.y - HY);
    const goalTop = goal.y - HY;

    if (wantEnemy) {
      if (!wantEnemy.alive) { i++; continue; }
      if (step.slamKill !== undefined) {
        if (hd < 1.0 && !b.onGround && !p.slamming) inp.slamPressed = true;
        else if (b.onGround && hd < 3) inp.jumpPressed = true;
        else if (onEdge) inp.jumpPressed = true;
      } else if (step.killAbove !== undefined) {
        if (!b.onGround && pos.y - wantEnemy.pos.y >= 1.2 && p.target === wantEnemy && !p.lunge) inp.strikePressed = true;
        else if (b.onGround && hd < 4.5) inp.jumpPressed = true;
        else if (onEdge) inp.jumpPressed = true;
      } else if (p.target === wantEnemy && !p.lunge) inp.strikePressed = true;
      else if (onEdge || (b.onGround && dy > 1.6 && hd < 6)) inp.jumpPressed = true;
    } else if (step && step.to) {
      if (hd < 1.2 && Math.abs(dy) < 1.5) { i++; continue; }
      if (onEdge || (b.onGround && dy > 0.8 && hd < 4)) inp.jumpPressed = true;
      // a ledge taller than a jump: Up Stroke near the apex
      else if (!b.onGround && dy > 1.6 && b.vel.y < 1.5 && !p.airStrokeUsed && p.ink > 0) inp.jumpPressed = true;
      const slow = Math.min(1, hd / 3); inp.move = { x: inp.move.x * slow, z: inp.move.z * slow };
    } else if (step && step.slam) {
      if (p.slamming) { /* wait */ }
      else if (b.onGround && hd < 1.0 && step.started) { i++; continue; }
      else if (hd < 1.0 && !b.onGround && !step.started) { inp.slamPressed = true; step.started = true; }
      else if (b.onGround && hd < 2.5) inp.jumpPressed = true;
    } else if (step && step.grapple) {
      if (grappling && !p.grapple) { grappling = false; i++; continue; }
      if (!grappling && p.anchor === anchor && !p.lunge) { inp.grapplePressed = true; grappling = true; }
      else if (!grappling && onEdge) inp.jumpPressed = true;
    } else if (step && step.dashAt !== undefined) {
      if (pos.z < step.dashAt) {
        if (b.onGround) inp.jumpPressed = true; else if (b.vel.y < 4) { inp.dashPressed = true; i++; }
      } else if (onEdge) inp.jumpPressed = true;
    } else {
      if (onEdge || (b.onGround && dy > 0.8 && hd < 4)) inp.jumpPressed = true;
    }
    // walked into something low: hop over it
    if (b.onGround && hd > 1.5 && Math.hypot(b.vel.x, b.vel.z) < 1 && t > 0.3 && !inp.strikePressed) inp.jumpPressed = true;
    // falling short with nothing below: spend an Up Stroke
    if (!b.onGround && b.vel.y < -2 && !p.airStrokeUsed && p.ink > 0 && !p.lunge && !p.dash && !p.grapple && !p.slamming &&
        (below === null || below < goalTop - 3) && !(step && step.slam)) inp.jumpPressed = true;

    const evs = stepWorld(w, inp, h);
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
