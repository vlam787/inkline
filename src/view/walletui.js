// The wallet in the menu's top right (stars, coins, the inventory), the daily reward card, and the Inventory:
// a Boxes tab (open, buy, each box's odds and pity) and a Collection tab (everything there is to find; click
// what you own to wear it). Opening a box plays a reveal in the game's own paper and ink.
import { isTesterOn } from '../tester.js';
import { DAILY, loadWallet, saveWallet, canClaim, claimDaily, streakDay, BOX_PRICE, buyBox, GILDED_PRICE, buyGilded } from '../rewards.js';
import { BOX_ODDS, BOX_NAMES, PITY, openBox, openAll, batchTier, revealOrder, kindOf } from '../boxes.js';
import { EARLY_GIFT, DAY_GIFT, markEarly, giftReady, collectGift, dayGiftReady, collectDayGift } from '../gift.js';
import { unpaidGoals, payGoals, goalsFor } from '../goals.js';
import { earnRun, earnCadence, earnSurvive, DAY_CAP } from '../earn.js';
import { SHOP_PRICE, todaysShop, buyFromShop, rerollShop, rerollPrice } from '../dailyshop.js';
import { LOOK, saveTheme } from '../theme.js';
import { unlockPrice, unlockWithStars } from '../unlock.js';
import { teasePlan } from '../tease.js';
import { SLOTS, SHOWN_ITEMS as ITEMS, HIDDEN_SLOTS, MASTERY, MYTHIC, itemById, loadOwned, saveOwned, ALL_IDS, loadCosmetics, saveCosmetics, equip } from '../cosmetics.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const STAR = '\u2605', COIN = '\u25cf';
const rewardText = r => [r.coins && `${COIN} ${r.coins}`, r.stars && `${STAR} ${r.stars}`, r.boxes && `${r.boxes} loot box`].filter(Boolean).join(' + ');
const TIER_NAME = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mastery: 'Mastery', mythic: 'Mythic' };
const oddsText = kind => Object.entries(BOX_ODDS[kind]).map(([t, p]) => `${TIER_NAME[t]} ${p}%`).join(' \u00b7 ');
const wait = ms => new Promise(r => setTimeout(r, ms));

/** tester mode (localhost, or unlocked with the tester link: see tester.js): everything can be worn, and test boxes can be added */
export const isTester = () => isTesterOn();

