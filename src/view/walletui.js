// The wallet in the menu's top right (stars, coins, the inventory), the daily reward card, and the Inventory:
// a Boxes tab (open, buy, each box's odds and pity) and a Collection tab (everything there is to find; click
// what you own to wear it). Opening a box plays a reveal in the game's own paper and ink.
import { DAILY, loadWallet, saveWallet, canClaim, claimDaily, streakDay, BOX_PRICE, buyBox } from '../rewards.js';
import { BOX_ODDS, BOX_NAMES, PITY, openBox } from '../boxes.js';
import { SLOTS, ITEMS, MASTERY, MYTHIC, itemById, loadOwned, saveOwned, ALL_IDS, loadCosmetics, saveCosmetics, equip } from '../cosmetics.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const STAR = '\u2605', COIN = '\u25cf';
const rewardText = r => [r.coins && `${COIN} ${r.coins}`, r.stars && `${STAR} ${r.stars}`, r.boxes && `${r.boxes} loot box`].filter(Boolean).join(' + ');
const TIER_NAME = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mastery: 'Mastery', mythic: 'Mythic' };
const oddsText = kind => Object.entries(BOX_ODDS[kind]).map(([t, p]) => `${TIER_NAME[t]} ${p}%`).join(' \u00b7 ');
const wait = ms => new Promise(r => setTimeout(r, ms));

/** this computer is a tester's (the game served from localhost): everything can be worn, and test boxes can be added */
export const isTester = () => ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);

