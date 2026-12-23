// What a puzzle shows on its resource panel (centre left): each limited move, then Ink, which dash, slam and the
// air jump spend (kills give it back). With Ink there, the crosshair's ink ring is left off in puzzles.
import { MOVE_NAMES, MOVE_LABEL } from './sim/puzzles.js';
import { usesLeft } from './sim/world.js';
import { TUNE } from './sim/config.js';

/** rows: [{ id, label, segs, left, text, off }]; null when the level has no puzzle rules */
export function puzzleBars(world) {
  const rules = world?.level.puzzle?.rules;
  if (!rules) return null;
  const rows = MOVE_NAMES.filter(m => rules[m] !== undefined).map(m => {
    const n = usesLeft(world, m);
    return { id: m, label: MOVE_LABEL[m], segs: rules[m], left: n, text: rules[m] === 0 ? 'none' : `${n}/${rules[m]}`, off: n === 0 };
  });
  const ink = Math.max(0, Math.floor(world.player.ink));
  rows.push({ id: 'ink', label: 'Ink', segs: TUNE.maxInk, left: ink, text: `${ink}/${TUNE.maxInk}`, off: ink === 0 });
  return rows;
}

/** the ink ring around the crosshair is left off where the panel shows Ink */
export const hidesInkRing = level => !!level?.puzzle?.rules;
