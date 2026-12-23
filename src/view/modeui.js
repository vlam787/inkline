// The row of game-mode tabs along the top of the main menu. Stages shows the level list; a mode not built
// yet shows a card saying what it will be. The tab you used last is the one the menu opens on. The last tab,
// Tournament, opens the tournament screen instead of a list.
import { SHOWN_MODES, modeById, loadMode, saveMode } from '../modes.js';

export function createModeTabs(storage) {
  const $ = id => document.getElementById(id);
  const tabs = $('modeTabs'), list = $('levelList'), plist = $('puzzleList'), alist = $('arenaList'), slist = $('stormList'), clist = $('cadenceList'), soon = $('modeSoon');
  let cur = loadMode(storage);
  for (const m of SHOWN_MODES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'modeTab'; b.dataset.mode = m.id;
    b.setAttribute('role', 'tab'); b.textContent = m.name;
    if (m.dev) { const d = document.createElement('span'); d.className = 'devTag'; d.textContent = 'in development'; b.append(d); }
    b.addEventListener('click', () => select(m.id));
    tabs.append(b);
  }
  // Tournament sits with the modes but opens its own screen (main.js handles #menuRoom), so it is never the tab the menu opens on
  const room = document.createElement('button'); room.type = 'button'; room.className = 'modeTab roomTab'; room.id = 'menuRoom'; room.textContent = 'Tournament';
  tabs.append(room);
  function select(id) {
    cur = id; saveMode(id, storage);
    for (const b of tabs.querySelectorAll('[data-mode]')) { const on = b.dataset.mode === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
    const m = modeById(id), playable = true;
    list.hidden = id !== 'stages'; plist.hidden = id !== 'puzzle'; alist.hidden = id !== 'survival'; slist.hidden = id !== 'swarm'; clist.hidden = id !== 'cadence'; soon.hidden = playable;
    if (!playable) { soon.querySelector('h3').textContent = m.name; soon.querySelector('p').textContent = m.blurb; }
  }
  select(cur);
  return { get mode() { return cur; }, select };
}
