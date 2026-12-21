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

/** a puzzle whose gate stays shut until every enemy is down */
const clearAll = l => (l.puzzle.clear = true, l);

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
    'No Dash, and only one hook for two rings: pick the ring that matters. Three strikes carry you up the rising blots; a ramp and a ledge do the rest.',
    C => C.pad(14).chain(3, 9, 1.5).turn('left').ramp(14, 3).ledge(3, 12).turn('right').rings(2, 16, 7, 16, 4).gate()),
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
    C => C.pad(12).ramp(12, 3).uturn('left', { width: 10, leg: 16 }).ramp(12, 3).uturn('right').blotGap(12, 2).gate()),
  P('pz-shells-on-high', 'Shells on High', 0, 8.3, { dash: 0, grapple: 0, strike: 2 },
    'Shells only break from above, and they sit on the high ground. Two strikes, for the blots between them.',
    C => C.pad(14).ledge(3, 14).carapace(0.6).turn('left').ramp(10, 2).pad(16).carapace(0.5).chain(2, 9, 1.5).pad(14).carapace(0.6).gate()),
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

// the slam set: watchers that shoot anything in the air, drummers whose rings sweep their floor,
// trapdoors, shells over the void. Longer, and every count tight.
const DEEP = [
  P('pz-downpour', 'Downpour', 3, 9.5, { slam: 5, strike: 0, dash: 0, grapple: 0, deflect: 0 },
    'Watchers guard the stairs. They ignore you on the ground, but leave the ground in their sight and they fire a bolt you can\u2019t outrun or deflect. They can\u2019t follow a Slam, so Slam every drop. Five drops and three Ink: a Slam that lands on a blot gives its Ink back, so aim them.',
    C => C.pad(14).stepDown(8, 12).stepDown(8, 14, { onto: 2.5 }).stepDown(8, 16).watcher(-3, 0, 5)
      .turn('left').stepDown(8, 14, { onto: 2.5 }).stepDown(8, 16).watcher(-3, 0, 5).gate()),
  P('pz-drumline', 'Drumline', 0, 11, { strike: 0, dash: 0, grapple: 0, slam: 0 },
    'Drummers beat the floor, and every beat sends a ring of ink racing out along it. No strikes, no Dash, no Slam: be in the air when a ring reaches you. A ring only runs on its drummer\u2019s own floor, so a ledge is safe ground.',
    C => C.pad(12).stepDown(1.5, 34, { w: 5 }).drummer(-26, 3).drummer(-8, -3, { beat: 0.8 })
      .turn('right', { size: 10 }).drummer(-5, 0, { beat: 0.4 }).pad(30, { w: 5 }).drummer(-14, -3, { beat: 1.2 })
      .ledge(1.5, 10).stepDown(1.5, 28, { w: 5 }).drummer(-20, 3, { beat: 0.3 }).drummer(-6, -3, { beat: 1.0 }).gate()),
  P('pz-crossfire', 'Crossfire', 3, 7, { strike: 0, dash: 0, grapple: 0, deflect: 0 },
    'Drummers below, a watcher above. Hop a ring and the watcher locks on, so Slam straight back down. Every Slam costs Ink: Slam onto a drummer to silence it and get the Ink back.',
    C => C.pad(12).stepDown(1.5, 30, { w: 5 }).drummer(-18, 0, { kill: 'slam', beat: 0.5 }).drummer(-6, 3, { kill: 'slam', beat: 1.1 })
      .turn('left', { size: 10 }).pad(26, { w: 5 }).drummer(-20, -2, { kill: 'slam', beat: 0.2 }).drummer(-8, 2, { kill: 'slam', beat: 1.0 })
      .watcher(-2, 0, 7).gate()),
  P('pz-deep-well', 'Deep Well', 3, 11.5, { slam: 3, strike: 0, dash: 0, grapple: 0 },
    'Three scribbled trapdoors, walled in: the only way on is down. Slam through each, and hop the drummers\u2019 rings in the corridors underneath.',
    C => C.pad(14).trapdoor(8, { run: 22 }).drummer(-8, 2, { beat: 0.4 })
      .turn('right').pad(6).trapdoor(8, { run: 24 }).drummer(-14, -2, { beat: 0.9 }).drummer(-4, 2, { beat: 0.1 })
      .turn('left').pad(6).trapdoor(8, { run: 18 }).drummer(-6, 0, { beat: 1.2 }).pad(4).gate()),
  clearAll(P('pz-phalanx', 'Phalanx', 3, 12, { slam: 4, strike: 0, dash: 0, grapple: 0 },
    'The gate stays shut until every Shield is down. No strikes and no Dash, and they turn to face you anyway. Four Slams for four tight groups: land in the middle of each, or one gets away.',
    C => C.pad(14).pad(18, { w: 5 }).phalanx(10)
      .stepDown(4, 16, { w: 5 }).phalanx(5)
      .gap(6).pad(14, { w: 5 }).phalanx(8)
      .turn('left').ledge(2.5, 14).phalanx(9).pad(4).gate())),
  P('pz-shell-shock', 'Shell Shock', 0, 13.5, { jump: 2, dash: 0, strike: 0, grapple: 0, slam: 0 },
    'Two jumps, and nothing to stand on: Shells on thin posts over the drop. Land on a crown and it throws you up again, so ride them across, one to the next. Spend a jump only to get on.',
    C => C.pad(16).shells(5, 9.5).turn('right').pad(12).shells(5, 9.5).gate()),
  clearAll(P('pz-hook-line-slam', 'Hook, Line and Slam', 3, 11, { strike: 0, dash: 0, grapple: 3, slam: 3 },
    'The gate waits for every Shield, and there\u2019s no ground to run in on. Swing in on the hook, let go above each group, and Slam into the middle of it.',
    C => C.pad(16).rings(2, 16, 7, 16).phalanx(7)
      .turn('right').swing(20, { height: 9, land: 14 }).phalanx(8)
      .pad(10).phalanx(6).pad(4).gate())),
  P('pz-watchtower', 'Watchtower', 3, 8.5, { slam: 3, strike: 0, dash: 0, grapple: 0, deflect: 0 },
    'Three watchers on the plaza cover the long jumps beyond it, and those jumps are far too long to make under their eye. No strikes: walk right up to each one, hop, and Slam down on it. Then jump.',
    C => C.pad(14).pad(30, { w: 9 }).watcher(-24, -5, 0, { kill: true }).watcher(-15, 5, 0, { kill: true }).watcher(-6, -5, 0, { kill: true })
      .gap(9).pad(10).gap(9).pad(10).gap(9).pad(4).gate()),
  P('pz-dry-pen', 'Dry Pen', 0, 9, { strike: 4, dash: 2, slam: 1, grapple: 0, deflect: 0 },
    'You start with no Ink. Every Dash and Slam costs one, and only a kill gives one back: four strikes, two Dashes, one Slam, and the Ink has to be there before you need it.',
    C => C.pad(14).chain(2, 9, 0).crack(16).trapdoor(8, { run: 16 }).turn('left')
      .blotGap(12).dashGap(19, 12).blotGap(12, 1.5).pad(4).gate()),
  clearAll(P('pz-full-score', 'Full Score', 3, 16, { slam: 6, strike: 0, dash: 0, grapple: 0, deflect: 0 },
    'Everything at once. Slam the watched stairs, hop the drummer\u2019s rings, ride the Shells over the drop, Slam through the trapdoor, then Slam the Shields at the end. The gate waits for everything here to be down. No strikes, no Dash, no hook: six Slams, and land them where the Ink comes back.',
    C => C.pad(14).stepDown(8, 12).stepDown(8, 16, { onto: 2.5 }).watcher(-3, 2, 0, { kill: true })
      .turn('right', { size: 10 }).pad(26, { w: 5 }).drummer(-14, 0, { kill: 'slam', beat: 0.6 })
      .pad(6).shells(3, 9.5).trapdoor(8, { run: 18 }).phalanx(13).pad(4).gate())),
];

export const PUZZLES = [...PRACTICE, ...CHALLENGES, ...DEEP];
