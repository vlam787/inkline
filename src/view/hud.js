import * as THREE from 'three';
import { TUNE } from '../sim/config.js';
import { RANKS } from '../sim/style.js';
import { ghostProgress } from '../sim/ghost.js';
import { hidesInkRing } from '../puzzlebars.js';
import { inkArcs } from './inkring.js';
import { attachPeek } from './stagepeek.js';

export function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
const MEDAL_NAME = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
export function medalTag(m) { const s = el('span', `medal m-${m}`, MEDAL_NAME[m]); return s; }

/** Next medal worth chasing: Gold until earned, then the hidden Ace. */
function nextTarget(level, best) {
  if (level.survival || level.inkstorm) return 'Survive';
  if (best && best.medal === 'ace') return `Best ${fmt(best.time)} · Ace`;
  if (best && best.medal === 'gold') return `Ace ${fmt(level.medals.ace)}`;
  return `Gold ${fmt(level.medals.gold)}`;
}

export function createHud() {
  const $ = id => document.getElementById(id);
  // ink charges: a ring around the crosshair split into one arc per charge
  const ink = $('inkRing'), blobs = [];
  for (const d of inkArcs(TUNE.maxInk, 13, 16, 18)) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d);
    ink.appendChild(p); blobs.push(p);
  }
  const v = new THREE.Vector3();
  let flashT = 0;
  const SEGS = 12, SEG_MAX = 40;   // speed bar: 12 segments up to 40 m/s
  const segs = [];
  for (let i = 0; i < SEGS; i++) { const s = document.createElement('i'); $('spdSegs').append(s); segs.push(s); }
  let lastRank = -1, lastCombo = 0, shownSpeed = 0, goldT = 0, rankT = 0, upT = 0;
  // enemy dial: one ring segment per enemy, rebuilt when the stage's enemy count changes
  let dialTotal = -1, dialLeft = -1;
  function buildDial(total) {
    const svg = $('enemyDial'), r = 66, C = 2 * Math.PI * r, gap = total > 30 ? 1.5 : total > 16 ? 2.5 : 4, seg = Math.max(0.5, C / Math.max(1, total) - gap);
    svg.innerHTML = Array.from({ length: total }, (_, i) => `<circle class="seg live" cx="75" cy="75" r="${r}" stroke-dasharray="${seg.toFixed(2)} ${(C - seg).toFixed(2)}" stroke-dashoffset="${(-(i * C / total) + C / 4).toFixed(2)}"/>`).join('');
    dialTotal = total; dialLeft = -1;
  }
  const pop = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };

  function mark(node, pos, camera) {
    if (!pos) { node.style.display = 'none'; return; }
    v.set(pos.x, pos.y, pos.z).project(camera);
    if (v.z > 1) { node.style.display = 'none'; return; }
    node.style.display = 'block';
    node.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
    node.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }

  return {
    update(world, camera, speedK, dt, opts = { speedLines: true, styleMeter: true, ghost: true }, ghostMark = null) {
      // --- style / speed / combo meter (top right) ---
      const meter = $('style'); meter.style.display = opts.styleMeter ? '' : 'none';
      if (opts.styleMeter) {
        const st = world.style, b = world.player.body.vel, speed = Math.hypot(b.x, b.z);
        shownSpeed += (speed - shownSpeed) * Math.min(1, dt * 12);
        $('spdN').textContent = String(Math.round(shownSpeed));
        const lit = Math.round(Math.min(1, shownSpeed / SEG_MAX) * SEGS);
        segs.forEach((s, i) => { s.classList.toggle('on', i < lit); s.classList.toggle('red', i >= SEGS * 0.66); });
        const R = RANKS[st.rank], hot = st.rank >= 4;
        const L = $('rankL');
        if (st.rank !== lastRank) {
          // rank up: the letter slams in with a red slash and the meter shakes; rank down: it drops away first
          const up = lastRank >= 0 && st.rank > lastRank, down = lastRank >= 0 && st.rank < lastRank;
          const set = () => { L.textContent = R.letter; $('rankW').textContent = R.word; };
          clearTimeout(rankT); clearTimeout(upT);
          meter.className = `r${st.rank}${hot ? ' hot' : ''}`;
          if (down) { meter.classList.add('down'); rankT = setTimeout(() => { set(); meter.classList.remove('down'); }, 260); }
          else { set(); if (up) { pop(meter, 'up'); pop(meter, 'shake'); upT = setTimeout(() => meter.classList.remove('up', 'shake'), 460); } }
          lastRank = st.rank;
        }
        L.classList.toggle('hot', hot);
        $('rankFill').style.width = `${(st.rank === RANKS.length - 1 ? 100 : st.fill * 100).toFixed(1)}%`;   // SSS: full bar
        $('rankFill').parentElement.classList.toggle('hot', hot);
        const cn = $('comboN');
        if (st.combo !== lastCombo) { cn.textContent = String(st.combo); if (st.combo > lastCombo) pop(cn, 'ink-pop'); lastCombo = st.combo; }
        $('combo').classList.toggle('off', st.combo === 0);
        $('comboFill').style.width = `${(st.comboT / 2.5 * 100).toFixed(1)}%`;
      }
      if (goldT > 0) goldT -= dt;
      $('ghostDelta').classList.toggle('gold', goldT > 0);
      // --- ghost: time on its head, and how far ahead or behind you are ---
      const gd = $('ghostDelta'), gt = $('ghostTag');
      const g = opts.ghost ? world.ghost : null;
      if (g && world.state === 'running') {
        const pr = ghostProgress(g, world.player.body.pos, world.time, world.ghostIdx || 0);
        world.ghostIdx = pr.idx;
        if (pr.dist < 10) {
          const ahead = pr.delta < 0;
          gd.textContent = `${ahead ? '\u2212' : '+'}${Math.abs(pr.delta).toFixed(2)}`;
          gd.classList.toggle('ahead', ahead); gd.classList.toggle('behind', !ahead); gd.style.opacity = '1';
        } else gd.style.opacity = '0';
      } else gd.style.opacity = '0';
      if (g && ghostMark && (world.state === 'running' || world.state === 'ready')) {
        // the ghost's bonus kills: its label pops gold with the time it just saved, floating up
        const pop = ghostMark.bonusT < 1.1;
        gt.textContent = pop ? `\u2212${TUNE.bonusTime.toFixed(1)}s` : `${g.label ? g.label.toUpperCase() : 'BEST'} ${fmt(g.time)}`;
        gt.classList.toggle('gold', pop);
        mark(gt, pop ? { ...ghostMark, y: ghostMark.y + ghostMark.bonusT * 0.9 } : ghostMark, camera);
      }
      else gt.style.display = 'none';
      if (!opts.speedLines) speedK = 0;
      $('timer').textContent = fmt(world.time);
      $('medalLine').textContent = nextTarget(world.level, world.best);
      blobs.forEach((b, i) => b.classList.toggle('on', i < world.player.ink));
      ink.style.visibility = hidesInkRing(world.level) ? 'hidden' : '';   // a puzzle shows Ink on its resource panel instead
      // a puzzle is about reaching the gate, so it never counts enemies: just the pulsing EXIT sign
      const puzzle = !!world.level.puzzle || !!world.level.race;   // no enemies to count: just the pulsing EXIT
      const left = puzzle ? 0 : world.enemies.filter(e => e.alive && !e.bonus).length;
      const dial = $('enemies'), total = puzzle ? 0 : world.enemies.filter(e => !e.bonus).length;
      dial.style.display = world.surv || world.storm || (!total && !puzzle) ? 'none' : '';
      if (total !== dialTotal) buildDial(total);
      if (left !== dialLeft) {
        $('enemyCount').textContent = left ? String(left) : 'EXIT';
        dial.classList.toggle('open', !left);
        [...$('enemyDial').children].forEach((c, i) => { c.classList.toggle('live', i < left); c.classList.toggle('dead', i >= left); });
        if (dialLeft >= 0 && left < dialLeft && left) pop(dial, 'hit');
        dialLeft = left;
      }
      const p = world.player, live = world.state === 'running' || world.state === 'ready';
      mark($('target'), live && p.target ? p.target.pos : null, camera);
      mark($('anchorMark'), live && p.anchor ? p.anchor.pos : null, camera);
      // a small hook tick where E would catch a wall (only when not already on the rope, and you have Ink)
      mark($('hookMark'), live && !p.grapple && !p.anchor && p.hookCd <= 0 ? p.hookAim : null   /* rings show their own mark */, camera);
      const hint = $('hint');
      hint.style.display = world.state === 'ready' && world.level.hint ? 'block' : 'none';
      hint.textContent = world.level.hint;
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('flash').style.opacity = '0'; }
    },
    flash(text, secs = 0.8) { const f = $('flash'); f.textContent = text; f.style.opacity = '1'; flashT = secs; },
    /** your own bonus kill: the ahead/behind number flashes gold as it drops */
    bonusFlash() { goldT = 0.7; const d = $('ghostDelta'); d.classList.remove('ink-pop'); void d.offsetWidth; d.classList.add('ink-pop'); },
    noInk() { ink.classList.add('flash'); setTimeout(() => ink.classList.remove('flash'), 200); },
    show(id, on) { $(id).classList.toggle('show', on); },
    showLevelSelect(levels, bests, onPick) {
      const list = $('levelList'); list.replaceChildren();
      const button = (l, i, label) => {
        const b = el('button', l.tutorial ? 'lv tut' : l.race ? 'lv race' : 'lv'); b.id = `lv-${l.id}`;
        b.append(el('span', 'n', label));
        const best = bests[i], line = el('span', 'b', best ? `best ${fmt(best.time)} ` : 'not cleared yet');
        if (best && best.medal) line.append(medalTag(best.medal));
        b.append(line);
        b.addEventListener('click', () => onPick(i));
        attachPeek(b, l);
        return b;
      };
      // the race comes first, under its own heading, though it sits last in the level list
      levels.forEach((l, i) => { if (l.race) list.append(el('div', 'lvgroup', 'Race'), button(l, i, l.name)); });
      levels.forEach((l, i) => {
        if (l.race) return;
        if (i === 0 && l.tutorial) list.append(el('div', 'lvgroup', 'Tutorial'));
        if (!l.tutorial && (i === 0 || levels[i - 1].tutorial)) list.append(el('div', 'lvgroup', 'Stages'));
        const stageNo = levels.slice(0, i + 1).filter(x => !x.tutorial && !x.race).length;
        list.append(button(l, i, l.tutorial ? `T${i + 1}. ${l.name}` : `${stageNo}. ${l.name}`));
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
      $('resBest').textContent = `${result.improved ? 'New best! Your ghost is saved. ' : best ? `Best ${fmt(best.time)}. ` : ''}${next}`;
      if (result.topRank !== undefined) $('resBest').textContent += `  Top style: ${RANKS[result.topRank].letter} · best combo \u00d7${result.bestCombo}`;
      $('resTitle').textContent = `${level.name}: cleared`;
      $('resNext').style.display = hasNext ? '' : 'none';
      $('results').classList.add('show');
    },
  };
}
