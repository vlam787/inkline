// The Customisation screen (from the main menu), in three tabs: Weapons (what each hand holds, with a live
// preview of both), Colours (the game's accent, and each hand's weapon colour: its own, or following the accent)
// and Theme (the look of the world, with a picture of each). Choices apply at once and are saved.
import * as THREE from 'three';
import { WEAPONS, loadLoadout, saveLoadout, loadWeaponColours, saveWeaponColours, colourFor } from '../weapons.js';
import { buildWeapon, weaponMaterials } from './weapons3d.js';
import { onAccent, accent } from '../accent.js';
import { createWheel } from './wheel.js';
import { repaintMaterials } from './accentpaint.js';
import { tickInk } from './inkmat.js';
import { THEMES, LOOK, saveTheme, themeUnlocked, ownedThemes, isTesterHost } from '../theme.js';
import { loadCosmetics, saveCosmetics, fitMastery } from '../cosmetics.js';

export function createCustomUI({ storage, arms, onClose, onTheme, onLooks }) {
  const $ = id => document.getElementById(id);
  const box = $('custom'), loadout = loadLoadout(storage), colours = loadWeaponColours(storage);
  for (const s of ['L', 'R']) { arms.setWeapon(s, loadout[s]); arms.setColour(s, colours[s]); }

  // ---- the preview: both hands held up, turning slowly ----
  const canvas = $('customPreview');
  let renderer = null, scene = null, camera = null, M = null, MH = null, raf = 0;
  const held = {};
  function setupPreview() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return false; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 2, 0.05, 20); camera.position.set(0, 0, 2.1);
    M = weaponMaterials();
    MH = {}; for (const s of ['L', 'R']) MH[s] = { ...M, accent: M.accent.clone(), glow: M.glow.clone(), haze: M.haze.clone() };
    for (const s of ['L', 'R']) { const g = new THREE.Group(); g.position.x = s === 'L' ? -0.5 : 0.5; scene.add(g); held[s] = { g, w: null }; }
    onAccent(() => queueMicrotask(paintPreview));
    paintPreview();
    return true;
  }
  function showInPreview(s) {
    const H = held[s]; if (!H) return;
    if (H.w) H.g.remove(H.w.group);
    H.w = buildWeapon(loadout[s], MH[s], s === 'R' ? 1 : -1);
    // stand it up, tip to the sky, centred on its length, and scaled so short ones (fists) read as well as long ones
    const len = Math.max(0.2, -H.w.tip.position.z), k = Math.min(2.4, 0.75 / len);
    H.w.group.rotation.set(Math.PI / 2, 0, 0); H.w.group.scale.setScalar(k); H.w.group.position.set(0, -len * k / 2, 0);
    H.g.add(H.w.group);
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    tickInk(t / 1000);
    for (const s of ['L', 'R']) { const g = held[s].g; g.rotation.y = t / 1600 * (s === 'L' ? 1 : -1); g.rotation.z = (s === 'L' ? -1 : 1) * 0.18; }
    renderer.render(scene, camera);
  }

  // ---- the weapon buttons, a row for each hand ----
  function pick(s, id) {
    loadout[s] = id; saveLoadout(loadout, storage); arms.setWeapon(s, id); showInPreview(s); mark();
    // a Mastery needs its weapon in both hands: changing either takes it off
    const L = loadCosmetics(storage), fit = fitMastery(L, loadout);
    if (fit !== L) { saveCosmetics(fit, storage); onLooks?.(); }
  }
  /** a Mastery was put on: its weapon in both hands */
  function wield(w) {
    if (loadout.L === w && loadout.R === w) return;
    for (const s of ['L', 'R']) { loadout[s] = w; arms.setWeapon(s, w); showInPreview(s); }
    saveLoadout(loadout, storage); mark();
  }
  function mark() {
    for (const b of box.querySelectorAll('button.wpn')) {
      const on = loadout[b.dataset.hand] === b.dataset.id;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  }
  for (const s of ['L', 'R']) {
    const row = $(s === 'L' ? 'wpnLeft' : 'wpnRight');
    for (const w of WEAPONS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'wpn';
      b.dataset.hand = s; b.dataset.id = w.id; b.dataset.weapon = w.id; b.textContent = w.name;
      b.addEventListener('click', () => pick(s, w.id));
      row.append(b);
    }
  }
  $('wpnSame').addEventListener('click', () => pick('L', loadout.R));
  $('wpnSameR').addEventListener('click', () => pick('R', loadout.L));

  // ---- the tabs ----
  const tabs = [...box.querySelectorAll('.ctab')], panes = [...box.querySelectorAll('.cpane')];
  function showTab(id) {
    for (const t of tabs) { const on = t.dataset.tab === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); }
    for (const p of panes) p.hidden = p.dataset.pane !== id;
    canvas.hidden = id === 'theme' || !renderer;
  }
  for (const t of tabs) t.addEventListener('click', () => showTab(t.dataset.tab));

  // ---- each hand's weapon colour ----
  function paintPreview() { if (!MH) return; for (const s of ['L', 'R']) for (const k of ['accent', 'glow', 'haze']) MH[s][k].color.set(colourFor(colours[s], accent.hex)); }
  const PRESETS = ['#e0301e', '#ff7a1a', '#e6b422', '#5fd35f', '#18c7b8', '#1e90ff', '#8a5cff', '#ff3d9a', '#f3efe6', '#3a3836'];
  const hands = {};
  let saveT = 0;
  function setColour(s, hex, done = true) {
    colours[s] = hex; arms.setColour(s, hex); paintPreview();
    const H = hands[s]; H.follow.classList.toggle('on', !hex);
    if (done) { clearTimeout(saveT); saveT = setTimeout(() => saveWeaponColours(colours, storage), 120); }
  }
  for (const fs of box.querySelectorAll('.hc')) {
    const s = fs.dataset.hand, o = s === 'L' ? 'R' : 'L';
    const wheel = createWheel(fs.querySelector('.hwheel'), fs.querySelector('.hval'), colourFor(colours[s], accent.hex), (hex, done) => setColour(s, hex, done));
    hands[s] = { wheel, follow: fs.querySelector('.hfollow') };
    for (const hex of PRESETS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'preset'; b.style.background = hex; b.title = hex;
      b.addEventListener('click', () => { wheel.set(hex); setColour(s, hex); });
      fs.querySelector('.hpresets').append(b);
    }
    hands[s].follow.addEventListener('click', () => { setColour(s, null); wheel.set(accent.hex); });
    fs.querySelector('.hsame').addEventListener('click', () => { setColour(s, colours[o]); hands[s].wheel.set(colourFor(colours[o], accent.hex)); });
  }
  for (const s of ['L', 'R']) hands[s].follow.classList.toggle('on', !colours[s]);
  onAccent(() => { for (const s of ['L', 'R']) if (!colours[s]) hands[s].wheel.set(accent.hex); });
  mark();

  $('customBack').addEventListener('click', () => close());
  addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  // ---- the look: Theme 1 (the original) or Theme 2 ----
  let theme = LOOK.id;   // the one this page was opened with
  const pickBox = $('themePick'), shot = $('themeShot'), cap = $('themeCap');
  // the picture beside the list: the chosen look, or the one you point at
  const showShot = id => { const t = THEMES.find(x => x.id === id) || THEMES[0]; shot.src = `img/theme-${t.id}.jpg?v=4.8`; cap.textContent = `${t.name}${t.dev ? ' (in development)' : ''}: ${t.blurb}${!canUse(t.id) ? `. Locked: a ${TIER_WORD[t.item]} reward from loot boxes.` : t.palette !== LOOK.palette ? '. Picking it reloads the page.' : ''}`; };
  const TIER_WORD = { 'th-night': 'Rare', 'th-concrete': 'Epic', 'th-grassline': 'Legendary' };
  const themeBtns = THEMES.map(t => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wpn'; b.id = `theme-${t.id}`;
    // GRASSLINE sits apart at the bottom, under its own heading, on a button that looks like a patch of grass
    if (t.world === 'forest') { b.classList.add('grassBtn'); pickBox.append(Object.assign(document.createElement('p'), { className: 'themeSep', textContent: 'Outdoors' })); }
    const name = document.createElement('span'); name.textContent = t.name;
    if (t.dev) name.append(Object.assign(document.createElement('em'), { className: 'themeDev', textContent: 'in development' }));
    if (t.item) name.append(Object.assign(document.createElement('em'), { className: 'themeLock', textContent: 'found in boxes' }));
    const blurb = document.createElement('small'); blurb.textContent = t.blurb;
    b.append(name, blurb);
    b.addEventListener('click', () => { if (!canUse(t.id)) return; theme = t.id; saveTheme(t.id, storage); markTheme(); onTheme?.(t.id); });
    b.addEventListener('pointerenter', () => showShot(t.id)); b.addEventListener('focus', () => showShot(t.id));
    b.addEventListener('pointerleave', () => showShot(theme));
    pickBox.append(b); return [t.id, b];
  });
  // Night, Concrete Jungle and GRASSLINE come from boxes: locked until you own one (a tester's computer has them all)
  const canUse = id => themeUnlocked(id, ownedThemes(storage), isTesterHost());
  function markTheme() {
    for (const [id, b] of themeBtns) {
      const ok = canUse(id);
      b.classList.toggle('on', id === theme); b.setAttribute('aria-pressed', String(id === theme));
      b.classList.toggle('locked', !ok); b.setAttribute('aria-disabled', String(!ok));
      b.querySelector('.themeLock')?.toggleAttribute('hidden', ok);
    }
    showShot(theme);
  }
  markTheme(); onTheme?.(theme);
  let back = null;   // where Done goes: the title screen (onClose) unless the opener says otherwise (the pause menu)
  function open(then = null) {
    back = then;
    box.classList.add('show');
    if (setupPreview()) { showInPreview('L'); showInPreview('R'); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    showTab('weapons'); markTheme();   // a theme from a box since last time is unlocked now
  }
  function close() { box.classList.remove('show'); cancelAnimationFrame(raf); const b = back; back = null; (b || onClose)?.(); }
  return { open, close, wield, get isOpen() { return box.classList.contains('show'); }, get theme() { return theme; } };
}
