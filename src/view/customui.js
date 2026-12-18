// The Customisation screen (from the main menu): what each hand holds, with a live preview of both,
// and the accent colour (the wheel lives here). Choices apply at once and are saved.
import * as THREE from 'three';
import { WEAPONS, loadLoadout, saveLoadout } from '../weapons.js';
import { buildWeapon, weaponMaterials } from './weapons3d.js';
import { onAccent } from '../accent.js';
import { repaintMaterials } from './accentpaint.js';
import { tickInk } from './inkmat.js';
import { THEMES, loadTheme, saveTheme } from '../theme.js';

export function createCustomUI({ storage, arms, onClose, onTheme }) {
  const $ = id => document.getElementById(id);
  const box = $('custom'), loadout = loadLoadout(storage);
  for (const s of ['L', 'R']) arms.setWeapon(s, loadout[s]);

  // ---- the preview: both hands held up, turning slowly ----
  const canvas = $('customPreview');
  let renderer = null, scene = null, camera = null, M = null, raf = 0;
  const held = {};
  function setupPreview() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return false; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 2, 0.05, 20); camera.position.set(0, 0, 2.1);
    M = weaponMaterials();
    for (const s of ['L', 'R']) { const g = new THREE.Group(); g.position.x = s === 'L' ? -0.5 : 0.5; scene.add(g); held[s] = { g, w: null }; }
    onAccent((now, was) => repaintMaterials([scene], Object.values(M), was, now));
    return true;
  }
  function showInPreview(s) {
    const H = held[s]; if (!H) return;
    if (H.w) H.g.remove(H.w.group);
    H.w = buildWeapon(loadout[s], M);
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
      b.dataset.hand = s; b.dataset.id = w.id; b.textContent = w.name; b.title = w.note;
      b.addEventListener('click', () => pick(s, w.id));
      row.append(b);
    }
  }
  $('wpnSame').addEventListener('click', () => pick('L', loadout.R));
  mark();

  $('customBack').addEventListener('click', () => close());
  // ---- the look: Theme 1 (the original) or Theme 2 ----
  let theme = loadTheme(storage);
  const pickBox = $('themePick');
  const themeBtns = THEMES.map(t => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wpn'; b.id = `theme-${t.id}`;
    const name = document.createElement('span'); name.textContent = t.name;
    const blurb = document.createElement('small'); blurb.textContent = t.blurb;
    b.append(name, blurb);
    b.addEventListener('click', () => { theme = t.id; saveTheme(t.id, storage); markTheme(); onTheme?.(t.id); });
    pickBox.append(b); return [t.id, b];
  });
  function markTheme() { for (const [id, b] of themeBtns) { b.classList.toggle('on', id === theme); b.setAttribute('aria-pressed', String(id === theme)); } }
  markTheme(); onTheme?.(theme);
  function open() {
    box.classList.add('show');
    if (setupPreview()) { showInPreview('L'); showInPreview('R'); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    else canvas.hidden = true;
  }
  function close() { box.classList.remove('show'); cancelAnimationFrame(raf); onClose?.(); }
  return { open, close, get isOpen() { return box.classList.contains('show'); }, get theme() { return theme; } };
}