export function createWalletUI({ storage, audio, board, onOpen, onClose, onEquip, onTheme }) {
  // a world theme is worn by switching to it (onTheme: the game reloads into it), not kept in the loadout
  const wearTheme = id => { saveTheme(id, storage); audio?.play('catch'); onTheme?.(id); };
  let w = loadWallet(storage), offered = false, owned = loadOwned(storage);
  const tester = isTester();
  // decide once, on this browser's first load of the gift version, whether it played before (see gift.js)
  if (typeof w.early !== 'boolean') { markEarly(w, storage); saveWallet(w, storage); }
  const myName = () => { try { return storage?.getItem('inkline.name') || ''; } catch { return ''; } };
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
    if (id === 'coll') paintCollection(); else if (id === 'shop') paintShop(); else paintBoxes();
  }
  // the shop: what's on the shelf, with its price, its odds and a buy button
  const TIER_HEX_S = { common: '#7d7a73', rare: '#2f7be0', epic: '#8a3cf0', legendary: '#e6a800' };
  const SHOP = [
    { kind: 'ink', blurb: 'The everyday box. Anything can come out of it, from a Common to a Legendary.', price: BOX_PRICE, cur: 'coins', buy: buyBox },
    { kind: 'gilded', blurb: 'No Commons, and five times the Legendary chance. Bought with stars.', price: GILDED_PRICE, cur: 'stars', buy: buyGilded },
  ];
  let shopMsg = '';
  // today's four items: tier, what it is, price, and Buy (then Wear once it's yours)
  function paintDaily() {
    const S = todaysShop(w, owned); saveWallet(w, storage);
    const row = $('shDaily'); row.replaceChildren();
    const L = loadCosmetics(storage);
    S.items.forEach((id, k) => {
      const it = id && itemById(id);
      if (!it) { row.append(el('div', 'shDay empty', 'You own everything this slot could hold.')); return; }
      const mine = S.bought[k] || owned.has(id), price = SHOP_PRICE[it.tier];
      const c = el('div', `shDay ${it.tier}${mine ? ' bought' : ''}`); c.style.setProperty('--tc', TIER_HEX_S[it.tier]); c.dataset.item = id;
      c.append(el('span', 'shTier', TIER_NAME[it.tier]), el('b', null, it.name), el('span', 'shSlot', SLOTS[it.slot].name), el('p', null, it.look));
      if (mine) {
        const on = L[it.slot] === id, wear = el('button', null, on ? 'Wearing' : 'Wear'); wear.disabled = on;
        wear.addEventListener('click', () => { const next = equip(loadCosmetics(storage), id); saveCosmetics(next, storage); onEquip?.(next); audio?.play('catch'); paintDaily(); });
        c.append(el('span', 'shPrice', S.bought[k] ? 'Bought' : 'Already yours'), wear);
      } else {
        const buy = el('button', 'primary', 'Buy'); buy.disabled = w.coins < price;
        buy.addEventListener('click', () => {
          w = loadWallet(storage); owned = loadOwned(storage);
          if (!buyFromShop(w, owned, k)) { paintShop(); return; }
          saveWallet(w, storage); saveOwned(owned, storage); audio?.play('catch'); audio?.play('woodKnock'); refresh(); paintShop();
        });
        c.append(el('span', 'shPrice', `${COIN} ${price.toLocaleString()}`), buy);
        if (buy.disabled) c.append(el('span', 'shNeed', `${(price - w.coins).toLocaleString()} more coins needed`));
      }
      row.append(c);
    });
    const cost = rerollPrice(w), rb = $('shReroll');
    rb.textContent = cost === null ? 'No rerolls left' : cost === 0 ? 'Reroll (free)' : `Reroll ${COIN} ${cost}`;
    rb.disabled = cost === null || w.coins < cost;
    $('shRerollNote').textContent = cost === null ? 'Rerolls come back at midnight.' : `${cost === 0 ? 2 : 1} of 2 left today. A reroll draws all four again, bought or not.`;
  }
  $('shReroll').addEventListener('click', () => {
    w = loadWallet(storage); owned = loadOwned(storage);
    if (!rerollShop(w, owned)) { paintShop(); return; }
    saveWallet(w, storage); audio?.play('woodTap'); refresh(); paintShop();
  });
  function paintShop() {
    paintDaily();
    $('shCoins').textContent = $('invCoins').textContent = w.coins.toLocaleString(); $('shStars').textContent = $('invStars').textContent = w.stars.toLocaleString();
    const shelf = $('shShelf'); shelf.replaceChildren();
    for (const P of SHOP) {
      const it = el('div', `shItem${P.price ? '' : ' sold'}`);
      const stage = el('div', 'shStage'), crate = el('div', `bx3 ${P.kind}`), c = el('div', 'bxCrate');
      for (const f of ['front', 'back', 'right', 'left', 'bottom']) c.append(el('div', `bxFace f-${f}`));
      const lid = el('div', 'bxLid'), top = el('div', 'bxFace f-top'); top.append(el('div', 'cross'), el('div', 'bxSeal', P.kind === 'gilded' ? 'G' : 'I'));
      lid.append(top); c.append(lid); crate.append(c); stage.append(crate);
      it.append(el('span', `shTag${P.price ? '' : ' no'}${P.cur === 'stars' ? ' star' : ''}`, P.price ? `${P.cur === 'stars' ? STAR : COIN} ${P.price.toLocaleString()}` : 'Not for sale'), stage, el('h4', null, BOX_NAMES[P.kind]), el('p', null, P.blurb));
      const bar = el('div', 'shOdds'), O = BOX_ODDS[P.kind];
      for (const [t, p] of Object.entries(O)) if (p > 0) { const seg = el('i'); seg.style.width = `${p}%`; seg.style.background = TIER_HEX_S[t]; seg.title = `${TIER_NAME[t]} ${p}%`; bar.append(seg); }
      it.append(bar, el('span', 'shOddsKey', oddsText(P.kind)));
      if (P.price) {
        const buy = el('button', 'primary shBuy', 'Buy'); buy.disabled = w[P.cur] < P.price;
        buy.addEventListener('click', () => {
          w = loadWallet(storage);
          if (!P.buy(w)) { paintShop(); return; }
          saveWallet(w, storage); audio?.play('catch'); audio?.play('woodKnock'); refresh();
          crate.classList.remove('shaking'); void crate.offsetWidth; crate.classList.add('shaking');
          shopMsg = P.kind; paintShop();
        });
        it.append(buy);
        if (buy.disabled) { const n = P.price - w[P.cur]; it.append(el('span', 'shNeed', `${n.toLocaleString()} more ${P.cur === 'stars' ? (n === 1 ? 'star' : 'stars') : 'coins'} needed`)); }
      }
      shelf.append(it);
    }
    const msg = $('shMsg'); msg.replaceChildren();
    if (BOX_NAMES[shopMsg]) {
      msg.append(`${shopMsg === 'gilded' ? 'A' : 'An'} ${BOX_NAMES[shopMsg]} is yours (${w.boxes.filter(b => !b.opened).length} waiting).`);
      const go = el('button', null, 'Open it'); go.addEventListener('click', () => { shopMsg = ''; const b = w.boxes[w.boxes.length - 1]; if (b) openFlow(b.id); }); msg.append(go);
    }
    const p = w.pity || { epic: 0, legendary: 0 };
    $('shPity').textContent = `Bad luck has a floor: an Epic or better within ${PITY.epic - p.epic} more boxes, and a Legendary within ${PITY.legendary - p.legendary}. Something you already have turns into coins.`;
  }
  function paintBoxes() {
    $('invStars').textContent = w.stars.toLocaleString(); $('invCoins').textContent = w.coins.toLocaleString();
    $('invTest').hidden = !tester;
    const box = $('invBoxes'); box.replaceChildren();
    for (const k of ['ink', 'gilded']) {   // one button per kind: Gilded Boxes open only when you choose
      const n = w.boxes.filter(b => kindOf(b) === k).length, btn = $(k === 'ink' ? 'invOpenInk' : 'invOpenGilded');
      btn.hidden = n < 2; btn.textContent = `Open all ${BOX_NAMES[k]}es (${n})`;
    }
    $('invTestStars').hidden = $('invTestCoins').hidden = !tester;
    if (!w.boxes.length) box.append(el('p', 'note', 'No loot boxes yet. Day 7 of the daily rewards has one, or buy one in the shop.'));
    for (const b of w.boxes) {
      const kind = BOX_ODDS[b.kind] ? b.kind : 'ink';
      const t = el('div', `invBox ${kind}`);
      const art = el('div', 'boxArt'); art.append(el('i', 'lid'), el('i', 'band'));
      const open = el('button', 'primary', 'Open'); open.addEventListener('click', () => openFlow(b.id));
      t.append(art, el('b', null, BOX_NAMES[kind]), el('span', 'note', `from ${b.got}`), open);
      box.append(t);
    }
  }
  let unlockAsk = null;   // the locked card waiting for its second click
  function paintCollection() {
    const L = loadCosmetics(storage), list = $('coll'); list.replaceChildren();
    const have = [...ITEMS, ...MASTERY].filter(i => owned.has(i.id)).length;
    $('collCount').textContent = `${have}/${ITEMS.length + MASTERY.length}`;
    $('collNote').textContent = tester ? 'Tester: everything can be worn on this computer.' : `Click something you own to wear it; click it again to take it off. Stars unlock what you haven't found: any Epic for ${STAR} 10, any Legendary for ${STAR} 25 (world themes come only from boxes) (you have ${STAR} ${w.stars}).`;
    const worn = it => it.slot === 'theme' ? LOOK.id === it.theme : it.slot === 'mastery' ? L.mastery[it.weapon] === it.id : L[it.slot] === it.id;
    const card = it => {
      const ok = canWear(it.id), on = worn(it), price = ok ? null : unlockPrice(it.id, owned);
      if (price !== null) return unlockCard(it, price);
      const c = el('button', `collItem ${it.tier}${ok ? '' : ' locked'}${on ? ' on' : ''}`); c.type = 'button'; c.dataset.item = it.id;
      c.append(el('span', 'collTier', TIER_NAME[it.tier]), el('b', null, it.name), el('span', 'collLook', it.look));
      if (it.slot === 'mastery' && !owned.has(it.id)) c.append(el('span', 'collHow', `Earn it: Ace 12 stages holding it, and ${it.feat}`));
      else if (!owned.has(it.id)) c.append(el('span', 'collHow', tester ? 'Not found yet (a tester can still wear it)' : it.slot === 'theme' ? 'Found in boxes' : 'Found in boxes and the shop'));
      if (on) c.append(el('span', 'collOn', 'Wearing'));
      c.disabled = !ok;
      c.addEventListener('click', () => {
        if (it.slot === 'theme') { wearTheme(worn(it) ? 'classic' : it.theme); return; }   // taking a theme off goes back to Theme 1
        let next = loadCosmetics(storage);
        const key = it.slot === 'mastery' ? it.weapon : it.slot;
        next = worn(it) ? equip(next, key, null) : equip(next, it.id);
        saveCosmetics(next, storage); onEquip?.(next); audio?.play('catch'); paintCollection();
      });
      return c;
    };
    // an Epic or Legendary you haven't found: unlock it with stars. The first click asks, the second spends
    const unlockCard = (it, price) => {
      const asking = unlockAsk === it.id, short = price - w.stars;
      const c = el('button', `collItem ${it.tier} locked buyable${asking ? ' asking' : ''}`); c.type = 'button'; c.dataset.item = it.id;
      c.append(el('span', 'collTier', TIER_NAME[it.tier]), el('b', null, it.name), el('span', 'collLook', it.look));
      c.append(el('span', 'collHow', short > 0 ? `Found in boxes, or unlock for ${STAR} ${price} (${short} more ${short === 1 ? 'star' : 'stars'} needed)`
        : asking ? `Click again to spend ${STAR} ${price} and unlock it` : `Found in boxes, or click to unlock for ${STAR} ${price}`));
      c.append(el('span', 'collPrice', `${STAR} ${price}`));
      c.disabled = short > 0;
      c.addEventListener('click', () => {
        if (!asking) { unlockAsk = it.id; audio?.play('woodTap'); paintCollection(); return; }
        w = loadWallet(storage); owned = loadOwned(storage); unlockAsk = null;
        if (unlockWithStars(w, owned, it.id)) { saveWallet(w, storage); saveOwned(owned, storage); audio?.play('catch'); audio?.play('woodKnock'); refresh(); }
        paintCollection();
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
    for (const [slot, s] of Object.entries(SLOTS)) if (!HIDDEN_SLOTS.includes(slot)) group(s.name, ITEMS.filter(i => i.slot === slot).sort((a, b) => order(a) - order(b)));
    group('Mastery finishes', MASTERY);
  }
  const order = it => ['legendary', 'epic', 'rare', 'common'].indexOf(it.tier);
  function showInventory(which = tab) {
    reload(); unlockAsk = null;
    $('inventory').classList.add('show'); onOpen?.();
    showTab(which);
  }

  // ---------- opening a box: the 3D crate shakes, the seal cracks, the lid flies off in a splash of ink, and the
  // item's card rises out and flips over ----------
  const TIER_HEX = { common: '#7d7a73', rare: '#2f7be0', epic: '#8a3cf0', legendary: '#e6a800', mythic: '#d4a531' };
  const fxCanvas = $('bxFx'), fx = fxCanvas.getContext('2d');
  let drops = [], fxRaf = 0;
  function splash(color, n = 70, power = 1, x0 = null, y0 = null) {   // from the crate, or from x0, y0 on screen
    const r = $('bx3').getBoundingClientRect(), x = x0 ?? r.left + r.width / 2, y = y0 ?? r.top + r.height / 2 - 20;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (3 + Math.random() * 9) * power;
      drops.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, r: 3 + Math.random() * 9, c: Math.random() < 0.6 ? '#0d0c0b' : color, life: 1, drip: Math.random() < 0.3 });
    }
    if (!fxRaf) fxRaf = requestAnimationFrame(tickFx);
  }
  function tickFx() {
    const W = innerWidth, H = innerHeight, k = devicePixelRatio || 1;
    if (fxCanvas.width !== Math.round(W * k)) { fxCanvas.width = Math.round(W * k); fxCanvas.height = Math.round(H * k); }
    fx.setTransform(k, 0, 0, k, 0, 0); fx.clearRect(0, 0, W, H);
    for (const p of drops) {
      p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.35; p.x += p.vx; p.y += p.vy; p.life -= 0.012;
      fx.globalAlpha = Math.max(0, p.life); fx.fillStyle = p.c;
      fx.beginPath(); fx.ellipse(p.x, p.y, p.r, p.drip ? p.r * 1.8 : p.r, Math.atan2(p.vy, p.vx), 0, Math.PI * 2); fx.fill();
    }
    fx.globalAlpha = 1; drops = drops.filter(p => p.life > 0);
    fxRaf = drops.length ? requestAnimationFrame(tickFx) : 0;
    if (!fxRaf) fx.clearRect(0, 0, W, H);
  }
  let busy = false, lastItem = null;
  const restart = (e, ...cls) => { e.classList.remove(...cls); void e.offsetWidth; };
  let lastKind = 'ink';
  async function openFlow(boxId) {
    if (busy) return;
    reload();
    const r = openBox(w, owned, boxId);
    if (!r) { paintBoxes(); return; }
    saveWallet(w, storage); saveOwned(owned, storage); refresh();   // saved before the show, so closing early loses nothing
    busy = true; lastItem = r.item;
    const ov = $('boxOpen'), crate = $('bx3'), glow = $('bxGlow'), rv = $('bxReveal'), card = $('bxCard'), front = $('boCard'), msg = $('boMsg'), btns = $('boBtns');
    const col = TIER_HEX[r.tier];
    await shakeCrate(r.kind, r.tier);
    fillCard(front, itemById(r.item), r.tier, r);
    rv.classList.add('up');
    await wait(r.tier === 'common' ? 450 : 750);
    card.classList.add('flip'); audio?.play('spinWhoosh');
    if (r.tier !== 'common') setTimeout(() => splash(col, 40, 0.7), 300);
    await wait(500);
    msg.textContent = r.dupe ? `Already yours: +${COIN} ${r.coins} coins` : (r.pitied ? 'New! (your bad-luck floor kicked in)' : 'New!');
    if (r.mythic) { await wait(1300); await revealMythic(r.mythic); }
    $('boEquip').hidden = false; $('boEquip').textContent = 'Wear it';
    lastKind = r.kind; const more = w.boxes.filter(b => kindOf(b) === r.kind).length;   // "Open next" stays with the same kind
    $('boNext').hidden = !more; $('boNext').textContent = `Open next ${BOX_NAMES[r.kind]} (${more})`;
    btns.hidden = false; busy = false;
    $('boEquip').focus();
  }
  /** the crate shakes three times, harder each time, the last leaking tier's colour; then it cracks, bursts and goes.
   *  Sometimes it teases (tease.js): the glow lies low or high and then turns, or stays dark until it bursts. The item
   *  was already rolled and saved, so this is only the show. A tester can force one: inklineTease = 'up' | 'down' | 'dark'. */
  async function shakeCrate(kind, tier) {
    let plan = teasePlan(tier);
    const force = tester && globalThis.inklineTease;
    if (force) for (let i = 0; i < 200 && plan.kind !== force; i++) plan = teasePlan(tier);
    const ov = $('boxOpen'), crate = $('bx3'), glow = $('bxGlow'), rv = $('bxReveal'), card = $('bxCard'), col = TIER_HEX[tier], gilded = kind === 'gilded';
    ov.className = `overlay show ${kind} t-${tier}`;
    crate.className = `bx3 ${kind}`; $('bxSeal').classList.remove('crack'); $('bxSeal').textContent = gilded ? 'G' : 'I';
    $('bxBackTxt').textContent = gilded ? 'GILDED' : 'INK';
    glow.style.opacity = 0; rv.classList.remove('up'); card.classList.remove('flip'); $('boCard').replaceChildren(); delete $('boCard').dataset.item; $('boMsg').textContent = ''; $('boBtns').hidden = true;
    const grid = $('bxBatch'); grid.hidden = true; grid.replaceChildren();
    const setGlow = (g, a) => { if (!g) { glow.style.opacity = 0; return; } glow.style.setProperty('--glow', g === 'white' ? '#ffffff' : TIER_HEX[g]); glow.style.opacity = a ?? (g === 'white' ? 0.4 : 0.85); };
    for (const k of [1, 2, 3]) {
      restart(crate, 'shake1', 'shake2', 'shake3'); crate.classList.add(`shake${k}`);
      setGlow(plan.shakes[k - 1]);
      audio?.play(k < 3 ? 'woodTap' : 'woodKnock');
      await wait(k === 1 ? 480 : k === 2 ? 580 : 820);
    }
    if (plan.kind === 'up') {        // it was holding back: one more, harder shake, and the real colour floods out
      await wait(200);
      restart(crate, 'shake1', 'shake2', 'shake3'); crate.classList.add('shake3');
      setGlow(tier, 1); audio?.play('woodKnock'); audio?.play('shing');
      await wait(700);
    } else if (plan.kind === 'down') {   // the bright glow sputters and dies back to what it really is
      await wait(260);
      for (const g of [tier, plan.shakes[2], tier, plan.shakes[2]]) { setGlow(g, 0.6); await wait(90); }
      setGlow(tier, 0.55); audio?.play('woodTap');
      await wait(480);
    }
    $('bxSeal').classList.add('crack'); audio?.play('crack'); await wait(160);
    crate.classList.add('bxPop');
    splash(col, tier === 'legendary' ? 140 : tier === 'epic' ? 100 : 70, tier === 'legendary' ? 1.4 : 1);
    if (tier === 'legendary' || tier === 'epic') { ov.classList.add('lit'); audio?.bell?.(); } else audio?.play('shing');
    if (tier === 'legendary') audio?.play('heavyClang');
    await wait(380);
    crate.classList.add('gone');
  }

  /** a Mythic hiding in a box: the card drops away and the Mythic rises in its place */
  async function revealMythic(id) {
    const ov = $('boxOpen'), rv = $('bxReveal'), card = $('bxCard'), msg = $('boMsg');
    msg.textContent = '';
    rv.classList.remove('up'); card.classList.remove('flip');
    ov.classList.add('mythicIn'); $('bxGlow').style.opacity = 0;
    await wait(900);
    audio?.mythic?.(id, 'finish');
    ov.classList.add('mythic'); lastItem = id; $('bxBackTxt').textContent = '?';
    fillCard($('boCard'), itemById(id), 'mythic', { dupe: false });
    restart(rv, 'up'); rv.classList.add('up');
    await wait(900);
    card.classList.add('flip'); splash(TIER_HEX.mythic, 120, 1.3);
    await wait(500);
    msg.textContent = 'Something else was hiding in the box.';
  }

  // ---------- opening every box at once: one crate glowing in the best tier inside, then a card for each box,
  // flipped one by one from the lowest tier up, so the best comes last; a click or key flips the rest at once ----------
  async function openAllFlow(kind) {
    if (busy) return;
    reload();
    if (w.boxes.filter(b => kindOf(b) === kind).length < 2) { paintBoxes(); return; }
    const rs = openAll(w, owned, Math.random, kind);
    if (!rs.length) { paintBoxes(); return; }
    saveWallet(w, storage); saveOwned(owned, storage); refresh();   // saved before the show, so closing early loses nothing
    busy = true; lastItem = null;
    const tier = batchTier(rs);
    await shakeCrate(kind, tier);
    const grid = $('bxBatch'), order = revealOrder(rs), cards = [];
    grid.className = `bxBatch${order.length > 12 ? ' many' : ''}`; grid.hidden = false;
    order.forEach((r, i) => {
      const m = el('div', 'bxMini'), c = el('div', 'bxCard'), back = el('div', 'bxSide bxBack'), face = el('div', 'bxSide boCard');
      back.append(el('span', null, r.kind === 'gilded' ? 'G' : 'I'));
      const it = itemById(r.item);
      face.append(el('span', 'collTier', TIER_NAME[r.tier]), el('b', 'boName', it.name), el('span', 'boSlot', SLOTS[it.slot]?.name || ''));
      face.append(r.dupe ? el('span', 'boDupe', `+${r.coins} ${COIN}`) : el('span', 'boNew', 'NEW'));
      face.dataset.tier = r.tier;
      c.append(back, face); m.append(c); m.style.animationDelay = `${i * 40}ms`;
      grid.append(m); cards.push([c, r]);
    });
    let fast = false;
    const skip = () => { fast = true; };
    $('boxOpen').addEventListener('pointerdown', skip); addEventListener('keydown', skip);
    await wait(500 + order.length * 40);
    for (const [c, r] of cards) {
      c.classList.add('flip'); c.querySelector('.boCard').dataset.item = r.item;   // its hover card only once it shows
      if (fast) continue;
      audio?.play(r.tier === 'common' ? 'woodTap' : 'spinWhoosh');
      if (r.tier !== 'common') { const b = c.getBoundingClientRect(); splash(TIER_HEX[r.tier], r.tier === 'legendary' ? 60 : 25, 0.6, b.left + b.width / 2, b.top + b.height / 2); }
      if (r.tier === 'legendary') audio?.play('heavyClang');
      await wait(r.tier === 'common' ? 260 : r.tier === 'rare' ? 380 : 620);
    }
    $('boxOpen').removeEventListener('pointerdown', skip); removeEventListener('keydown', skip);
    const fresh = rs.filter(r => !r.dupe).length, dupes = rs.length - fresh, coins = rs.reduce((n, r) => n + r.coins, 0);
    const sum = `${rs.length} boxes: ${fresh} new` + (dupes ? `, ${dupes} already yours (+${COIN} ${coins.toLocaleString()} coins)` : '');
    $('boMsg').textContent = sum;
    for (const r of rs.filter(x => x.mythic)) {
      await wait(1400);
      grid.hidden = true;
      await revealMythic(r.mythic);
    }
    $('boEquip').hidden = !lastItem; $('boEquip').textContent = 'Wear it';
    $('boNext').hidden = true;   // after a batch, the Inventory is where you pick what to open next
    $('boBtns').hidden = false; busy = false;
    $('boDone').focus();
  }

  function fillCard(card, it, tier, r = {}) {
    card.replaceChildren(el('span', 'collTier', TIER_NAME[tier]), el('b', 'boName', it.name), el('span', 'boSlot', it.slot === 'mythic' ? 'A whole matching set: finish, kill burst, speed trail and title' : SLOTS[it.slot]?.name || ''), el('p', 'boLook', it.look));
    if (r.dupe) card.append(el('span', 'boDupe', `DUPLICATE \u00b7 +${r.coins} ${COIN}`)); else card.append(el('span', 'boNew', 'NEW'));
    card.dataset.tier = tier; card.dataset.item = it.id;
  }
  // ---------- the note of coins a run paid, over its results ----------
  const WHAT = { run: 'run', best: 'new best', song: 'song', time: 'time survived' };
  let noteT = 0;
  function coinNote(r) {
    const n = $('coinNote'); clearTimeout(noteT);
    const parts = r.parts.length > 1 ? ` (${r.parts.map(p => `${WHAT[p.what]} ${p.coins}`).join(', ')})` : '';
    n.replaceChildren(
      el('b', null, r.coins ? `${COIN} +${r.coins} coin${r.coins === 1 ? '' : 's'}${parts}` : `${COIN} no coins this time`),
      el('span', null, r.left <= 0 ? ' \u00b7 The Ink Well is dry: coins from play start again at midnight' : ` \u00b7 ${r.left} left in today's Ink Well`));
    if (!r.coins && r.left > 0) n.lastChild.textContent = ' \u00b7 repeats of the same course or song pay less each day';
    n.classList.add('show'); audio && r.coins && audio.play('catch');
    noteT = setTimeout(() => n.classList.remove('show'), 6000);
  }
  void DAY_CAP;

  // ---------- the Welcome back card: stars for goals met (an Ace, an S rank) and the early players' gift ----------
  // shown when the menu opens and something is waiting; "Later" hides what it showed until the next visit
  const later = new Set();
  let pending = { goals: [], gift: false, day: false };
  async function whatsWaiting() {
    reload();
    const goals = unpaidGoals(w, storage).filter(g => !later.has(g.id));
    let gift = false;
    if (!later.has(EARLY_GIFT.id)) { try { gift = await giftReady(w, { board, name: myName() }); } catch { /* offline */ } }
    const day = !later.has(DAY_GIFT.id) && dayGiftReady(w);
    return { goals, gift, day };
  }
  function showWelcome(p) {
    pending = p;
    const first = !(w.paid || []).length;
    const stars = p.goals.reduce((n, g) => n + (g.stars || 0), 0), coins = p.goals.reduce((n, g) => n + (g.coins || 0), 0);
    $('welTitle').textContent = p.gift || first ? 'Welcome back' : p.day && !p.goals.length ? 'A gift for you' : 'Rewards earned';
    const got = [stars && `${STAR} ${stars}`, coins && `${COIN} ${coins.toLocaleString()}`].filter(Boolean).join(' and ');
    $('welIntro').textContent = p.goals.length
      ? `${first ? 'Stars and coins have arrived. Every Ace and S rank pays a star, and every first clear and medal pays coins, including the ones you already have. ' : ''}You've earned ${got} for:`
      : '';
    const list = $('welList'); list.replaceChildren();
    // one line per stage for its coins: a first clear and the medal steps reached, under the best medal's name
    const rows = [], byStage = new Map();
    for (const g of p.goals) {
      if (g.stars) { rows.push({ stars: g.stars, coins: 0, label: g.label }); continue; }
      const st = g.stage || (g.id.startsWith('clear:') ? g.id.slice(6) : null);
      if (!st) { rows.push({ stars: 0, coins: g.coins, label: g.label }); continue; }
      let r = byStage.get(st); if (!r) { r = { stars: 0, coins: 0, label: g.label, rank: -1 }; byStage.set(st, r); rows.push(r); }
      r.coins += g.coins;
      const rank = g.medal ? ['bronze', 'silver', 'gold', 'ace'].indexOf(g.medal) : -1;
      if (rank > r.rank) { r.rank = rank; r.label = g.label; }
    }
    const sorted = rows.sort((a, b) => b.stars - a.stars || b.coins - a.coins), show = sorted.slice(0, 8);
    for (const g of show) list.append(el('li', null, g.stars ? `${STAR} ${g.label}` : `${COIN} ${g.coins}  ${g.label}`));
    if (rows.length > show.length) list.append(el('li', 'more', `and ${rows.length - show.length} more`));
    $('welGift').hidden = !p.gift; $('welDay').hidden = !p.day;
    $('welMsg').textContent = ''; $('welTake').hidden = false; $('welTake').disabled = false; $('welOpen').hidden = true; $('welClose').textContent = 'Later';
    $('welcome').classList.add('show'); onOpen?.();
  }
  $('welTake').addEventListener('click', async () => {
    $('welTake').disabled = true; $('welMsg').textContent = 'Collecting\u2026';
    w = loadWallet(storage);
    const ctx = { board, name: myName(), local: tester }, said = [];
    let offline = false, boxes = 0;
    if (pending.goals.length) {
      const goals = unpaidGoals(w, storage).filter(g => pending.goals.some(x => x.id === g.id));
      const r = await payGoals(w, goals, ctx);
      if (!r.ok) offline = true;
      else {
        const gone = goals.length - r.paid.length;
        const added = [r.stars && `${STAR} ${r.stars} star${r.stars === 1 ? '' : 's'}`, r.coins && `${COIN} ${r.coins.toLocaleString()} coins`].filter(Boolean).join(' and ');
        if (added) said.push(`${added} added.`);
        if (gone) said.push(added ? `${gone} ${gone === 1 ? 'was' : 'were'} already collected on another device.` : 'These were already collected on another device.');
      }
    }
    if (pending.gift) {
      const r = await collectGift(w, ctx);
      if (r.ok) { boxes = r.boxes; said.push(`${r.boxes} Gilded Boxes are in your Inventory.`); }
      else if (r.reason === 'taken' || r.reason === 'paid') said.push('The Gilded Boxes were already collected on another device.');
      else offline = true;
    }
    if (pending.day) {
      const r = await collectDayGift(w, ctx);
      if (r.ok) { boxes += r.boxes; said.push(`${r.boxes} Ink Boxes are in your Inventory.`); }
      else if (r.reason === 'taken' || r.reason === 'paid') said.push('The 5 Ink Boxes were already collected on another device.');
      else if (r.reason === 'over') said.push('Sorry, the gift ran out at the end of the day.');
      else offline = true;
    }
    saveWallet(w, storage); refresh();
    if (offline) said.push("Couldn't reach the server for some of it, so that part wasn't given yet. It'll ask again next time you open the game.");
    $('welMsg').textContent = said.join(' ');
    if (said.length && !offline) audio?.bell?.();
    $('welTake').hidden = !offline; $('welTake').disabled = false;
    $('welOpen').hidden = !boxes; $('welClose').textContent = 'Close';
  });
  const closeWelcome = () => {
    if ($('welClose').textContent === 'Later') { for (const g of pending.goals) later.add(g.id); if (pending.gift) later.add(EARLY_GIFT.id); if (pending.day) later.add(DAY_GIFT.id); }
    $('welcome').classList.remove('show');
    if (canClaim(w) && !offered) { offered = true; showDaily(); } else onClose?.();
  };
  $('welClose').addEventListener('click', closeWelcome);
  $('welOpen').addEventListener('click', () => { $('welcome').classList.remove('show'); showInventory('boxes'); });

  const closeOpen = () => { $('boxOpen').className = 'overlay'; showInventory('boxes'); };
  $('boEquip').addEventListener('click', () => {
    const it = itemById(lastItem); if (!it) return;
    if (it.slot === 'theme') { wearTheme(it.theme); return; }
    const next = equip(loadCosmetics(storage), it.id); saveCosmetics(next, storage); onEquip?.(next); audio?.play('catch');
    $('boEquip').textContent = 'Wearing'; $('boEquip').hidden = false;
  });
  $('boNext').addEventListener('click', () => { const b = w.boxes.find(x => kindOf(x) === lastKind); if (b) openFlow(b.id); });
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
  $('invToShop').addEventListener('click', () => showTab('shop'));
  $('wShop').addEventListener('click', () => { shopMsg = ''; showInventory('shop'); });
  $('invOpenInk').addEventListener('click', () => openAllFlow('ink'));
  $('invOpenGilded').addEventListener('click', () => openAllFlow('gilded'));
  // a tester's computer: top up the wallet to try the shop
  const topUp = (k, n) => { w = loadWallet(storage); w[k] = (w[k] | 0) + n; saveWallet(w, storage); refresh(); paintBoxes(); };
  $('invTestStars').addEventListener('click', () => { if (tester) topUp('stars', 10); });
  $('invTestCoins').addEventListener('click', () => { if (tester) topUp('coins', 1000); });
  $('invTest').addEventListener('click', () => {
    w = loadWallet(storage);
    const day = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < 5; i++) w.boxes.push({ id: `test-${Date.now()}-${i}`, kind: i === 4 ? 'gilded' : 'ink', got: day, opened: false });
    saveWallet(w, storage); refresh(); paintBoxes();
  });
  $('invClose').addEventListener('click', () => { $('inventory').classList.remove('show'); onClose?.(); });
  // Escape backs out: a finished box opening back to the Inventory, the Inventory or the rewards card closes
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const on = id => $(id).classList.contains('show');
    if (on('boxOpen')) { if (!busy) closeOpen(); }
    else if (on('inventory')) $('invClose').click();
    else if (on('welcome')) $('welClose').click();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  refresh();
  return {
    /** on the menu: keep the wallet current, and offer today's reward the first time the menu opens that day */
    async menuOpened() {
      reload();
      if (!$('welcome').classList.contains('show')) {
        const p = await whatsWaiting();
        if ((p.goals.length || p.gift || p.day) && $('menu').classList.contains('show')) { showWelcome(p); return; }
      }
      if (canClaim(w) && !offered) { offered = true; showDaily(); }
    },
    get wallet() { return w; },
    /** what this player may wear */
    canWear,
    /**
     * pay coins for play: kind 'run' | 'song' | 'survive' with that earner's details (earn.js). Saves at once and
     * shows a note of what it paid on the results screen; returns the earner's result.
     */
    /**
     * pay a stage's or puzzle's one-time rewards (first clear, medals, its Ace star, a puzzle clear) as soon as the
     * results show, instead of waiting for the menu's rewards card; adds a line to the coin note
     */
    async collectFor(levelId) {
      w = loadWallet(storage);
      const goals = goalsFor(unpaidGoals(w, storage), levelId);
      if (!goals.length) return null;
      let r;
      try { r = await payGoals(w, goals, { board, name: myName(), local: tester }); } catch { return null; }
      if (!r.ok) return null;   // offline: the menu's rewards card asks again later
      saveWallet(w, storage); refresh();
      const got = [r.coins && `${COIN} +${r.coins} coin${r.coins === 1 ? '' : 's'}`, r.stars && `${STAR} +${r.stars}`].filter(Boolean).join(' ');
      if (got) {
        const n = $('coinNote'), line = el('div', 'cnGoal');
        // one short line: "Puzzle cleared: X", or "first clear and Gold medal on X"
        const ids = r.paid.map(g => g.id), pc = r.paid.find(g => g.id.startsWith('pclear:'));
        const best = ['ace', 'gold', 'silver', 'bronze'].find(m => ids.some(id => id.endsWith(`:${m}`)));
        const level = (r.paid[0]?.label || '').replace(/^(First clear of |Ace on |(Bronze|Silver|Gold|Ace) on )/, '');
        const what = [ids.some(id => id.startsWith('clear:')) && 'first clear', best && `${best[0].toUpperCase()}${best.slice(1)} medal`].filter(Boolean).join(' and ');
        const names = pc ? pc.label : `${what ? `${what[0].toUpperCase()}${what.slice(1)}` : 'Ace star'} on ${level}`;
        line.append(el('b', null, got), el('span', null, ` · ${names}`));
        if (!n.classList.contains('show')) n.replaceChildren();
        n.append(line); clearTimeout(noteT); n.classList.add('show'); audio?.play('catch');
        noteT = setTimeout(() => n.classList.remove('show'), 7000);
      }
      return r;
    },
    earn(kind, args) {
      w = loadWallet(storage);
      const r = (kind === 'run' ? earnRun : kind === 'song' ? earnCadence : earnSurvive)(w, args);
      saveWallet(w, storage); refresh(); coinNote(r);
      return r;
    },
  };
}
