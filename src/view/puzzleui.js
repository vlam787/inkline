// Puzzle screens: the list under the Puzzle tab, the card that explains a puzzle before its clock starts,
// and the strip of moves you have left while you play.
import { fmt, medalTag } from './hud.js';
import { MOVE_NAMES, MOVE_LABEL } from '../sim/puzzles.js';
import { usesLeft } from '../sim/world.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const ruleText = n => n === 0 ? 'none' : `\u00d7${n}`;

/** chips for a puzzle's rules: "Dash none", "Jump ×2" */
function ruleChips(rules) {
  const box = el('div', 'rules');
  for (const m of MOVE_NAMES) if (rules[m] !== undefined) box.append(el('span', `rule${rules[m] === 0 ? ' no' : ''}`, `${MOVE_LABEL[m]} ${ruleText(rules[m])}`));
  return box;
}

export function showPuzzleList(puzzles, bests, onPick) {
  const list = $('puzzleList'); list.replaceChildren();
  puzzles.forEach((p, i) => {
    const b = el('button', 'lv'); b.id = `lv-${p.id}`;
    b.append(el('span', 'n', `P${i + 1}. ${p.name}`));
    b.append(ruleChips(p.puzzle.rules));
    const best = bests[i], line = el('span', 'b', best ? `best ${fmt(best.time)} ` : 'not solved yet');
    if (best && best.medal) line.append(medalTag(best.medal));
    b.append(line);
    b.addEventListener('click', () => onPick(i));
    list.append(b);
  });
}

/** the card before a puzzle starts; onStart runs on the click that captures the mouse */
export function showPuzzleIntro(level, num, onStart) {
  $('pzTitle').textContent = `Puzzle ${num}: ${level.name}`;
  $('pzText').textContent = level.puzzle.intro;
  const r = $('pzRules'); r.replaceChildren(ruleChips(level.puzzle.rules));
  $('pzStart').onclick = () => { $('puzzleIntro').classList.remove('show'); onStart(); };
  $('puzzleIntro').classList.add('show');
}
export const puzzleIntroOpen = () => $('puzzleIntro').classList.contains('show');
export const hidePuzzleIntro = () => $('puzzleIntro').classList.remove('show');

/** the in-play strip: what each limited move has left */
let last = '';
export function updateRuleStrip(world) {
  const strip = $('ruleStrip'), rules = world?.level.puzzle?.rules;
  if (!rules) { if (last) { strip.replaceChildren(); strip.hidden = true; last = ''; } return; }
  const parts = MOVE_NAMES.filter(m => rules[m] !== undefined).map(m => [m, usesLeft(world, m)]);
  const key = parts.map(p => p.join(':')).join();
  if (key === last) return;
  last = key; strip.hidden = false; strip.replaceChildren();
  for (const [m, n] of parts) strip.append(el('span', `rule${n === 0 ? ' no' : ''}`, `${MOVE_LABEL[m]} ${n === 0 ? (rules[m] === 0 ? 'none' : 'used up') : n}`));
}
