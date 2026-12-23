import { TUNE } from './config.js';
import { fixedSteps, resetAccumulator } from './physics.js';
import { createPlayer, updatePlayer } from './player.js';
import { createEnemy, canStrike, updateEnemies, updateHazards, updateProjectiles } from './enemies.js';
import { medalFor, loadBest, saveBest } from './run.js';
import { SURV, initSurvival, survivalBefore, survivalAfter } from './survival.js';
import { STORM, initStorm, stormBefore, stormAfter } from './inkstorm.js';
import { initCadence, cadenceBefore, cadenceAfter } from './cadence.js';
import { GF, createRecorder, recordGhost, finishGhost, loadGhost, saveGhost } from './ghost.js';
import { createStyle, updateStyle } from './style.js';

const PRESS = ['jumpPressed', 'strikePressed', 'dashPressed', 'slamPressed', 'grapplePressed', 'deflectPressed'];
const H = TUNE.bodyHalf;
const EDGE_MIN_H = 2.5, EDGE_MAX_T = 0.9;   // what counts as an edge wall
// its barrier reaches past the highest your feet get from the floor (jump + Up Stroke: about 4.6 m, plus the 0.35 m step-up),
// and at least a little above the wall; routes that pass high over a wall (off towers and ramps) still clear it
const BARRIER_REACH = 5.6, BARRIER_OVER = 1.6;

function build(world) {
  const l = world.level;
  // keep the same block objects across restarts so anything bound to them (the view) stays valid
  if (world.blocks && world.blocksOf === l) for (const b of world.blocks) { delete b.broken; b.crack = 0; }
  else world.blocks = l.blocks.map(b => ({ id: b.id, kind: b.kind, min: [...b.min], max: [...b.max], ...(b.ramp ? { ramp: b.ramp, rampDir: b.rampDir } : {}) }));   // movers get placed by initSurvival
  // a thin, tall wall is a course edge: an invisible barrier above it stops every way over (jump, Up Stroke, step-up, Dash).
  // It blocks the body only: aim, hooks, shots and the drawing all ignore it, and the level data is never changed.
  world.blocks = world.blocks.filter(b => b.kind !== 'barrier');
  for (const b of l.blocks) {
    if (b.kind !== 'solid' || b.max[1] - b.min[1] < EDGE_MIN_H || Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) >= EDGE_MAX_T) continue;
    world.blocks.push({ id: `${b.id}^`, kind: 'barrier', min: [b.min[0], b.max[1], b.min[2]], max: [b.max[0], Math.max(b.max[1] + BARRIER_OVER, b.min[1] + BARRIER_REACH), b.max[2]] });
  }
  world.blocksOf = l; world.seenBlocks = null;   // the view's list of drawn blocks is rebuilt for the new layout
  world.enemies = l.enemies.map((d, i) => createEnemy(d, `e${i}`));
  world.anchors = (l.anchors || []).map(a => ({ id: a.id, pos: { x: a.pos[0], y: a.pos[1], z: a.pos[2] } }));
  world.player = createPlayer(l.spawn, l.startInk);
  world.projectiles = [];
  world.time = 0;
  world.elapsed = 0;   // real run time (the clock loses time on bonus kills; this does not)
  world.rec = createRecorder();
  world.style = createStyle();
  world.ghostIdx = 0;
  world.gateOpen = (!!world.level.puzzle && !world.level.puzzle.clear) || !!world.level.race;   // clear: a puzzle whose gate waits for every enemy   // a puzzle's or race's gate is open from the start: reaching it is the goal
  world.uses = {};
  world.surv = null; world.storm = null; world.cad = null;
  if (world.level.survival) initSurvival(world);
  if (world.level.inkstorm) initStorm(world);
  if (world.level.cadence) initCadence(world);
  world.state = 'ready';
  world.hitStop = 0;
  world.result = null;
  world.pending = {};
  world.prevPos = { ...world.player.body.pos };
  world.alpha = 0;
  resetAccumulator();
}

export function createWorld(level, storage) {
  const w = { level, storage, paused: false, best: loadBest(level.id, storage), ghost: loadGhost(level.id, storage) };
  build(w);
  return w;
}

export const restart = world => build(world);

/** Player position for drawing: between the last two sim steps, so motion is smooth at any refresh rate. */
export function renderPos(world) {
  const a = world.state === 'running' ? world.alpha : 1, p = world.prevPos, c = world.player.body.pos;
  return { x: p.x + (c.x - p.x) * a, y: p.y + (c.y - p.y) * a, z: p.z + (c.z - p.z) * a };
}
export const setPaused = (world, p) => { world.paused = p; };

