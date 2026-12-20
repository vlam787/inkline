// Cadence (in development): what you see on top of the game while you run a song's road. In the game's own scene,
// a ring round each note's enemy closing in on the beat, and a fine outline on its edge to aim for. Over it, the
// score, accuracy, combo and health, each judgement as it lands, the how-to card and the results.
import * as THREE from 'three';
import { CAD, ringRadius, pathAt, accuracyOf, gradeOf, loadCadenceBest, saveCadenceBest, DIFFICULTIES, difficultyOf } from '../sim/cadence.js';
import { accent } from '../accent.js';
import { LOOK } from '../theme.js';

const RING = '#f2b705';   // gold: stands out from red and blue bodies, and from the sky
const HOLD = { slash: '#d9342b', deflect: '#2f7be0' };   // a hold's line: the colour of its enemy, so of its button
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const NAMES = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', bad: 'BAD', miss: 'MISS' };

/** the closing rings, drawn in the game's scene */
export function createCadenceRings(scene) {
  const ringGeo = new THREE.RingGeometry(0.9, 1, 72), edgeGeo = new THREE.RingGeometry(0.97, 1, 72);
  const pool = [];
  const make = () => {
    const mat = o => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, mat(0.95)), edge = new THREE.Mesh(edgeGeo, mat(0.55));
    ring.renderOrder = edge.renderOrder = 5;
    edge.material.color.set(LOOK.col.ink);
    scene.add(ring, edge); const r = { ring, edge }; pool.push(r); return r;
  };
  // a hold's line: from its enemy along the road to where the hold ends, used up as you hold; a gold ring marks its end
  const lines = [];
  const lineMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false });
  const makeLine = () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), lineMat('#fff')), cap = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RING, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = cap.renderOrder = 4; scene.add(mesh, cap); const l = { mesh, cap }; lines.push(l); return l;
  };
  function drawHold(l, C, n, sA, sB, holding, camera) {
    const pts = [], steps = Math.max(2, Math.ceil((sB - sA) / 1.2));
    for (let j = 0; j <= steps; j++) {
      const p = pathAt(C, sA + (sB - sA) * j / steps), [rx, rz] = DIRS[(p.d + 1) % 4];
      pts.push(new THREE.Vector3(p.x + rx * n.off, p.top + n.y, p.z + rz * n.off));
    }
    l.mesh.geometry.dispose();
    l.mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, holding ? 0.24 : 0.18, 10, false);
    l.mesh.material.color.set(HOLD[n.kind]); l.mesh.material.opacity = holding ? 0.95 : 0.7;
    l.mesh.visible = l.cap.visible = true;
    l.cap.position.copy(pts[pts.length - 1]); l.cap.lookAt(camera.position); l.cap.scale.setScalar(0.42);
  }
  return {
    update(world, camera) {
      let k = 0, hk = 0;
      const K = world?.cad;
      if (K && world.state !== 'dead') {
        const now = world.elapsed, C = K.C, sOfT = t => C.sOff + CAD.run * t + CAD.ahead;
        for (let i = Math.max(0, K.next - 2); i < C.notes.length; i++) {
          const n = C.notes[i], e = world.enemies[i];
          if (n.t - C.lead > now) break;
          if (!n.hold) continue;
          const holding = K.hold?.i === i;
          if (!holding && (!e.alive || now > n.t + CAD.judge.bad)) continue;
          const sB = sOfT(n.t + n.hold), sA = holding ? Math.min(sB - 0.05, Math.max(sOfT(n.t), sOfT(now))) : sOfT(n.t);
          drawHold(lines[hk] || makeLine(), C, n, sA, sB, holding, camera); hk++;
        }
      }
      for (; hk < lines.length; hk++) lines[hk].mesh.visible = lines[hk].cap.visible = false;
      if (K && world.state !== 'dead') {
        const now = world.elapsed, C = K.C;
        for (let i = Math.max(0, K.next - 2); i < C.notes.length; i++) {
          const n = C.notes[i], e = world.enemies[i];
          if (n.t - C.lead > now) break;
          if (!e.alive) continue;
          const rr = ringRadius(n.t, now, C.lead); if (rr === null) continue;
          const r = pool[k] || make(); k++;
          const close = Math.abs(now - n.t) <= CAD.judge.good;
          r.ring.visible = r.edge.visible = true;
          r.ring.position.set(e.pos.x, e.pos.y, e.pos.z); r.edge.position.copy(r.ring.position);
          r.ring.lookAt(camera.position); r.edge.quaternion.copy(r.ring.quaternion);
          r.ring.scale.setScalar(rr); r.edge.scale.setScalar(CAD.edge);
          r.ring.material.color.set(RING);   // one ring colour for every note: the body's colour says which button
          r.ring.material.opacity = Math.min(0.95, 0.35 + (1 - (n.t - now) / C.lead) * 0.6);
        }
      }
      for (; k < pool.length; k++) pool[k].ring.visible = pool[k].edge.visible = false;
    },
  };
}

