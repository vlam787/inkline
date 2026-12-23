// Stage peek: hover or keyboard-focus a stage in the level select (or long-press it on a touch screen)
// and a small view of it shows beside the button: a 3D model of the stage that opens on the overview, swoops
// down and circles it (view/stageorbit.js, loaded the first time a peek opens). Until that has loaded, or
// where there is no WebGL, a flat tilted map stands in; each map is drawn once into its own offscreen
// canvas and kept, so moving along the list is only a copy.
import { stageMap, stageFacts } from '../stagemap.js';
import { LEVELS } from '../sim/levels.js';
import { PUZZLES } from '../sim/puzzles.js';

const W = 300, GH = 190, H_MAX = 160, H_MIN = 96, LONG_PRESS = 420;
const cache = new Map();   // `${theme}|${id}` -> canvas
let box = null, view = null, gl = null, title = null, facts = null, shownFor = null, pressT = 0, pressed = null;
let orbit = null, orbitLoad = null, current = null, owner = null, watch = 0;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const themeKey = () => [css('--paper'), css('--ink'), css('--red')].join(',');

function ensureBox() {
  if (box) return;
  box = document.createElement('div'); box.id = 'stagePeek'; box.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div'); frame.className = 'pkView';
  view = document.createElement('canvas'); gl = document.createElement('canvas'); gl.className = 'pkGl'; gl.hidden = true;
  frame.append(view, gl);
  title = document.createElement('b'); facts = document.createElement('span');
  box.append(frame, title, facts);
  document.body.append(box);
}

function path(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }

/** draw a stage once at the screen's pixel density */
function render(level, dpr) {
  // a long thin course gets a shorter box instead of a strip of empty paper
  const H = Math.round(Math.min(H_MAX, Math.max(H_MIN, stageMap(level, W, H_MAX, 12).used)));
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; c.cssH = H;
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  const paper = css('--paper') || '#f3f2ef', paper2 = css('--paper2') || '#e8e6e1', ink = css('--ink') || '#0d0c0b', red = css('--red') || '#e0301e', wash = css('--wash') || '#9a978f';
  ctx.fillStyle = paper2; ctx.fillRect(0, 0, W, H);
  // faint ruled lines, like the page the stage is drawn on
  ctx.strokeStyle = wash; ctx.globalAlpha = 0.25; ctx.lineWidth = 1;
  for (let y = 12; y < H; y += 12) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const m = stageMap(level, W, H, 12), lw = Math.max(0.6, Math.min(1.4, m.scale * 0.5));
  ctx.lineJoin = 'round'; ctx.lineWidth = lw;
  for (const s of m.shapes) {
    // the sides: solid ink; scribble and cracked floors are washed out so they read as breakable
    const weak = s.kind === 'scribble' || s.kind === 'crack';
    path(ctx, s.body); ctx.fillStyle = weak ? wash : ink; ctx.fill();
    path(ctx, s.top); ctx.fillStyle = paper; ctx.fill();
    ctx.strokeStyle = ink; ctx.stroke();
    if (weak) { ctx.save(); path(ctx, s.top); ctx.clip(); ctx.strokeStyle = wash; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.restore(); }
  }
  // hook points: small open rings
  ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
  for (const a of m.anchors) { ctx.beginPath(); ctx.arc(a[0], a[1], 3, 0, Math.PI * 2); ctx.stroke(); }
  // enemies: red ink dots, bonus ones hollow
  for (const e of m.enemies) {
    ctx.beginPath(); ctx.arc(e.at[0], e.at[1], 2.6, 0, Math.PI * 2);
    if (e.bonus) { ctx.strokeStyle = red; ctx.stroke(); } else { ctx.fillStyle = red; ctx.fill(); }
  }
  // start: a short tick; gate: a red post with a flag
  ctx.lineWidth = 2; ctx.strokeStyle = ink;
  ctx.beginPath(); ctx.moveTo(m.spawn[0], m.spawn[1]); ctx.lineTo(m.spawn[0], m.spawn[1] - 9); ctx.stroke();
  const [g0, g1] = m.gate;
  ctx.strokeStyle = red; ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], Math.min(g1[1], g0[1] - 10)); ctx.stroke();
  ctx.fillStyle = red; ctx.beginPath(); const fy = Math.min(g1[1], g0[1] - 10);
  ctx.moveTo(g1[0], fy); ctx.lineTo(g1[0] + 8, fy + 3); ctx.lineTo(g1[0], fy + 6); ctx.closePath(); ctx.fill();
  return c;
}

