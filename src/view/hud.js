import * as THREE from 'three';
import { TUNE } from '../sim/config.js';

export function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
const MEDAL_NAME = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const BLOB = 'M6 18c-1-7 5-13 12-13s15 3 15 11-5 14-13 14S7 26 6 18z';

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function medalTag(m) { const s = el('span', `medal m-${m}`, MEDAL_NAME[m]); return s; }

/** Next medal worth chasing: Gold until earned, then the hidden Ace. */
function nextTarget(level, best) {
  if (best && best.medal === 'ace') return `Best ${fmt(best.time)} · Ace`;
  if (best && best.medal === 'gold') return `Ace ${fmt(level.medals.ace)}`;
  return `Gold ${fmt(level.medals.gold)}`;
}

export function createHud() {
  const $ = id => document.getElementById(id);
  const ink = $('ink'), blobs = [];
  for (let i = 0; i < TUNE.maxInk; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 38 34'); s.classList.add('blob');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', BLOB);
    p.setAttribute('transform', `rotate(${(i - 1) * 14} 19 17) scale(.9)`);
    s.appendChild(p); ink.appendChild(s); blobs.push(s);
  }
  const v = new THREE.Vector3();
  let flashT = 0;

  function mark(node, pos, camera) {
    if (!pos) { node.style.display = 'none'; return; }
    v.set(pos.x, pos.y, pos.z).project(camera);
    if (v.z > 1) { node.style.display = 'none'; return; }
    node.style.display = 'block';
    node.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    node.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }

  return {
    update(world, camera, speedK, dt, opts = { speedLines: true, showSpeed: false }) {
      const sp = $('speedo'); sp.style.display = opts.showSpeed ? 'block' : 'none';
      if (opts.showSpeed) { const b = world.player.body.vel; sp.textContent = `${Math.round(Math.hypot(b.x, b.z) * 3.6)} km/h`; }
      if (!opts.speedLines) speedK = 0;
      $('timer').textContent = fmt(world.time);
      $('medalLine').textContent = nextTarget(world.level, world.best);
      blobs.forEach((b, i) => b.classList.toggle('on', i < world.player.ink));
      const left = world.enemies.filter(e => e.alive).length;
      $('enemyCount').textContent = left ? String(left) : 'gate open!';
      $('enemies').classList.toggle('open', !left);
      const p = world.player, live = world.state === 'running' || world.state === 'ready';
      mark($('target'), live && p.target ? p.target.pos : null, camera);
      mark($('anchorMark'), live && p.anchor ? p.anchor.pos : null, camera);
      const hint = $('hint');
      hint.style.display = world.state === 'ready' && world.level.hint ? 'block' : 'none';
      hint.textContent = world.level.hint;
      $('speedlines').style.opacity = String(Math.max(0, Math.min(1, speedK * 1.4 - 0.1)));
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('flash').style.opacity = '0'; }
    },
    flash(text, secs = 0.8) { const f = $('flash'); f.textContent = text; f.style.opacity = '1'; flashT = secs; },
    noInk() { ink.classList.add('flash'); setTimeout(() => ink.classList.remove('flash'), 200); },
    show(id, on) { $(id).classList.toggle('show', on); },
    showLevelSelect(levels, bests, onPick) {
      const list = $('levelList'); list.replaceChildren();
      levels.forEach((l, i) => {
        const b = el('button', 'lv'); b.id = `lv-${l.id}`;
        b.append(el('span', 'n', `${i + 1}. ${l.name}`));
        const best = bests[i], line = el('span', 'b', best ? `best ${fmt(best.time)} ` : 'not cleared yet');
        if (best && best.medal) line.append(medalTag(best.medal));
        b.append(line);
        b.addEventListener('click', () => onPick(i));
        list.append(b);
      });
      $('menu').classList.add('show');
    },
    showResults(result, level, best, hasNext) {
      $('resTime').textContent = fmt(result.time);
      const m = $('resMedal'); m.replaceChildren();
      if (result.medal) { m.append('Medal: ', medalTag(result.medal)); }
      else m.textContent = `No medal yet — Bronze is ${fmt(level.medals.bronze)}`;
      const next = result.medal === 'ace' ? 'You found the Ace time.' :
        result.medal === 'gold' ? `Hidden Ace time: ${fmt(level.medals.ace)}` :
        `Gold: ${fmt(level.medals.gold)}`;
      $('resBest').textContent = `${result.improved ? 'New best! ' : best ? `Best ${fmt(best.time)}. ` : ''}${next}`;
      $('resTitle').textContent = `${level.name}: cleared`;
      $('resNext').style.display = hasNext ? '' : 'none';
      $('results').classList.add('show');
    },
  };
}