/** the Cadence screen over the game */
export function createCadenceHud({ storage, onStart, onRetry, onBack }) {
  const $ = id => document.getElementById(id);
  const root = $('cadence'), E = {};
  for (const k of ['cdSong', 'cdScore', 'cdCombo', 'cdAcc', 'cdJudge', 'cdHpFill', 'cdHint', 'cdHow', 'cdGo', 'cdResults', 'cdGrade', 'cdStats', 'cdBest', 'cdRetry', 'cdBack', 'cdAssist', 'cdAssistTag']) E[k] = $(k);
  // the assist switch on the start card: remembered between songs
  const AKEY = 'inkline.cadenceAssist';
  try { E.cdAssist.checked = storage?.getItem(AKEY) === '1'; } catch { /* blocked */ }
  E.cdAssist.addEventListener('change', () => { try { storage?.setItem(AKEY, E.cdAssist.checked ? '1' : '0'); } catch { /* blocked */ } });
  let assisted = false;
  E.cdGo.addEventListener('click', () => onStart());
  E.cdRetry.addEventListener('click', () => onRetry());
  E.cdBack.addEventListener('click', () => onBack());
  let judgeT = 0, flash = 0, trackId = null;
  return {
    show(track) {
      trackId = track.id;
      root.classList.add('show'); document.body.classList.add('cadenceOn');
      E.cdResults.classList.remove('show'); E.cdHow.classList.add('show'); E.cdHint.classList.remove('show');
      E.cdSong.textContent = `\u266a ${track.name} \u00b7 ${track.bpm} BPM \u00b7 ${difficultyOf(track)}`;
      E.cdJudge.classList.remove('show');
    },
    started() {
      assisted = E.cdAssist.checked; E.cdAssistTag.hidden = !assisted;
      E.cdHow.classList.remove('show');
      if (!assisted) { E.cdHint.classList.add('show'); setTimeout(() => E.cdHint.classList.remove('show'), 6000); }
    },
    /** the start card's assist switch */
    get assist() { return E.cdAssist.checked; },
    hide() { E.cdAssistTag.hidden = true; root.classList.remove('show'); document.body.classList.remove('cadenceOn'); E.cdHow.classList.remove('show'); E.cdResults.classList.remove('show'); },
    get howOpen() { return E.cdHow.classList.contains('show'); },
    judge(grade) {
      const j = E.cdJudge; j.textContent = NAMES[grade]; j.className = `cdJudge show ${grade}`; judgeT = 0.45; void j.offsetWidth;
      if (grade === 'miss' || grade === 'bad') flash = grade === 'miss' ? 0.35 : 0.15;
    },
    hurt(k = 0.5) { flash = Math.max(flash, k); },
    update(K, dt) {
      if (!K) return;
      E.cdScore.textContent = K.score.toLocaleString();
      E.cdCombo.textContent = (K.combo > 1 ? `${K.combo} combo` : '') + (K.hold ? `${K.combo > 1 ? ' \u00b7 ' : ''}HOLD` : '');
      const judged = Object.values(K.counts).reduce((a, b) => a + b, 0);
      E.cdAcc.textContent = `${(judged ? accuracyOf(K) * 100 : 100).toFixed(1)}%`;   // 100% until the first note is judged
      E.cdHpFill.style.width = `${K.hp / CAD.hp * 100}%`;
      judgeT -= dt; if (judgeT <= 0) E.cdJudge.classList.remove('show');
      root.style.setProperty('--flash', String(Math.max(0, flash))); flash = Math.max(0, flash - dt * 1.5);
    },
    results(K) {
      const acc = accuracyOf(K), grade = K.failed ? 'F' : gradeOf(K), c = K.counts;
      const improved = !K.failed && K.score > 0 && saveCadenceBest(trackId, { score: K.score, acc, grade, assist: !!K.assist }, storage);
      E.cdGrade.textContent = grade; E.cdGrade.className = `cdGrade g${grade}`;
      E.cdStats.textContent = `${K.failed ? 'Ran out of health' : 'Cleared'}${K.assist ? ' with the assist' : ''} \u00b7 ${K.score.toLocaleString()} pts \u00b7 ${(acc * 100).toFixed(1)}% \u00b7 max combo ${K.maxCombo}\nPerfect ${c.perfect} \u00b7 Great ${c.great} \u00b7 Good ${c.good} \u00b7 Bad ${c.bad} \u00b7 Miss ${c.miss}`;
      const b = loadCadenceBest(trackId, storage);
      E.cdBest.textContent = improved ? 'A new best!' : b ? `Best: ${b.score.toLocaleString()} (${b.grade}${b.assist ? ', assist' : ''})` : '';
      E.cdHint.classList.remove('show'); E.cdResults.classList.add('show');
      return { improved, score: K.score, rank: grade, bestCombo: K.maxCombo, assist: !!K.assist };
    },
  };
}

/** the song list on the Cadence tab */
export function showCadenceList(tracks, storage, onPick) {
  const list = document.getElementById('cadenceList'); list.replaceChildren();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  // the songs by difficulty, slowest first within each
  for (const d of DIFFICULTIES) {
    const songs = tracks.filter(t => difficultyOf(t) === d.name).sort((a, b) => a.bpm - b.bpm);
    if (!songs.length) continue;
    list.append(el('div', `lvgroup diff ${d.name.toLowerCase()}`, d.name));
    for (const t of songs) {
      const b = el('button', 'lv'); b.id = `cd-${t.id}`;
      b.append(el('span', 'n', t.name));
      const best = loadCadenceBest(t.id, storage);
      b.append(el('span', 'b', `${t.bpm} BPM \u00b7 ${best ? `best ${best.score.toLocaleString()} \u00b7 ${best.grade}${best.assist ? ' \u00b7 assist' : ''}` : 'not played yet'}`));
      b.addEventListener('click', () => onPick(t.id));
      list.append(b);
    }
  }
}