function place(btn) {
  const r = btn.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight, gap = 10;
  let x = r.right + gap;
  if (x + bw > innerWidth - 8) x = r.left - gap - bw;            // no room on the right: go left
  let y = r.top + r.height / 2 - bh / 2;
  if (x < 8) { x = Math.min(Math.max(8, r.left), innerWidth - bw - 8); y = r.top - bh - gap; if (y < 8) y = r.bottom + gap; }   // narrow screens: above or below
  box.style.left = `${Math.round(x)}px`;
  box.style.top = `${Math.round(Math.min(Math.max(8, y), innerHeight - bh - 8))}px`;
}

export function showPeek(btn, level) {
  ensureBox();
  const dpr = Math.min(2, window.devicePixelRatio || 1), key = `${themeKey()}|${dpr}|${level.id}`;
  let img = cache.get(key);
  if (!img) { img = render(level, dpr); cache.set(key, img); }
  if (shownFor !== key) {
    view.width = img.width; view.height = img.height; view.style.width = `${W}px`; view.style.height = `${img.cssH}px`;
    view.getContext('2d').drawImage(img, 0, 0);
    title.textContent = btn.querySelector('.n')?.textContent || btn.textContent.trim() || level.name;
    facts.textContent = stageFacts(level);
    shownFor = key;
  }
  box.classList.add('show');
  place(btn);
  current = level; owner = btn;
  // the button can go without a pointerleave (the vote ends, the menu closes): put the peek away with it
  clearInterval(watch);
  watch = setInterval(() => { if (!owner || !owner.isConnected || !owner.getClientRects().length) hidePeek(); }, 250);
  startOrbit(level);
}

/** the 3D view: made once, on the first peek; if it can't be (no WebGL), the flat map stays */
function startOrbit(level) {
  if (orbit) { orbit.show(level, reduced()); gl.hidden = false; return; }
  if (!orbitLoad) {
    orbitLoad = import('./stageorbit.js')
      .then(m => { orbit = m.createStageOrbit(gl, W, GH, css('--red')); })
      .catch(() => { orbit = null; })
      .then(() => { if (orbit && current && box.classList.contains('show')) startOrbit(current); });
  }
}

export function hidePeek() {
  if (!box) return;
  box.classList.remove('show'); current = null; owner = null; clearInterval(watch);
  if (orbit) orbit.stop();
}

/** give a level-select button its peek: mouse hover, keyboard focus, or a long press on touch */
export function attachPeek(btn, level) {
  btn.dataset.peek = '';
  btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showPeek(btn, level); });
  btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hidePeek(); });
  btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) showPeek(btn, level); });
  btn.addEventListener('blur', hidePeek);
  btn.addEventListener('click', e => {
    hidePeek();
    if (pressed === btn) { pressed = null; e.stopImmediatePropagation(); e.preventDefault(); }   // the long press only peeks
  }, true);
  btn.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(pressT); pressed = null;
    pressT = setTimeout(() => { pressed = btn; showPeek(btn, level); }, LONG_PRESS);
  });
  const cancel = () => clearTimeout(pressT);
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', () => { cancel(); hidePeek(); });
  btn.addEventListener('contextmenu', e => { if (pressed === btn) e.preventDefault(); });
}

/** the same for a button that only knows its stage's id (the tournament's stage vote); unknown ids get no peek */
export function attachPeekById(btn, id) {
  const level = LEVELS.find(l => l.id === id) || PUZZLES.find(l => l.id === id);
  if (level) attachPeek(btn, level);
}

// a touch anywhere else puts a long-press peek away; so does leaving the menu
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { if (box && box.classList.contains('show') && e.pointerType !== 'mouse' && !e.target.closest?.('[data-peek]')) hidePeek(); }, true);
  addEventListener('scroll', hidePeek, true);
}
