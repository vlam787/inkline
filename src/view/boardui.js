// Leaderboard screens: the top 10 on the results card (posting your new bests), and a Leaderboards
// overlay with a tab per stage and your player name. Everything from the network goes in via textContent.
import { cleanName, boardKind, heldDays, heldLabel, rowActions } from '../online.js';
import { fmt } from './hud.js';
import { loadBest } from '../sim/run.js';
import { loadGhost } from '../sim/ghost.js';
import { titleEl } from './titles.js';

const NAME_KEY = 'inkline.name';

export function createBoardUI({ board, levels, puzzles = [], puzzleLabel = (p, i) => `P${i + 1}`, modes = [], storage, onClose, onRace, onWatch, myTitle = () => null }) {
  // myTitle(): your equipped board title, shown beside your own name (others' come with their rows, once the board stores them)
  // modes: more boards after the puzzles, as [{ group, boards: [{ id, name }] }] (Survival, Inkstorm, Cadence: scores, no replays)
  // a real puzzle shows times only; Practice levels race and watch like stages
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let name = '';
  try { name = cleanName(storage?.getItem(NAME_KEY)); } catch { name = ''; }
  const saveName = n => { name = cleanName(n); try { storage?.setItem(NAME_KEY, name); } catch { /* blocked */ } return name; };

  /** download a run's ghost and start its stage against it */
  async function race(levelId, row, btn, watch = false) {
    const was = btn.textContent;
    btn.disabled = true; btn.textContent = 'Loading\u2026';
    const r = await board.ghost(row.id);
    if (!r.ok) { btn.textContent = 'Unavailable'; return; }
    btn.disabled = false; btn.textContent = was;
    r.ghost.label = row.name;
    $('boards').classList.remove('show'); $('levelCard').classList.remove('show');
    if (watch) onWatch && onWatch(levelId, r.ghost, row.name);
    else onRace && onRace(levelId, r.ghost);
  }

  function renderList(list, res, highlight, levelId) {
    list.replaceChildren();
    if (!res.ok) { list.append(el('li', 'empty', res.reason === 'off' ? 'Online leaderboard not set up yet.' : 'Leaderboard offline right now.')); return; }
    const kind = boardKind(levelId);
    if (!res.rows.length) { list.append(el('li', 'empty', kind === 'time' ? 'No times yet. Be the first.' : 'No scores yet. Be the first.')); return; }
    res.rows.forEach((r, i) => {
      const li = el('li', r.name === highlight ? 'me' : '');
      const who = el('span', 'who', r.name), tt = titleEl(r.title || (r.name === highlight ? myTitle() : null)); if (tt) who.append(tt);
      li.append(el('span', 'pos', String(i + 1)), who, el('span', 'tm', kind === 'score' ? r.score.toLocaleString() : fmt(r.time)));
      const extra = (kind === 'survive' ? [`${r.combo} kills`]
        : kind === 'score' ? [r.rank || '', r.combo ? `\u00d7${r.combo}` : '', r.assist ? 'ASSIST' : '']
        : [r.medal ? r.medal.toUpperCase() : '', r.rank || '', r.combo ? `\u00d7${r.combo}` : '']).filter(Boolean).join(' \u00b7 ');
      const ex = el('span', 'ex', extra);
      const held = i === 0 ? heldLabel(heldDays(r.at)) : '';   // how long the 1st place time has stood; a new 1st place time starts it over
      if (held) {
        const h = el('span', 'held', held);
        h.title = `1st place since ${new Date(r.at).toLocaleDateString()}`;
        if (extra) ex.append(' \u00b7 ');
        ex.append(h);
      }
      li.append(ex);
      const acts = levelId ? rowActions(i, r, kind) : [];
      if (acts.includes('race') && onRace) {
        const b = el('button', 'race', 'Race');
        b.title = `Race ${r.name}'s ghost`;
        b.addEventListener('click', () => race(levelId, r, b));
        li.append(b);
        if (acts.includes('watch') && onWatch) {
          const w = el('button', 'race watch', 'Watch');
          w.title = `Watch ${r.name}'s run in first person`;
          w.addEventListener('click', () => race(levelId, r, w, true));
          li.append(w);
        }
        else if (onWatch) {   // 1st place: raced, not watched; a faded button keeps the row in line with the rest
          const w = el('button', 'race watch locked', 'Watch');
          w.setAttribute('aria-disabled', 'true'); w.tabIndex = -1; w.title = 'The 1st place run can be raced, not watched';
          li.append(w);
        }
      }
      list.append(li);
    });
  }

  /** Your saved best isn't on the board (set before the board existed, or posting failed): offer to post it. */
  function offerBest(box, level, rows, refresh) {
    if (!board.enabled || boardKind(level.id) !== 'time') return;
    const best = loadBest(level.id, storage);
    if (!best) return;
    const mine = name && rows.find(r => r.name === name);
    if (mine && mine.time <= best.time + 1e-3) return;
    const row = el('div', 'nameRow'), note = el('p', 'note');
    const input = name ? null : el('input');
    if (input) { input.maxLength = 16; input.placeholder = 'Your name'; input.autocomplete = 'off'; input.spellcheck = false; row.append(input); }
    const btn = el('button', '', `Post my best (${fmt(best.time)})`);
    row.append(btn);
    note.textContent = mine ? `Your best beats your posted ${fmt(mine.time)}.` : 'Your best isn\u2019t on this board yet.';
    const go = async () => {
      if (input && !saveName(input.value)) { note.textContent = 'Use letters, numbers, spaces, - or _.'; return; }
      btn.disabled = true; note.textContent = 'Posting your best\u2026';
      const r = await board.submit({ level: level.id, name, time: best.time, medal: best.medal, ghost: loadGhost(level.id, storage) });
      if (r.ok) { row.remove(); note.textContent = `Posted as ${name}.`; refresh(); }
      else { btn.disabled = false; note.textContent = r.reason === 'rejected' ? 'The leaderboard did not accept that time.' : 'Could not post: leaderboard offline.'; }
    };
    btn.addEventListener('click', go);
    if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    box.append(row, note);
  }

  // ---------- results card ----------
  let pending = null;   // a new best waiting for a name
  /** what to post for a run, by the kind of board */
  const rowFor = (level, result) => {
    const kind = boardKind(level.id);
    if (kind === 'survive') return { level: level.id, name, time: result.time, combo: result.kills };
    if (kind === 'score') return { level: level.id, name, score: result.score, rank: result.rank, combo: result.bestCombo, assist: !!result.assist };
    return { level: level.id, name, time: result.time, medal: result.medal, rank: result.rank, combo: result.bestCombo, ghost: result.ghost };
  };
  async function postAndShow(level, result, box = $('resBoard')) {
    box.replaceChildren();
    if (!board.enabled) return;
    const title = el('div', 'bh', 'Leaderboard'), list = el('ol', 'board'), note = el('p', 'note');
    box.append(title, list, note);
    if (result && result.improved && !name) {
      pending = { level, result };
      const form = el('div', 'nameRow');
      const input = el('input'); input.maxLength = 16; input.placeholder = 'Your name'; input.autocomplete = 'off'; input.spellcheck = false;
      const btn = el('button', '', boardKind(level.id) === 'time' ? 'Post my time' : 'Post my score');
      form.append(input, btn); box.insertBefore(form, list);
      note.textContent = 'New best! Pick a name to post it.';
      const go = async () => { if (!saveName(input.value)) { note.textContent = 'Use letters, numbers, spaces, - or _.'; return; } form.remove(); const p = pending; pending = null; await postAndShow(p.level, p.result, box); };
      btn.addEventListener('click', go); input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      setTimeout(() => input.focus(), 50);
    } else if (result && result.improved) {
      note.textContent = 'Posting your new best\u2026';
      const r = await board.submit(rowFor(level, result));
      note.textContent = r.ok ? `Posted as ${name}.` : r.reason === 'rejected' ? 'The leaderboard did not accept that run.' : 'Could not post: leaderboard offline.';
    } else note.textContent = name ? `Only new personal bests are posted (as ${name}).` : '';
    list.replaceChildren(el('li', 'empty', 'Loading\u2026'));
    const res = await board.top(level.id, 10);
    renderList(list, res, name, level.id);
    if (res.ok && !(result && result.improved)) offerBest(box, level, res.rows, async () => renderList(list, await board.top(level.id, 10), name, level.id));
  }

  // ---------- leaderboards overlay ----------
  let tab = levels.find(l => !l.tutorial)?.id || levels[0].id;
  async function showTab(id) {
    tab = id;
    for (const b of $('boardTabs').children) b.classList.toggle('on', b.dataset.id === id);
    const list = $('boardList'); list.replaceChildren(el('li', 'empty', 'Loading\u2026'));
    const res = await board.top(id, 10);
    if (tab === id) renderList(list, res, name, id);
  }
  function open() {
    const tabs = $('boardTabs'); tabs.replaceChildren();
    const race = levels.filter(l => l.race);
    if (race.length) { tabs.append(el('span', 'tabgroup', 'Race')); for (const l of race) { const b = el('button', '', l.name); b.dataset.id = l.id; b.addEventListener('click', () => showTab(l.id)); tabs.append(b); } tabs.append(el('span', 'tabgroup', 'Stages')); }
    levels.forEach((l, i) => {
      if (l.race) return;
      const b = el('button', l.tutorial ? 'tut' : '', `${l.tutorial ? 'T' : ''}${l.tutorial ? i + 1 : i - 2}. ${l.name}`);
      b.dataset.id = l.id; b.addEventListener('click', () => showTab(l.id)); tabs.append(b);
    });
    // the puzzles after the stages, each with its own board
    if (puzzles.length) tabs.append(el('span', 'tabgroup', 'Puzzles'));
    puzzles.forEach((p, i) => {
      const b = el('button', p.puzzle.practice ? 'tut' : '', `${puzzleLabel(puzzles, i)}. ${p.name}`);
      b.dataset.id = p.id; b.addEventListener('click', () => showTab(p.id)); tabs.append(b);
    });
    for (const m of modes) {
      tabs.append(el('span', 'tabgroup', m.group));
      for (const x of m.boards) { const b = el('button', '', x.name); b.dataset.id = x.id; b.addEventListener('click', () => showTab(x.id)); tabs.append(b); }
    }
    $('boardName').value = name;
    $('boardNote').textContent = board.enabled ? '' : 'The online leaderboard is not set up for this copy of the game.';
    $('boards').classList.add('show');
    showTab(tab);
  }
  $('boardNameSave').addEventListener('click', () => {
    const n = saveName($('boardName').value);
    $('boardName').value = n;
    $('boardNote').textContent = n ? `Saved. Your new bests post as ${n}.` : 'Use letters, numbers, spaces, - or _.';
  });
  $('boardsBack').addEventListener('click', () => { $('boards').classList.remove('show'); onClose && onClose(); });

  // ---------- one stage: its leaderboard, with Play (no ghost), Race my best, and Race / Watch per row ----------
  let lc = null;
  async function openLevel(level, label, best, { onPlay, onRaceSelf, onBack }) {
    lc = { level, onPlay, onRaceSelf, onBack };
    $('lcTitle').textContent = label;
    $('lcBest').textContent = best ? `Your best: ${fmt(best.time)}${best.medal ? ' \u00b7 ' + best.medal.toUpperCase() : ''}` : 'Not cleared yet.';
    $('lcSelf').hidden = !onRaceSelf;
    $('lcNote').textContent = board.enabled ? '' : 'The online leaderboard is not set up for this copy of the game.';
    $('levelCard').classList.add('show');
    setTimeout(() => $('lcPlay').focus(), 30);
    const list = $('lcList'); list.replaceChildren(el('li', 'empty', 'Loading\u2026'));
    const offer = $('lcOffer'); offer.replaceChildren();
    const res = await board.top(level.id, 10);
    if (lc && lc.level === level) {
      renderList(list, res, name, level.id);
      if (res.ok) offerBest(offer, level, res.rows, async () => renderList(list, await board.top(level.id, 10), name, level.id));
    }
  }
  const closeLevel = () => { $('levelCard').classList.remove('show'); const c = lc; lc = null; return c; };
  $('lcPlay').addEventListener('click', () => { const c = closeLevel(); c?.onPlay(); });
  $('lcSelf').addEventListener('click', () => { const c = closeLevel(); c?.onRaceSelf?.(); });
  $('lcBack').addEventListener('click', () => { const c = closeLevel(); c?.onBack?.(); });
  addEventListener('keydown', e => {
    if (!lc || !$('levelCard').classList.contains('show')) return;
    if (e.key === 'Escape') { e.preventDefault(); $('lcBack').click(); }
  });

  /** once a visit: re-post your old runs that went up without a replay, with the replay this browser kept for them */
  let filling = null;
  const backfill = () => filling || (filling = board.backfill(name, [...levels, ...puzzles].map(l => l.id), id => loadBest(id, storage), id => loadGhost(id, storage)).catch(() => []));
  return { open, openLevel, backfill, onFinish: (level, result, box) => postAndShow(level, result, box || undefined), get name() { return name; }, setName: n => saveName(n), get enabled() { return board.enabled; } };
}
