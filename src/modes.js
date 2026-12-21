// The game modes, one tab each along the top of the main menu. A mode that isn't playable yet shows a card
// saying what is coming; `dev` marks one that is playable but still being built.

export const MODES = [
  { id: 'stages', name: 'Stages', blurb: 'Kill everything, reach the gate, beat the clock.' },
  { id: 'puzzle', name: 'Puzzle', blurb: 'Set rules, set resources: no Dash here, no jumping there. Reach the gate.' },
  // hidden for now: the game focuses on speedruns and challenges. The modes still work; drop `hidden` to bring one back
  { id: 'survival', name: 'Survival', blurb: 'One big arena and waves that never stop. Cut them down, dodge, and last.', hidden: true },
  { id: 'swarm', name: 'Inkstorm', blurb: 'Cut through the horde, level up, find chests, face the bosses.', dev: true, hidden: true },
  { id: 'cadence', name: 'Cadence', blurb: 'A rhythm run down a winding road: slash or deflect each note as its ring closes.', dev: true, hidden: true },
];
/** the tabs the menu shows */
export const SHOWN_MODES = MODES.filter(m => !m.hidden);
/** leaderboard groups ({ mode, group, boards }) whose mode is shown: a hidden mode's boards stay off the Leaderboards screen */
export const shownBoards = groups => groups.filter(g => SHOWN_MODES.some(m => m.id === g.mode));
export const MODE_DEFAULT = MODES[0].id;
export const modeById = id => MODES.find(m => m.id === id) || null;

const KEY = 'inkline.menuMode';
export function loadMode(storage) {
  let v = null;
  try { v = storage?.getItem(KEY) ?? null; } catch { v = null; }
  return modeById(v) && !modeById(v).hidden ? v : MODE_DEFAULT;
}
export function saveMode(id, storage) {
  try { storage?.setItem(KEY, id); } catch { /* storage blocked */ }
}