// ---- puzzle rules: how many times each move may be used (no rule: unlimited; 0: not allowed) ----
const PRESS_OF = { jump: 'jumpPressed', dash: 'dashPressed', strike: 'strikePressed', slam: 'slamPressed', grapple: 'grapplePressed', deflect: 'deflectPressed' };
const USE_OF_EVENT = { jump: 'jump', airJump: 'jump', grappleJump: 'jump', dash: 'dash', strike: 'strike', slam: 'slam', grapple: 'grapple', deflectSwing: 'deflect' };
const rulesOf = world => world.level.puzzle?.rules || world.level.survival?.rules || null;
/** uses left of a move in this level: Infinity when it has no limit */
export function usesLeft(world, move) {
  const r = rulesOf(world);
  if (!r || r[move] === undefined) return Infinity;
  return Math.max(0, r[move] - (world.uses[move] || 0));
}
const hasAction = i => PRESS.some(k => i[k]) || Math.hypot(i.move.x, i.move.z) > 0.01;

function inGate(pos, g) {
  return pos.x + H.x > g.min[0] && pos.x - H.x < g.max[0] && pos.y + H.y > g.min[1] &&
         pos.y - H.y < g.max[1] && pos.z + H.z > g.min[2] && pos.z - H.z < g.max[2];
}

function die(world, cause, evs) {
  world.state = 'dead';
  world.player.dead = true;
  if (!evs.some(e => e.type === 'death')) evs.push({ type: 'death', cause });
}

