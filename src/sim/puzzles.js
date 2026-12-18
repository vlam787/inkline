// Puzzle levels: reach the gate (open from the start) under rules about which moves you may use and how
// often. `rules` maps a move to its uses (0 = not allowed; a move with no rule is unlimited). The level
// pauses on a card that explains it before the clock starts.
import { TUNE } from './config.js';
import { course } from './course.js';
import { medalsFrom, recentre } from './levels.js';

const HY = TUNE.bodyHalf.y;
export const MOVE_NAMES = ['jump', 'dash', 'strike', 'slam', 'grapple', 'deflect'];
export const MOVE_LABEL = { jump: 'Jump', dash: 'Dash', strike: 'Strike', slam: 'Slam', grapple: 'Grapple', deflect: 'Deflect' };

const P = (id, name, startInk, clean, rules, intro, build) => {
  const B = build(course(`${id}-`)).done(), tops = B.blocks.map(b => b.max[1]);
  const l = { id, name, startInk, killY: Math.floor(Math.min(...tops)) - 18, spawn: [0, HY, 0], hint: intro, ...B,
    medals: medalsFrom(clean), puzzle: { rules, intro } };
  recentre(l); return l;
};

export const PUZZLES = [
  P('pz-grounded', 'Grounded', 0, 4.9, { jump: 0 },
    'No jumping here. Every gap has something hanging over it: strike it and the lunge carries you across.',
    C => C.pad(14)
      .blotGap(12, 0, 'blot', 10)
      .chain(3, 9, 0, 'blot', 10)
      .blotGap(14, 0, 'blot', 12)
      .gate()),
  P('pz-two-strokes', 'Two Strokes', 2, 4.1, { jump: 2, dash: 2, strike: 0 },
    'Two jumps, two Dashes, no strikes. Each gap is far too wide to jump: jump right at the edge, then Dash.',
    C => C.pad(16)
      .dashGap(19, 10)
      .turn('left').pad(10)
      .dashGap(19, 14)
      .gate()),
  P('pz-hands-off', 'Hands Off', 0, 5.9, { strike: 0, dash: 0 },
    'No strikes, no Dash. Only the hook gets you over: hold E on a ring, let go as you pass it.',
    C => C.pad(16)
      .rings(1, 16, 7, 16)
      .rings(2, 16, 7, 16)
      .swing(20, { height: 9, land: 14, hookFrom: 13 })
      .gate()),
  P('pz-three-cuts', 'Three Cuts', 0, 3.3, { strike: 3, dash: 0 },
    'Three strikes, three blots over the drop. The one off to the side is bait: strike it and you will run out.',
    C => C.pad(16).bonus(14, 7, 1.5)
      .chain(3, 9, 0, 'blot', 10)
      .gate()),
  P('pz-shell-game', 'Shell Game', 0, 7.7, { strike: 0, dash: 0 },
    'No strikes and no Dash. Shells only break from above: jump and land on the crown.',
    C => C.pad(14)
      .pad(18).carapace(0.6)
      .pad(18, {}).carapace(0.5)
      .ledge(3.5, 14).carapace(0.7)
      .gate()),
  P('pz-one-line', 'One Line', 0, 4.3, { jump: 1, dash: 1 },
    'One jump and one Dash, for the one gap nothing hangs over. Strike across the rest.',
    C => C.pad(14)
      .chain(2, 9, 0, 'blot', 10)
      .dashGap(19, 12)
      .blotGap(12, 0, 'blot', 12)
      .gate()),
];
