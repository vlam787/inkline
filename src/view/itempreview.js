// The item hover card: point at (or tab to) any item in a menu and a small card opens beside it with a live 3D
// view of what it does, drawn by the game's own code (the same finish materials, kill bursts, trails, ghost
// runner and gate styles), then its name, tier, where it shows and its description.
// Any element with data-item="<item id>" (or data-weapon="<weapon id>" on the Customise screen) gets one.
// One small renderer, made the first time a card opens; nothing renders while the card is closed.
// Touch screens (no hover) don't get the card.
import * as THREE from 'three';
import { buildWeapon, weaponMaterials } from './weapons3d.js';
import { finishMaterial, finishParts, tickFinishes } from './finishes.js';
import { tickInk } from './inkmat.js';
import { createItemFx } from './itemfx.js';
import { createGhostView } from './ghost.js';
import { createViewmodel } from './viewmodel.js';
import { addGateStyle } from './gatestyles.js';
import { titleEl } from './titles.js';
import { LOOK } from '../theme.js';
import { itemById, SLOTS, loadCosmetics, finishFor } from '../cosmetics.js';
import { WEAPONS, loadLoadout } from '../weapons.js';
import { previewKind, loopRun, gateRun } from '../previewplan.js';

const TIER = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mastery: 'Mastery', mythic: 'Mythic' };
const W = 340, H = 190, DELAY = 250;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const gone = t => !t.isConnected || !t.getClientRects().length;

