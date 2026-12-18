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
    const prev = puzzles[i - 1];
    if (i === 0 || !!prev.puzzle.practice !== !!p.puzzle.practice) list.append(el('div', 'lvgroup', p.puzzle.practice ? 'Practice' : 'Puzzles'));
    const b = el('button', p.puzzle.practice ? 'lv tut' : 'lv'); b.id = `lv-${p.id}`;
    b.append(el('span', 'n', `${puzzleLabel(puzzles, i)}. ${p.name}`));
    b.append(ruleChips(p.puzzle.rules));
    const best = bests[i], line = el('span', 'b', best ? `best ${fmt(best.time)} ` : 'not solved yet');
    if (best && best.medal) line.append(medalTag(best.medal));
    b.append(line);
    b.addEventListener('click', () => onPick(i));
    list.append(b);
  });
}

/** Practice ones are numbered Pr1.., the real puzzles P1.. */
export function puzzleLabel(puzzles, i) {
  const same = puzzles.slice(0, i + 1).filter(p => !!p.puzzle.practice === !!puzzles[i].puzzle.practice).length;
  return puzzles[i].puzzle.practice ? `Pr${same}` : `P${same}`;
}

/** the card before a puzzle starts; onStart runs on the click that captures the mouse */
export function showPuzzleIntro(level, num, onStart) {
  $('pzTitle').textContent = `${level.puzzle.practice ? 'Practice' : 'Puzzle'} ${num}: ${level.name}`;  $('pzGateNote').hidden = false;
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

// ---------- survival ----------
export function showArenaList(arenas, bests, onPick) {
  const list = $('arenaList'); list.replaceChildren();
  arenas.forEach((a, i) => {
    const b = el('button', 'lv'); b.id = `lv-${a.id}`;
    b.append(el('span', 'n', a.name));
    b.append(el('span', 'b', bests[i] ? `longest ${fmt(bests[i])}` : 'not survived yet'));
    b.addEventListener('click', () => onPick(i));
    list.append(b);
  });
}
export function showArenaIntro(level, best, onStart) {
  $('pzTitle').textContent = `Survival: ${level.name}`; $('pzGateNote').hidden = true;
  $('pzText').textContent = 'Last as long as you can against waves that keep growing. Strike and Deflect work, but each needs a moment to recharge, so pick your cuts. Touching one ends the run; only a Slam onto one bounces you off it. Watch for chargers winding up, splitters that burst in two and hunters that cut you off. The floor cracks and falls away, and about once a minute something happens. Do not stand still.';
  const r = $('pzRules'); r.replaceChildren(el('div', 'rules'));
  for (const t of ['Strike 1s cooldown', 'Deflect 1.6s cooldown', 'Slam 3.5s cooldown', 'Endless waves']) r.firstChild.append(el('span', 'rule', t));
  if (best) r.append(el('p', 'note', `Your longest: ${fmt(best)}`));
  $('pzStart').onclick = () => { $('puzzleIntro').classList.remove('show'); onStart(); };
  $('puzzleIntro').classList.add('show');
}
let lastS = '';
export function updateSurvivalStrip(world, SURV) {
  const strip = $('ruleStrip');
  if (!world?.surv) { if (lastS) { strip.replaceChildren(); strip.hidden = true; lastS = ''; } return; }
  const S = world.surv, P = world.player;
  const hook = P.grapple ? `Hook ${Math.max(0, SURV.hookMax - S.hookT).toFixed(1)}s` : S.hookCd > 0 ? `Hook ${S.hookCd.toFixed(1)}s` : 'Hook ready';
  const dash = `Dash ${Math.floor(P.ink)}/${SURV.dashCharges}`;
  const slam = S.slamCd > 0 ? `Slam ${S.slamCd.toFixed(1)}s` : 'Slam ready';
  const strike = S.strikeCd > 0 ? `Strike ${S.strikeCd.toFixed(1)}s` : 'Strike ready';
  const deflect = S.deflectCd > 0 ? `Deflect ${S.deflectCd.toFixed(1)}s` : 'Deflect ready';
  const wave = S.rest > 0 ? `Wave ${S.wave + 1} in ${Math.ceil(S.rest)}` : `Wave ${S.wave}`;
  const kills = `Kills ${S.kills}`;
  const key = wave + kills + strike + deflect + hook + dash + slam;
  if (key === lastS) return;
  lastS = key; strip.hidden = false; strip.replaceChildren(
    el('span', 'rule hot', wave), el('span', 'rule', kills),
    el('span', `rule${S.strikeCd > 0 ? ' no' : ''}`, strike), el('span', `rule${S.deflectCd > 0 ? ' no' : ''}`, deflect),
    el('span', `rule${S.slamCd > 0 ? ' no' : ''}`, slam), el('span', `rule${S.hookCd > 0 && !P.grapple ? ' no' : ''}`, hook), el('span', `rule${P.ink < 1 ? ' no' : ''}`, dash));
}
/** the results card, for a survival run */
export function showSurvived(level, t, best, improved, wave = 0, kills = 0) {
  $('resTitle').textContent = `${level.name}: caught`;
  $('resTime').textContent = fmt(t);
  $('resMedal').textContent = (improved ? 'Your longest yet! ' : '') + (wave ? `Wave ${wave} \u00b7 ${kills} kills` : '');
  $('resBest').textContent = best ? `Longest: ${fmt(best)}` : '';
  $('resBoard').replaceChildren();
  $('resNext').style.display = 'none';
  $('resWatch').style.display = 'none';
  $('results').classList.add('show');
}
