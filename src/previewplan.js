// What the item hover card shows (view/itempreview.js draws it): which kind of little scene each item gets, and
// the made-up runs its runner follows, recorded as real ghosts so the game's own ghost runner can play them.
// No three.js here, so it can be tested on its own.
import { GF, GHOST_HZ, createRecorder, recordGhost, finishGhost } from './sim/ghost.js';
import { TUNE } from './sim/config.js';

const KIND = { finish: 'finish', mastery: 'mastery', mythic: 'mythic', burst: 'burst', trail: 'trail', ghost: 'ghost', gate: 'gate', title: 'title', theme: 'theme' };
/** the scene an item's card shows: a weapon close-up (finish), the world (burst, trail, ghost, gate), both
 *  in turn (mastery, mythic), or no 3D at all (title, theme); null for anything without a card */
export const previewKind = it => (it && KIND[it.slot]) || null;

/** the looping run: round a circle of radius r at speed (m/s), with one jump and one dash stretch every lap */
export const LOOP = { r: 5, speed: 22, laps: 2, get lap() { return (2 * Math.PI * this.r) / this.speed; } };
const H = TUNE.bodyHalf.y;   // a ghost's height is its middle, half a body above the floor

function record(dur, at) {
  const rec = createRecorder();
  for (let i = 0; i * (1 / GHOST_HZ) <= dur + 1e-9; i++) {
    const t = Math.min(dur, i / GHOST_HZ), s = at(t);
    recordGhost(rec, t, t, { x: s.x, y: s.y, z: s.z }, s.yaw, s.flags);
  }
  return finishGhost(rec, dur);
}
/** facing the way it moves (yaw 0 looks down -z) */
const yawOf = (vx, vz) => Math.atan2(-vx, -vz);

export function loopRun() {
  const { r, speed, laps } = LOOP, lap = LOOP.lap, w = speed / r;
  let jumped = -1;
  return record(lap * laps, t => {
    const a = w * t, k = (t % lap) / lap, n = Math.floor(t / lap);
    const x = Math.sin(a) * r, z = Math.cos(a) * r, vx = Math.cos(a) * speed, vz = -Math.sin(a) * speed;
    let y = H, flags = GF.ground;
    if (k >= 0.25 && k < 0.6) {   // a jump: up and over in a smooth arc
      const s = (k - 0.25) / 0.35; y = H + 4 * 1.9 * s * (1 - s); flags = 0;
      if (jumped !== n) { jumped = n; flags |= GF.airJump; }
    }
    if (k >= 0.7 && k < 0.88) flags |= GF.dash;
    return { x, y, z, yaw: yawOf(vx, vz), flags };
  });
}

/** a straight run along x = 0 through a gate standing at z = 0, then a moment standing still past it */
export function gateRun(from = -16, to = 20, speed = 22, rest = 0.7) {
  const run = (to - from) / speed, crossAt = -from / speed;
  const ghost = record(run + rest, t => ({ x: 0, y: H, z: from + Math.min(t, run) * speed, yaw: yawOf(0, 1), flags: GF.ground }));
  return { ghost, crossAt };
}