export function createItemPreview({ storage }) {
  if (typeof matchMedia === 'function' && !matchMedia('(hover: hover)').matches) return { hide() {} };

  // ---------- the card ----------
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const card = el('div', 'itemTip'); card.hidden = true; card.setAttribute('aria-hidden', 'true');
  const view = el('div', 'itView'), canvas = el('canvas'), shot = el('img', 'itShot'), titleRow = el('div', 'itTitleRow');
  shot.alt = ''; view.append(canvas, shot, titleRow);
  const tier = el('span', 'itTier'), name = el('b', 'itName'), where = el('span', 'itWhere'), look = el('p', 'itLook');
  card.append(view, tier, name, where, look);
  document.body.append(card);

  // ---------- the 3D: one renderer, a close-up scene (weapons) and a world scene (everything else) ----------
  let renderer = null, close = null, world = null, show = null, raf = 0, t0 = 0, last = 0, fp = null;
  /** the first-person arms for a Mastery card: their own viewmodel, made the first time one is shown */
  const fpArms = () => { if (!fp) { fp = createViewmodel(); fp.camera.aspect = W / H; fp.camera.updateProjectionMatrix(); } return fp; };
  // the world the first-person arms and effects read: you, standing still a few steps from the dummy, facing it
  const fpWorld = { player: { body: { pos: { x: 0, y: 1.6, z: 2.6 }, vel: { x: 0, y: 0, z: -3 }, onGround: true }, dash: null, slamming: false, grapple: null }, state: 'menu', blocks: [], time: 0 };
  function setup() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return false; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false);
    // close-up: a weapon stood up, turning
    const cs = new THREE.Scene(), cc = new THREE.PerspectiveCamera(30, W / H, 0.05, 20); cc.position.set(0, 0, 2.1);
    const holder = new THREE.Group(); cs.add(holder);
    close = { scene: cs, camera: cc, holder, M: weaponMaterials() };
    // the world: a patch of floor in the theme's colours, a runner, a dummy enemy and a gate
    const ws = new THREE.Scene(), wc = new THREE.PerspectiveCamera(40, W / H, 0.1, 120);
    ws.background = new THREE.Color(LOOK.col.fog); ws.fog = new THREE.Fog(LOOK.col.fog, 16, 46);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: LOOK.col.top }));
    floor.rotation.x = -Math.PI / 2; ws.add(floor);
    const grid = new THREE.GridHelper(80, 40, LOOK.col.side, LOOK.col.side); grid.position.y = 0.01; grid.material.transparent = true; grid.material.opacity = 0.35; ws.add(grid);
    const dummy = new THREE.Group();
    dummy.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), new THREE.MeshBasicMaterial({ color: LOOK.enemy.tint })));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: LOOK.col.bonus }));
    eye.position.set(0, 0.08, 0.5); dummy.add(eye); dummy.position.set(0, 1.2, 0); ws.add(dummy);
    const gate = new THREE.Group(), gw = 3.2, gh = 3.4, ink = new THREE.MeshBasicMaterial({ color: LOOK.col.ink });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, gh + 0.6, 0.35), ink); p.position.set(s * (gw / 2 + 0.18), (gh + 0.6) / 2, 0); gate.add(p); }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(gw + 1.1, 0.45, 0.45), ink); lintel.position.y = gh + 0.6; gate.add(lintel);
    ws.add(gate);
    const fx = createItemFx(ws, wc), runner = createGhostView(ws);
    world = { scene: ws, camera: wc, dummy, gate, gw, gh, fx, runner, style: null, gateFx: null, styleBits: [] };
    return true;
  }
  // the world the effects read: you, far away and still, so only the preview's own runner leaves a trail
  const fxWorld = { player: { body: { pos: { x: 0, y: -99, z: 0 }, vel: { x: 0, y: 0, z: 0 } }, dash: null }, state: 'menu', time: 12.34, result: { time: 12.34 } };
  const loop = loopRun(), straight = gateRun();

  function setWeapon(wid, fin) {
    const { holder, M } = close;
    holder.clear();
    const MX = { ...M, accent: M.accent.clone(), glow: M.glow.clone(), haze: M.haze.clone() };
    const m = fin ? finishMaterial(fin) : null; if (m) for (const k of finishParts(wid)) MX[k] = m;
    const w = buildWeapon(wid, MX, 1);
    // stand it up, tip to the sky, centred on its length, scaled so short ones read as well as long ones
    const len = Math.max(0.2, -w.tip.position.z), k = Math.min(2.4, 0.75 / len);
    w.group.rotation.set(Math.PI / 2, 0, 0); w.group.scale.setScalar(k); w.group.position.set(0, -len * k / 2, 0);
    holder.rotation.z = 0.18; holder.add(w.group);
  }
  function setGate(id) {
    if (world.style === id) { world.gateFx?.reset(); return; }
    for (const b of world.styleBits) world.gate.remove(b);
    const before = new Set(world.gate.children);
    world.gateFx = id ? addGateStyle(world.gate, id, world.gw, world.gh) : null;
    world.styleBits = world.gate.children.filter(c => !before.has(c)); world.style = id;
  }

  /** what to show for this item (or weapon): sets up the scenes, returns a per-frame step(t, dt) or null (no 3D) */
  function stage(it, weapon) {
    const kind = weapon ? 'weapon' : previewKind(it);
    if (kind === 'title' || kind === 'theme' || !kind) return null;
    if (!setup()) return null;
    const loadout = loadLoadout(storage), cos = loadCosmetics(storage);
    const w = world, wc = w.camera;
    w.fx.clear(); w.fx.setItems({ burst: null, trail: null }); w.runner.setSkin(null);
    w.dummy.visible = false; w.gate.visible = false; setGate(null);
    w.runner.update({ ghost: null, state: 'menu' }, wc.position, 0, true);   // the last card's runner, put away
    const runWorld = { ghost: null, state: 'running', elapsed: 0 };
    const runner = (g, skin, trail) => (t, dt) => {
      runWorld.ghost = g; runWorld.elapsed = t % g.time;
      const gm = w.runner.update(runWorld, wc.position, dt, true);
      w.fx.ghostTrail(trail && gm ? gm.trail : null, dt, trail);
      card.classList.toggle('itHatch', trail === 'hatching' && !!gm && !gm.done);
      return gm;
    };
    const camAt = (p, at) => { wc.position.set(...p); wc.lookAt(...at); };
    let burstT = 0, phaseWas = -1;
    const pop = (id, dt, every = 1.6) => {   // the dummy bursts, and comes back a moment later
      burstT += dt;
      if (burstT > every) { burstT = 0; w.dummy.visible = false; try { w.fx.burstAt(id, V(0, 1.2, 0), { vel: V(7, 0, 0), heading: V(1, 0, 0) }); } catch { /* an effect that needs the real world */ } }
      if (!w.dummy.visible && burstT > every * 0.55) w.dummy.visible = true;
    };
    if (kind === 'weapon') { setWeapon(weapon, finishFor(cos, weapon)); return { scene: 'close' }; }
    if (kind === 'finish') { setWeapon(loadout.R, it.id); return { scene: 'close' }; }
    if (kind === 'burst') {
      camAt([0, 2, 4.6], [0, 1.2, 0]); w.dummy.visible = true;
      return { scene: 'world', step: (t, dt) => pop(it.id, dt) };
    }
    if (kind === 'trail') { camAt([0, 7.5, 12.5], [0, 0.6, 0]); const go = runner(loop, null, it.id); return { scene: 'world', step: go }; }
    if (kind === 'ghost') {   // close in, and keep the runner in view all the way round
      camAt([0, 3.2, 8.5], [0, 1, 0]); w.runner.setSkin(it.id);
      const go = runner(loop, it.id, null), look = V(0, 1, 0);
      return { scene: 'world', step: (t, dt) => { const gm = go(t, dt); if (gm) { look.lerp(V(gm.x, gm.y - 0.6, gm.z), Math.min(1, dt * 6)); wc.lookAt(look); } } };
    }
    if (kind === 'gate') {
      camAt([7, 3.6, 9], [0, 2, 0]); w.gate.visible = true; setGate(it.id);
      let crossed = false, prevE = 0;
      const go = runner(straight.ghost, null, null);
      return { scene: 'world', step: (t, dt) => {
        const e = t % straight.ghost.time;
        if (e < prevE) { crossed = false; w.gateFx?.reset(); }
        if (!crossed && e >= straight.crossAt) { crossed = true; w.gateFx?.finish(fxWorld); }
        prevE = e; go(t, dt); w.gateFx?.update(dt);
      } };
    }
    if (kind === 'mastery') {
      // as you see it: your own hands holding its weapon, slashing a dummy a few steps away; two kills, then a miss
      const v = fpArms();
      for (const s of ['R', 'L']) { v.setWeapon(s, it.weapon); v.setFinish(s, it.id); }
      v.reset();
      camAt([0, 1.6, 2.6], [0, 1.3, 0]); w.dummy.visible = true;
      const hit = { pos: { x: 0, y: 0.6, z: 0 } };
      const fire = (type, enemy) => { v.onEvent({ type }); try { w.fx.onEvent({ type, enemy, side: v.swingSide === 'L' ? 'L' : 'R' }, fpWorld, it.id); } catch { /* skip */ } };
      let beat = 0.9, n = -1, killed = false;
      return { scene: 'fp', step: (t, dt) => {
        beat += dt;
        if (beat > 1.3) { beat = 0; n++; killed = false; if (n % 3 === 2) fire('whiff'); else fire('strike', hit); }
        if (n % 3 !== 2 && !killed && beat > 0.08) { killed = true; fire('kill', hit); w.dummy.visible = false; }
        if (!w.dummy.visible && beat > 0.9) w.dummy.visible = true;
        v.update(fpWorld, wc, 0, 0, dt, t, { bobPhase: 0, speedK: 0 });
      } };
    }
    // mythic: the weapon close up, then what it does out in the world, in turn
    const wid = loadout.R;
    setWeapon(wid, it.id);
    camAt([0, 7, 12], [0, 0.8, 0]);
    const go = runner(loop, null, it.id);
    return { scene: t => ((t % 8) < 4 ? 'close' : 'world'), step: (t, dt) => {
      const phase = (t % 8) < 4 ? 0 : 1;
      if (phase !== phaseWas) { phaseWas = phase; w.fx.clear(); burstT = 1.2; w.dummy.visible = true; }
      if (!phase) return;
      go(t, dt); pop(it.id, dt);
    } };
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!show) return;
    if (gone(show.target)) { hide(); return; }   // the menu repainted or closed under it
    const t = (now - t0) / 1000, dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    tickInk(t); tickFinishes(t);
    const S = show.plan, which = typeof S.scene === 'function' ? S.scene(t) : S.scene;
    S.step?.(t, dt);
    if (which === 'close') { close.holder.rotation.y = t * 0.9; renderer.render(close.scene, close.camera); }
    else if (which === 'fp') {
      world.fx.update(dt, fpWorld); renderer.render(world.scene, world.camera);
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(fp.scene, fp.camera); renderer.autoClear = true;
    } else { world.fx.update(dt, fxWorld); renderer.render(world.scene, world.camera); }
  }

  function fill(it, weapon) {
    const w = weapon && WEAPONS.find(x => x.id === weapon);
    const t = w ? null : it.tier;
    card.className = `itemTip ${t || 'weapon'}`;
    tier.textContent = w ? 'Weapon' : TIER[t] || '';
    name.textContent = w ? w.name : it.name;
    where.textContent = w ? 'Held in your hands, in every mode.'
      : it.slot === 'mythic' ? 'A whole matching set: finish, kill burst, speed trail and title.'
      : it.slot === 'mastery' ? `A finish for the ${WEAPONS.find(x => x.id === it.weapon)?.name || 'weapon'} only. Earn it: Ace 12 stages holding it, and ${it.feat}.`
      : SLOTS[it.slot]?.when || '';
    look.textContent = w ? w.note : it.look;
    const kind = w ? 'weapon' : previewKind(it);
    shot.hidden = kind !== 'theme'; if (kind === 'theme') shot.src = `img/theme-${it.theme}.jpg?v=4.8`;
    titleRow.replaceChildren(); titleRow.hidden = kind !== 'title';
    if (kind === 'title') { const n = el('span', 'itWho'); n.textContent = 'Your name'; const te = titleEl(it.id); titleRow.append(n); if (te) titleRow.append(te); }
  }
  function place(target) {
    const r = target.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight, m = 10;
    let x = r.right + m; if (x + cw > innerWidth - m) x = r.left - cw - m; if (x < m) x = Math.min(innerWidth - cw - m, Math.max(m, r.left));
    let y = r.top; if (y + ch > innerHeight - m) y = innerHeight - ch - m; if (y < m) y = m;
    if (x < r.right && x + cw > r.left && y < r.bottom && y + ch > r.top) y = r.bottom + m + ch < innerHeight ? r.bottom + m : Math.max(m, r.top - ch - m);   // never over the thing itself
    card.style.left = `${Math.round(x)}px`; card.style.top = `${Math.round(y)}px`;
  }
  function open(target) {
    const weapon = target.dataset.weapon || null, it = weapon ? null : itemById(target.dataset.item);
    if (!weapon && !it) return;
    fill(it, weapon);
    const plan = stage(it, weapon);
    canvas.hidden = !plan;
    card.hidden = false; place(target);
    show = { target, plan: plan || { scene: 'close' } };
    cancelAnimationFrame(raf); raf = 0;
    if (plan) { t0 = last = performance.now(); raf = requestAnimationFrame(frame); }
    else raf = requestAnimationFrame(function watch() { if (show && gone(show.target)) hide(); else if (show) raf = requestAnimationFrame(watch); });
  }
  function hide() {
    clearTimeout(timer); show = null; card.hidden = true; cancelAnimationFrame(raf); raf = 0;
    world?.fx.clear(); card.classList.remove('itHatch');
  }

  // ---------- one listener for every menu ----------
  let timer = 0, pending = null;
  const pick = e => e?.closest?.('[data-item],[data-weapon]') || null;
  const want = t => {
    if (t === (show?.target || null) && t) return;
    clearTimeout(timer); pending = t;
    if (!t) { hide(); return; }
    timer = setTimeout(() => { if (pending === t && t.isConnected) open(t); }, show ? 60 : DELAY);
  };
  document.addEventListener('pointerover', e => want(pick(e.target)));
  document.addEventListener('pointerout', e => { const from = pick(e.target), to = pick(e.relatedTarget); if (from && from !== to) want(to); });
  document.addEventListener('focusin', e => want(pick(e.target)));
  document.addEventListener('focusout', e => { if (!pick(e.relatedTarget)) want(null); });
  addEventListener('scroll', () => { if (show) place(show.target); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && show) hide(); }, true);
  return { hide };
}