export function stepWorld(world, input, frameDt) {
  const out = [];
  if (world.paused || world.state === 'dead' || world.state === 'finished') return out;
  if (world.storm?.picking) return out;   // choosing an upgrade: the run waits
  // remember edge-triggered presses until a sim step consumes them
  for (const k of PRESS) if (input[k]) world.pending[k] = true;
  if (world.state === 'ready') {
    if (!hasAction(input) && !world.cad?.assist) { world.pending = {}; return out; }   // with Cadence's assist the song starts on its own
    world.state = 'running';
  }
  const { n, h, alpha } = fixedSteps(frameDt);
  world.alpha = alpha;
  for (let s = 0; s < n && world.state === 'running'; s++) {
    world.time += h;
    world.elapsed += h;
    if (world.hitStop > 0) { world.hitStop = Math.max(0, world.hitStop - h); continue; }
    world.prevPos = { ...world.player.body.pos };
    const stepIn = { ...input, ...Object.fromEntries(PRESS.map(k => [k, !!world.pending[k]])) };
    world.pending = {};
    const forbidden = [];
    if (rulesOf(world)) for (const [move, key] of Object.entries(PRESS_OF)) if (stepIn[key] && usesLeft(world, move) <= 0) { stepIn[key] = false; forbidden.push({ type: 'forbidden', move }); }
    const pre = world.surv ? survivalBefore(world, stepIn, h) : world.storm ? stormBefore(world, stepIn, h) : world.cad ? cadenceBefore(world, stepIn, h) : [];
    const ctx = { blocks: world.blocks, enemies: world.cad ? [] : world.enemies, anchors: world.anchors,   /* Cadence slashes its notes by its own rules: nothing to lock onto */ canStrike, aim: world.aim,
      dashScale: world.surv ? SURV.dashScale : world.storm ? STORM.dashScale : 1, runScale: world.surv ? SURV.runScale : 1 };
    const evs = updatePlayer(world.player, stepIn, ctx, h);
    // deflect: a short window to catch shots, then a cooldown
    const P0 = world.player;
    P0.deflectT = Math.max(0, P0.deflectT - h); P0.deflectCd = Math.max(0, P0.deflectCd - h);
    if (stepIn.deflectPressed && P0.deflectCd <= 0 && !P0.dead) { P0.deflectT = TUNE.deflectWindow; P0.deflectCd = TUNE.deflectMissCooldown; evs.push({ type: 'deflectSwing' }); }
    if (rulesOf(world)) { for (const e of evs) { const m = USE_OF_EVENT[e.type]; if (m) world.uses[m] = (world.uses[m] || 0) + 1; } evs.push(...forbidden); }
    if (world.surv) evs.push(...pre, ...survivalAfter(world, evs, h));
    const stormEvs = world.storm ? [...pre, ...stormAfter(world, [...evs, ...pre], h)] : null;
    if (evs.some(e => e.type === 'kill' || (e.type === 'slamLand' && e.kills.length))) world.hitStop = TUNE.hitStop;
    if (stormEvs) evs.push(...stormEvs);   // after the hit stop check: a horde mode can't freeze on every kill
    if (world.cad) { evs.push(...pre, ...cadenceAfter(world, h)); if (world.cad.done) { world.state = 'finished'; world.result = { cadence: true }; } }   // nor can a rhythm run
    // bonus kills: optional risky targets that take time off the clock
    const bonusKills = evs.filter(e => e.type === 'kill' && e.enemy.bonus).length + evs.filter(e => e.type === 'slamLand').reduce((n, e) => n + e.kills.filter(k => k.bonus).length, 0);
    if (bonusKills) { world.time = Math.max(0, world.time - TUNE.bonusTime * bonusKills); evs.push({ type: 'bonus', count: bonusKills }); }
    const pos = world.player.body.pos;
    const P = world.player, fw = stepIn.forward;
    let gf = (P.body.onGround ? GF.ground : 0) | (P.dash ? GF.dash : 0) | (P.lunge ? GF.lunge : 0) | (P.slamming ? GF.slam : 0) | (P.grapple ? GF.grapple : 0);
    for (const e of evs) {
      if (e.type === 'kill') gf |= GF.kill | (e.enemy.bonus ? GF.bonus : 0);
      if (e.type === 'slamLand' && e.kills.length) gf |= GF.kill | (e.kills.some(k => k.bonus) ? GF.bonus : 0);
      if (e.type === 'airJump') gf |= GF.airJump;
      if (e.type === 'grapple' && e.point) { gf |= GF.hook | GF.grapple; world.rec.hooks.push(world.elapsed, e.point.x, e.point.y, e.point.z); }
    }
    recordGhost(world.rec, world.elapsed, world.time, pos, Math.atan2(fw.x, fw.z), gf, Math.asin(Math.max(-1, Math.min(1, fw.y || 0))));
    const bv = world.player.body.vel;
    evs.push(...updateStyle(world.style, evs, Math.hypot(bv.x, bv.z), h));
    world.projectiles.push(...updateEnemies(world.enemies, pos, world.blocks, h));
    const hz = updateHazards(world.enemies, world.player, world.blocks, h);   // watchers and drummers
    world.projectiles.push(...hz.shots);
    for (const e of hz.beats) evs.push({ type: 'drum', pos: { ...e.pos } });
    for (const e of hz.locks) evs.push({ type: 'lockOn', pos: { ...e.pos } });
    for (const q of hz.shots) evs.push({ type: 'bolt', pos: { ...q.pos } });
    const { hitPlayer, kills: returned, parried, caught } = updateProjectiles(world.projectiles, pos, world.blocks, h,
      { active: world.player.deflectT > 0, forward: stepIn.forward, enemies: world.enemies });
    for (const q of parried) evs.push({ type: 'parry', pos: q });
    // a deflect that caught something is ready again almost at once; only a miss leaves the long lockout
    if (caught) world.player.deflectCd = Math.min(world.player.deflectCd, world.player.deflectT + TUNE.deflectHitCooldown);
    for (const e of returned) {
      // a returned shot is a kill like any other: Ink back, Up Stroke back, style, hit stop
      world.player.ink = Math.min(TUNE.maxInk, world.player.ink + 1); world.player.airStrokeUsed = false;
      evs.push({ type: 'kill', enemy: e, via: 'deflect' });
      world.hitStop = TUNE.hitStop;
      if (e.bonus) { world.time = Math.max(0, world.time - TUNE.bonusTime); evs.push({ type: 'bonus', count: 1 }); }
    }
    if (returned.length) evs.push(...updateStyle(world.style, evs.filter(e => e.type === 'kill' && e.via === 'deflect'), Math.hypot(bv.x, bv.z), 0));
    if (world.player.dead) die(world, world.surv ? 'caught' : world.storm ? 'overrun' : 'hazard', evs);
    else if (hitPlayer) die(world, 'shot', evs);
    else if (hz.hit) die(world, hz.hit, evs);
    else if (pos.y < world.level.killY) die(world, 'fall', evs);
    if (world.state === 'running' && !world.surv && !world.storm && !world.cad) {
      if (!world.gateOpen && world.enemies.every(e => !e.alive || e.bonus)) { world.gateOpen = true; world.rec.pend |= GF.gate; evs.push({ type: 'gateOpen' }); }   // pend: written with the next sample, so a replay opens it then
      if (world.gateOpen && inGate(pos, world.level.gate)) {
        const medal = medalFor(world.time, world.level.medals), prev = world.best ? world.best.time : null;   // prev: the best before this run (coins for a new best)
        const improved = saveBest(world.level.id, world.time, medal, world.storage);
        if (improved || !world.best || world.time < world.best.time) world.best = { time: world.time, medal };
        world.rec.next = 0; recordGhost(world.rec, world.elapsed, world.time, pos, Math.atan2(stepIn.forward.x, stepIn.forward.z), GF.ground, Math.asin(Math.max(-1, Math.min(1, stepIn.forward.y || 0))));   // always end the ghost at the gate
        const ghost = finishGhost(world.rec, world.time, world.lookOf?.());   // lookOf: what you wear (given by the game)
        if (saveGhost(world.level.id, ghost, world.storage)) world.ghost = loadGhost(world.level.id, world.storage);
        else if (!world.storage && (!world.ghost || ghost.time < world.ghost.time)) world.ghost = ghost;   // no storage: keep it for this session
        world.result = { time: world.time, medal, improved, prev, bestCombo: world.style.bestCombo, topRank: world.style.topRank, ghost };
        world.state = 'finished';
        evs.push({ type: 'finish', ...world.result });
      }
    }
    out.push(...evs);
  }
  return out;
}
