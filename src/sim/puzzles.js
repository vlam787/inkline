// Puzzle levels: reach the gate (open from the start) under rules about which moves you may use and how
// often. `rules` maps a move to its uses (0 = not allowed; a move with no rule is unlimited). The level
// pauses on a card that explains it before the clock starts.
import { TUNE } from './config.js';
import { course } from './course.js';
import { medalsFrom, recentre } from './levels.js';

const HY = TUNE.bodyHalf.y;
export const MOVE_NAMES = ['jump', 'dash', 'strike', 'slam', 'grapple', 'deflect'];
export const MOVE_LABEL = { jump: 'Jump', dash: 'Dash', strike: 'Strike', slam: 'Slam', grapple: 'Grapple', deflect: 'Deflect' };

const P = (id, name, startInk, clean, rules, intro, build, practice = false) => {
  const B = build(course(`${id}-`)).done(), tops = B.blocks.map(b => b.max[1]);
  const l = { id, name, startInk, killY: Math.floor(Math.min(...tops)) - 18, spawn: [0, HY, 0], hint: intro, ...B,
    medals: medalsFrom(clean), puzzle: { rules, intro, practice } };
  recentre(l); return l;
};

// the first six are Practice: one idea each. The nine after are the real puzzles: longer, higher, counted tight.
const PRACTICE = [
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
].map(p => (p.puzzle.practice = true, p));

const CHALLENGES = [
  P('pz-ascent', 'Ascent', 0, 7.5, { dash: 0, strike: 3, grapple: 1 },
    'No Dash, and only one hook for two rings: pick the ring that matters. Three strikes carry you up the rising blots; stairs and a ledge do the rest.',
    C => C.pad(14).chain(3, 9, 1.5).turn('left').stairs(14, 3).ledge(3, 12).turn('right').rings(2, 16, 7, 16, 4).gate()),
  P('pz-corkscrew', 'Corkscrew', 2, 10.7, { grapple: 0, dash: 1, strike: 2 },
    'No hook, and one Dash for two gaps that both look like they need it. Climb the corkscrew and keep its speed.',
    C => C.pad(12).spiral(1, { side: 14, rise: 2 }).dashGap(19, 10).turn('left').chain(2, 9, 1.5).dashGap(19, 12).gate()),
  P('pz-hanging-garden', 'Hanging Garden', 0, 8.0, { strike: 0, dash: 0, grapple: 4 },
    'No strikes and no Dash: four hooks, beams and rings, all the way up. Let go at the top of each swing to land high.',
    C => C.pad(14).swing(20, { height: 9, land: 12, rise: 3 }).rings(2, 16, 7, 18).turn('right').ledge(3.5).swing(22, { height: 10, land: 14, rise: 2 }).gate()),
  P('pz-undercroft', 'Undercroft', 2, 11.5, { grapple: 0, slam: 2, dash: 1 },
    'Two scribbled floors, two Slams: smash through, clear the cellar, climb back out. One Dash, for the cracked wall.',
    C => C.pad(12).drop(16, 3).turn('left').crack(16).chain(2, 9, 1).turn('right').drop(14, 2).gate()),
  P('pz-switchback', 'Switchback', 0, 9.5, { grapple: 0, dash: 0, strike: 1 },
    'No hook, no Dash, one strike. Climb, double back, climb again, and save the strike for the last gap.',
    C => C.pad(12).stairs(12, 3).uturn('left', { width: 10, leg: 16 }).stairs(12, 3).uturn('right').blotGap(12, 2).gate()),
  P('pz-shells-on-high', 'Shells on High', 0, 8.3, { dash: 0, grapple: 0, strike: 2 },
    'Shells only break from above, and they sit on the high ground. Two strikes, for the blots between them.',
    C => C.pad(14).ledge(3, 14).carapace(0.6).turn('left').stairs(10, 2).pad(16).carapace(0.5).chain(2, 9, 1.5).pad(14).carapace(0.6).gate()),
  P('pz-glass-house', 'Glass House', 0, 13.0, { dash: 0, grapple: 0, deflect: 3, strike: 2 },
    'Three mirrors, three deflects: let each turret fire, then send the shot back. Waste one and you are stuck.',
    C => C.pad(24).mirror(10, 0, 0).pad(20).mirror(10, 3, 2).pad(20).turn('left').ledge(3, 14).chain(2, 9, 1.5).pad(20).mirror(10, -3, 3).pad(20).gate()),
  P('pz-no-ground', 'No Ground', 0, 10.3, { jump: 0, dash: 0, grapple: 4, strike: 4 },
    'No jumping at all. Four hooks and four strikes: every gap is crossed on a rope or a lunge.',
    C => C.pad(16).rings(3, 16, 7, 16).blotGap(12).turn('left').chain(3, 9, 0, 'blot', 10, 3).turn('right').swing(20).gate()),
  P('pz-last-proof', 'Last Proof', 0, 9.7, { strike: 2, grapple: 3, dash: 0, slam: 1 },
    'Everything counted: two strikes, three hooks, one Slam for the Shield, and no Dash.',
    C => C.pad(14).chain(2, 9, 1.5).turn('right').swing(20, { rise: 2 }).dashGap(19).ledge(3).turn('left').rings(2, 16, 7, 14, 3).shield(12).gate()),
];

export const PUZZLES = [...PRACTICE, ...CHALLENGES];