export function createWalletUI({ storage, audio, onOpen, onClose, onEquip }) {
  let w = loadWallet(storage), offered = false, owned = loadOwned(storage);
  const tester = isTester();
  const canWear = id => tester || owned.has(id);
  const refresh = () => {
    $('wStars').textContent = w.stars.toLocaleString(); $('wCoins').textContent = w.coins.toLocaleString();
    $('wBoxes').textContent = w.boxes.length ? String(w.boxes.length) : '';
    $('wDaily').hidden = !canClaim(w);
  };
  const reload = () => { w = loadWallet(storage); owned = loadOwned(storage); refresh(); };

  // ---------- the daily reward card ----------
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

  // ---------- the inventory ----------
  let tab = 'boxes';
  function showTab(id) {
    tab = id;
    for (const t of document.querySelectorAll('#inventory .ctab')) { const on = t.dataset.itab === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
    for (const p of document.querySelectorAll('#inventory [data-ipane]')) p.hidden = p.dataset.ipane !== id;
    if (id === 'coll') paintCollection(); else paintBoxes();
  }
  function paintBoxes() {
    $('invStars').textContent = w.stars.toLocaleString(); $('invCoins').textContent = w.coins.toLocaleString();
    const buy = $('invBuy'); buy.textContent = `Buy an Ink Box \u00b7 ${COIN} ${BOX_PRICE.toLocaleString()}`;
    buy.disabled = w.coins < BOX_PRICE; buy.title = buy.disabled ? `You need ${(BOX_PRICE - w.coins).toLocaleString()} more coins` : '';
    $('invTest').hidden = !tester;
    const box = $('invBoxes'); box.replaceChildren();
    if (!w.boxes.length) box.append(el('p', 'note', 'No loot boxes yet. Day 7 of the daily rewards has one, or buy one with coins.'));
    for (const b of w.boxes) {
      const kind = BOX_ODDS[b.kind] ? b.kind : 'ink';
      const t = el('div', `invBox ${kind}`);
      const art = el('div', 'boxArt'); art.append(el('i', 'lid'), el('i', 'band'));
      const open = el('button', 'primary', 'Open'); open.addEventListener('click', () => openFlow(b.id));
      t.append(art, el('b', null, BOX_NAMES[kind]), el('span', 'note', `from ${b.got}`), open);
      box.append(t);
    }
    const p = w.pity || { epic: 0, legendary: 0 };
    $('invOdds').textContent = `Ink Box odds: ${oddsText('ink')}. Gilded Box odds: ${oddsText('gilded')}. `
      + `Bad luck has a floor: an Epic or better within ${PITY.epic - p.epic} more boxes, and a Legendary within ${PITY.legendary - p.legendary}. `
      + 'Something you already have turns into coins.';
  }
  function paintCollection() {
    const L = loadCosmetics(storage), list = $('coll'); list.replaceChildren();
    const have = [...ITEMS, ...MASTERY].filter(i => owned.has(i.id)).length;
    $('collCount').textContent = `${have}/${ITEMS.length + MASTERY.length}`;
    $('collNote').textContent = tester ? 'Tester: everything can be worn on this computer.' : 'Click something you own to wear it; click it again to take it off.';
    const worn = it => it.slot === 'mastery' ? L.mastery[it.weapon] === it.id : L[it.slot] === it.id;
    const card = it => {
      const ok = canWear(it.id), on = worn(it);
      const c = el('button', `collItem ${it.tier}${ok ? '' : ' locked'}${on ? ' on' : ''}`); c.type = 'button';
      c.append(el('span', 'collTier', TIER_NAME[it.tier]), el('b', null, it.name), el('span', 'collLook', it.look));
      if (it.slot === 'mastery' && !owned.has(it.id)) c.append(el('span', 'collHow', `Earn it: Ace 12 stages holding it, and ${it.feat}`));
      else if (!owned.has(it.id)) c.append(el('span', 'collHow', tester ? 'Not found yet (a tester can still wear it)' : 'Found in boxes'));
      if (on) c.append(el('span', 'collOn', 'Wearing'));
      c.disabled = !ok;
      c.addEventListener('click', () => {
        let next = loadCosmetics(storage);
        const key = it.slot === 'mastery' ? it.weapon : it.slot;
        next = worn(it) ? equip(next, key, null) : equip(next, it.id);
        saveCosmetics(next, storage); onEquip?.(next); audio?.play('catch'); paintCollection();
      });
      return c;
    };
    const group = (title, items) => {
      if (!items.length) return;
      list.append(el('h3', 'collHead', title));
      const g = el('div', 'collGrid'); for (const it of items) g.append(card(it)); list.append(g);
    };
    const mythics = MYTHIC.filter(m => owned.has(m.id) || (tester && L.mythic === m.id));
    group('Mythic', tester ? MYTHIC : mythics);
    for (const [slot, s] of Object.entries(SLOTS)) group(s.name, ITEMS.filter(i => i.slot === slot).sort((a, b) => order(a) - order(b)));
    group('Mastery finishes', MASTERY);
  }
  const order = it => ['legendary', 'epic', 'rare', 'common'].indexOf(it.tier);
  function showInventory(which = tab) {
    reload();
    $('inventory').classList.add('show'); onOpen?.();
    showTab(which);
  }

  // ---------- opening a box ----------
  let busy = false, lastItem = null;
  async function openFlow(boxId) {
    if (busy) return;
    reload();
    const r = openBox(w, owned, boxId);
    if (!r) { paintBoxes(); return; }
    saveWallet(w, storage); saveOwned(owned, storage); refresh();   // saved before the show, so closing early loses nothing
    busy = true; lastItem = r.item;
    const ov = $('boxOpen'), bx = $('boBox'), card = $('boCard'), msg = $('boMsg'), btns = $('boBtns');
    ov.className = `overlay show ${r.kind} t-${r.tier}`; bx.className = `boBox ${r.kind}`; card.className = 'boCard'; card.replaceChildren(); msg.textContent = ''; btns.hidden = true;
    // the box shakes, harder for better tiers, then bursts open
    const knocks = { common: 2, rare: 3, epic: 4, legendary: 5 }[r.tier];
    for (let i = 0; i < knocks; i++) { bx.classList.remove('knock'); void bx.offsetWidth; bx.classList.add('knock'); audio?.play(i < knocks - 1 ? 'woodTap' : 'woodKnock'); await wait(i < 2 ? 380 : 300); }
    bx.classList.add('burst'); ov.classList.add('lit');
    if (r.tier === 'legendary' || r.tier === 'epic') audio?.bell?.(); else audio?.play('shing');
    if (r.tier === 'legendary') audio?.play('heavyClang');
    await wait(260);
    fillCard(card, itemById(r.item), r.tier);
    card.classList.add('show');
    msg.textContent = r.dupe ? `Already yours: +${COIN} ${r.coins} coins` : (r.pitied ? 'New! (your bad-luck floor kicked in)' : 'New!');
    if (r.mythic) {
      await wait(1500);
      msg.textContent = '';
      card.classList.remove('show');
      ov.classList.add('mythicIn');
      await wait(900);
      audio?.mythic?.(r.mythic, 'finish');
      ov.classList.add('mythic'); lastItem = r.mythic;
      fillCard(card, itemById(r.mythic), 'mythic');
      card.classList.add('show');
      msg.textContent = 'Something else was hiding in the box.';
    }
    $('boEquip').hidden = false; $('boEquip').textContent = 'Wear it';
    $('boNext').hidden = !w.boxes.length; $('boNext').textContent = `Open next (${w.boxes.length})`;
    btns.hidden = false; busy = false;
    $('boEquip').focus();
  }
  function fillCard(card, it, tier) {
    card.replaceChildren(el('span', 'collTier', TIER_NAME[tier]), el('b', 'boName', it.name), el('span', 'boSlot', it.slot === 'mythic' ? 'A whole matching set: finish, kill burst, speed trail and title' : SLOTS[it.slot]?.name || ''), el('p', 'boLook', it.look));
    card.dataset.tier = tier;
  }
  const closeOpen = () => { $('boxOpen').className = 'overlay'; showInventory('boxes'); };
  $('boEquip').addEventListener('click', () => {
    const it = itemById(lastItem); if (!it) return;
    const next = equip(loadCosmetics(storage), it.id); saveCosmetics(next, storage); onEquip?.(next); audio?.play('catch');
    $('boEquip').textContent = 'Wearing'; $('boEquip').hidden = false;
  });
  $('boNext').addEventListener('click', () => { if (w.boxes[0]) openFlow(w.boxes[0].id); });
  $('boDone').addEventListener('click', closeOpen);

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
  $('wInv').addEventListener('click', () => showInventory('boxes'));
  for (const t of document.querySelectorAll('#inventory .ctab')) t.addEventListener('click', () => showTab(t.dataset.itab));
  // read the save first, so a purchase in another open tab is never spent twice
  $('invBuy').addEventListener('click', () => { w = loadWallet(storage); if (buyBox(w)) { saveWallet(w, storage); audio?.play('catch'); } refresh(); paintBoxes(); });
  $('invTest').addEventListener('click', () => {
    w = loadWallet(storage);
    const day = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < 5; i++) w.boxes.push({ id: `test-${Date.now()}-${i}`, kind: i === 4 ? 'gilded' : 'ink', got: day, opened: false });
    saveWallet(w, storage); refresh(); paintBoxes();
  });
  $('invClose').addEventListener('click', () => { $('inventory').classList.remove('show'); onClose?.(); });
  refresh();
  return {
    /** on the menu: keep the wallet current, and offer today's reward the first time the menu opens that day */
    menuOpened() { reload(); if (canClaim(w) && !offered) { offered = true; showDaily(); } },
    get wallet() { return w; },
    /** what this player may wear */
    canWear,
  };
}
