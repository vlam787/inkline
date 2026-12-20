// The wallet in the menu's top right (stars, coins, the inventory), the daily reward card, and the inventory itself
// (a work in progress: loot boxes are kept, but cannot be opened yet).
import { DAILY, loadWallet, saveWallet, canClaim, claimDaily, streakDay, BOX_PRICE, buyBox } from '../rewards.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const STAR = '\u2605', COIN = '\u25cf';
const rewardText = r => [r.coins && `${COIN} ${r.coins}`, r.stars && `${STAR} ${r.stars}`, r.boxes && `${r.boxes} loot box`].filter(Boolean).join(' + ');

export function createWalletUI({ storage, onOpen, onClose }) {
  let w = loadWallet(storage), offered = false;
  const refresh = () => {
    $('wStars').textContent = w.stars.toLocaleString(); $('wCoins').textContent = w.coins.toLocaleString();
    $('wBoxes').textContent = w.boxes.length ? String(w.boxes.length) : '';
    $('wDaily').hidden = !canClaim(w);
  };
  function showDaily() {
    const today = streakDay(w), ready = canClaim(w);
    $('dyTitle').textContent = ready ? `Daily reward \u00b7 day ${today}` : 'Daily reward \u00b7 come back tomorrow';
    const strip = $('dyStrip'); strip.replaceChildren();
    DAILY.forEach((r, i) => {
      const day = i + 1, done = ready ? day < today : day <= today;
      const t = el('div', `dyDay${done ? ' done' : ''}${ready && day === today ? ' today' : ''}`);
      t.append(el('span', 'dyN', `Day ${day}`), el('span', 'dyR', rewardText(r)));
      if (done) t.append(el('span', 'dyTick', '\u2713'));
      strip.append(t);
    });
    $('dyGot').textContent = '';
    $('dyClaim').hidden = !ready; $('dyClaim').disabled = false;
    $('daily').classList.add('show'); onOpen?.();
  }
  function showInventory() {
    w = loadWallet(storage); refresh();   // what's saved now (another tab may have spent or claimed)
    $('invStars').textContent = w.stars.toLocaleString(); $('invCoins').textContent = w.coins.toLocaleString();
    const box = $('invBoxes'); box.replaceChildren();
    const buy = $('invBuy'); buy.textContent = `Buy an Ink Box \u00b7 ${COIN} ${BOX_PRICE.toLocaleString()}`;
    buy.disabled = w.coins < BOX_PRICE; buy.title = buy.disabled ? `You need ${(BOX_PRICE - w.coins).toLocaleString()} more coins` : '';
    if (!w.boxes.length) box.append(el('p', 'note', 'No loot boxes yet. Day 7 of the daily rewards has one, or buy one with coins.'));
    for (const b of w.boxes) {
      const t = el('div', 'invBox');
      t.append(el('span', 'invIcon', '\u25a3'), el('b', null, 'Ink Box'), el('span', 'note', `from ${b.got}`));
      const open = el('button', null, 'Open'); open.disabled = true; open.title = 'What is inside has not been decided yet'; t.append(open);
      box.append(t);
    }
    $('inventory').classList.add('show'); onOpen?.();
  }
  // take today's reward and save it at once (reading the save first, so another open tab's claim is never doubled)
  const take = () => {
    w = loadWallet(storage);
    const got = claimDaily(w); if (!got) return null;
    saveWallet(w, storage); refresh();
    return got;
  };
  $('dyClaim').addEventListener('click', () => {
    const got = take(); if (!got) return;
    $('dyClaim').disabled = true;
    showDaily();
    $('dyGot').textContent = `You got ${rewardText(got.reward)}.`;
  });
  // closing the card collects today's reward too: it is yours either way, and the card will not ask again today
  $('dyClose').addEventListener('click', () => { take(); $('daily').classList.remove('show'); onClose?.(); });
  $('wDaily').addEventListener('click', showDaily);
  $('wInv').addEventListener('click', showInventory);
  // read the save first, so a purchase in another open tab is never spent twice
  $('invBuy').addEventListener('click', () => { w = loadWallet(storage); if (!buyBox(w)) { showInventory(); return; } saveWallet(w, storage); refresh(); showInventory(); });
  $('invClose').addEventListener('click', () => { $('inventory').classList.remove('show'); onClose?.(); });
  refresh();
  return {
    /** on the menu: keep the wallet current, and offer today's reward the first time the menu opens that day */
    menuOpened() { w = loadWallet(storage); refresh(); if (canClaim(w) && !offered) { offered = true; showDaily(); } },
    get wallet() { return w; },
  };
}
