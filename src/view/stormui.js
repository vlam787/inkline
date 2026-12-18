// Inkstorm screens: the list under its tab, the intro, the in-play strip, the upgrade pick, the results.
import { fmt } from './hud.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function showStormList(storms, bests, onPick) {
  const list = $('stormList'); list.replaceChildren();
  storms.forEach((s, i) => {
    const b = el('button', 'lv'); b.id = `lv-${s.id}`;
    b.append(el('span', 'n', s.name));
    const best = bests[i];
    b.append(el('span', 'b', best ? `longest ${fmt(best.time)} \u00b7 ${best.kills} kills \u00b7 Lv ${best.level}` : 'not played yet'));
    b.addEventListener('click', () => onPick(i));
    list.append(b);
  });
}

export function showStormIntro(level, best, onStart) {
  $('pzTitle').textContent = `Inkstorm: ${level.name}`;
  $('pzText').textContent = 'The horde comes from every side. Left-click swings your blades in an arc: no lunge. Every few kills charge your ink; right-click fires a shot that cuts through a line of them. The Dash has a cooldown. Level up to pick upgrades. Every so often a Brute walks in: kill it for a chest. Touches cost hearts.';
  const r = $('pzRules'); r.replaceChildren(el('p', 'note', 'In development: bosses, more weapons, power-ups and chests are on the way.'));
  if (best) r.append(el('p', 'note', `Your longest: ${fmt(best.time)}, ${best.kills} kills, level ${best.level}`));
  $('pzStart').onclick = () => { $('puzzleIntro').classList.remove('show'); onStart(); };
  $('puzzleIntro').classList.add('show');
}

let last = '';
export function updateStormStrip(world, xpFor) {
  const strip = $('ruleStrip');
  if (!world?.storm) { if (last) { strip.replaceChildren(); strip.hidden = true; last = ''; } return; }
  const S = world.storm, P = world.player;
  const parts = [
    ['hearts', '\u2665'.repeat(Math.max(0, S.hp)) + '\u2661'.repeat(Math.max(0, S.maxHp - S.hp)), S.hp <= 1],
    ['lv', `Lv ${S.level} \u00b7 ${S.xp}/${xpFor(S.level)}`, false],
    ['ink', `Ink ${Math.floor(P.ink)}/${S.maxCharges}`, P.ink < 1],
    ['dash', S.dashT > 0 ? `Dash ${S.dashT.toFixed(1)}s` : 'Dash ready', S.dashT > 0],
    ['kills', `${S.kills} kills`, false],
  ];
  const key = parts.map(p => p[1]).join('|');
  if (key === last) return;
  last = key; strip.hidden = false;
  strip.replaceChildren(...parts.map(([, t, no]) => el('span', `rule${no ? ' no' : ''}`, t)));
}

let keyFn = null;
export function showPick(e, UPGRADES, onPick) {
  $('pickTitle').textContent = e.why === 'chest' ? 'A chest!' : 'Level up';
  const box = $('pickOpts'); box.replaceChildren();
  e.options.forEach((id, i) => {
    const b = el('button', ''); const u = UPGRADES[id];
    b.append(el('span', 'n', `${i + 1}. ${u.name}`), el('span', 'b', u.text));
    b.addEventListener('click', () => onPick(id));
    box.append(b);
  });
  if (keyFn) removeEventListener('keydown', keyFn);
  keyFn = ev => { const k = Number(ev.key); if (k >= 1 && k <= e.options.length) onPick(e.options[k - 1]); };
  addEventListener('keydown', keyFn);
  $('pickCard').classList.add('show');
}
export function hidePick() { $('pickCard').classList.remove('show'); if (keyFn) { removeEventListener('keydown', keyFn); keyFn = null; } }

export function showOverrun(level, run, best, improved) {
  $('resTitle').textContent = `${level.name}: overrun`;
  $('resTime').textContent = fmt(run.time);
  $('resMedal').textContent = `${run.kills} kills \u00b7 level ${run.level}${improved ? ' \u00b7 your longest yet!' : ''}`;
  $('resBest').textContent = best ? `Longest: ${fmt(best.time)} (${best.kills} kills, level ${best.level})` : '';
  $('resBoard').replaceChildren();
  $('resNext').style.display = 'none';
  $('resWatch').style.display = 'none';
  $('results').classList.add('show');
}
