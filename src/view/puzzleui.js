// Puzzle screens: the list under the Puzzle tab, the card that explains a puzzle before its clock starts,
// and the strip of moves you have left while you play.
import { fmt, medalTag } from './hud.js';
import { MOVE_NAMES, MOVE_LABEL } from '../sim/puzzles.js';
import { usesLeft } from '../sim/world.js';
import { attachPeek } from './stagepeek.js';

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
    attachPeek(b, p);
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

// ---------- the resource bars: centre left, one row per move, a bar showing what it has left ----------
// rows: [{ id, label, segs (pips, for counts) | fill (0..1, for cooldowns), text, off }]
let barsKey = '';
const BAR_MAX_PIPS = 10;
export function drawResourceBars(rows) {
  const box = $('resBars');
  if (!rows) { if (barsKey) { box.replaceChildren(); box.hidden = true; barsKey = ''; } return; }
  const key = rows.map(r => `${r.id}:${r.segs ?? 'f'}`).join();
  if (key !== barsKey) {
    barsKey = key; box.hidden = false; box.replaceChildren();
    for (const r of rows) {
      const row = el('div', 'rb'); row.dataset.id = r.id;
      row.append(el('span', 'rbL', r.label));
      const bar = el('span', r.segs !== undefined ? 'rbBar pips' : 'rbBar');
      if (r.segs !== undefined) for (let i = 0; i < Math.min(BAR_MAX_PIPS, Math.max(1, r.segs)); i++) bar.append(el('i'));
      else bar.append(el('b'));
      row.append(bar, el('span', 'rbN'));
      box.append(row);
    }
  }
  rows.forEach((r, k) => {
    const row = box.children[k];
    row.classList.toggle('off', !!r.off);
    row.querySelector('.rbN').textContent = r.text;
    if (r.segs !== undefined) {
      const pips = row.querySelectorAll('i'), per = Math.max(1, r.segs) / pips.length;
      pips.forEach((p, i) => p.classList.toggle('on', r.left > i * per + 1e-9));
    } else row.querySelector('b').style.width = `${Math.round(Math.max(0, Math.min(1, r.fill)) * 100)}%`;
  });
}

/** a puzzle's limited moves, as bars */
export function updateRuleStrip(world) {
  const rules = world?.level.puzzle?.rules;
  if (!rules) { if (!world?.surv) drawResourceBars(null); return; }
  drawResourceBars(MOVE_NAMES.filter(m => rules[m] !== undefined).map(m => {
    const n = usesLeft(world, m);
    return { id: m, label: MOVE_LABEL[m], segs: rules[m], left: n, text: rules[m] === 0 ? 'none' : `${n}/${rules[m]}`, off: n === 0 };
  }));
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
  if (!world?.surv) { if (lastS) { strip.replaceChildren(); strip.hidden = true; lastS = ''; drawResourceBars(null); } return; }
  const S = world.surv, P = world.player;
  // the moves: a bar each, centre left (a cooldown bar fills back up; Dash shows its charges)
  const cd = (id, label, left, max) => ({ id, label, fill: 1 - left / max, text: left > 0 ? `${left.toFixed(1)}s` : 'ready', off: left > 0 });
  drawResourceBars([
    cd('strike', 'Strike', S.strikeCd, SURV.strikeCooldown),
    cd('deflect', 'Deflect', S.deflectCd, SURV.deflectCooldown),
    cd('slam', 'Slam', S.slamCd, SURV.slamCooldown),
    P.grapple ? { id: 'hook', label: 'Hook', fill: Math.max(0, 1 - S.hookT / SURV.hookMax), text: `${Math.max(0, SURV.hookMax - S.hookT).toFixed(1)}s`, off: false }
      : cd('hook', 'Hook', S.hookCd, SURV.hookCooldown),
    { id: 'dash', label: 'Dash', segs: SURV.dashCharges, left: Math.floor(P.ink + 1e-6), text: `${Math.floor(P.ink + 1e-6)}/${SURV.dashCharges}`, off: P.ink < 1 },
  ]);
  // the wave and kills stay up top
  const wave = S.rest > 0 ? `Wave ${S.wave + 1} in ${Math.ceil(S.rest)}` : `Wave ${S.wave}`;
  const kills = `Kills ${S.kills}`;
  const key = wave + kills;
  if (key === lastS) return;
  lastS = key; strip.hidden = false; strip.replaceChildren(el('span', 'rule hot', wave), el('span', 'rule', kills));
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
