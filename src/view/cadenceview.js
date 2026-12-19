// Cadence (in development): the rhythm run's screen. Its own canvas and renderer over the game: an ink road of
// three lanes running away from you, beat lines across it, buildings sliding past, and the notes coming at you
// in time with the song. Keeps time by the music's own clock, so what you see matches what you hear.
import * as THREE from 'three';
import { makeChart, createRun, stepRun, laneX, LANE_W, JUDGE, accuracyOf, gradeOf, loadCadenceBest, saveCadenceBest } from '../sim/cadence.js';
import { trackById } from '../tracks.js';
import { accent, onAccent } from '../accent.js';
import { LOOK } from '../theme.js';

const SPEED = 16;          // m/s forward: how far apart notes are on the road per second
const AHEAD = 4;           // s of notes shown ahead
const EYE = 1.6;
const PAPER = LOOK.col.fog, INK = LOOK.col.ink;   // the theme's colours, like the rest of the game
const NAMES = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD' };

export function createCadence({ input, music, audio, storage, onExit }) {
  const $ = id => document.getElementById(id);
  const root = $('cadence'), canvas = $('cadenceCanvas');
  let renderer = null, scene, camera, mats, road, hitLine, pads = [], beats = [], city = [], pools = {}, burstPool = [];
  let run = null, track = null, chart = null, clock = 0, active = false, waiting = false, lastBeat = -1, shake = 0, flash = 0, jumpT = 0, dashT = 0, best = null;

  function setup() {
    if (renderer) return true;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { return false; }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new THREE.Scene(); scene.background = new THREE.Color(PAPER); scene.fog = new THREE.Fog(PAPER, 25, SPEED * AHEAD + 10);
    camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 300);
    mats = {
      ink: new THREE.MeshBasicMaterial({ color: INK }),
      road: new THREE.MeshBasicMaterial({ color: LOOK.col.top }),
      road2: new THREE.MeshBasicMaterial({ color: new THREE.Color(LOOK.col.top).lerp(new THREE.Color(LOOK.col.ink), 0.1) }),
      pad: new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, opacity: 0.15, depthWrite: false }),
      side: new THREE.MeshBasicMaterial({ color: LOOK.world === 'forest' ? 0x5f9438 : LOOK.col.side }),
      red: new THREE.MeshBasicMaterial({ color: accent.num }),
      redGlow: new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, opacity: 0.35, depthWrite: false }),
      outline: new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }),
      pale: new THREE.MeshBasicMaterial({ color: LOOK.col.white }),
      burst: new THREE.MeshBasicMaterial({ color: accent.num, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    };
    onAccent(() => { for (const k of ['red', 'redGlow', 'burst']) mats[k].color.set(accent.hex); });
    // the road: a long strip with lane lines, moved along with you
    road = new THREE.Group(); scene.add(road);
    const W = LANE_W * 3 + 1.2, L = SPEED * AHEAD + 40;
    // three separate lanes with dark gutters between, the middle one a shade apart, so each lane reads on its own
    const under = new THREE.Mesh(new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2), mats.ink); under.position.set(0, -0.01, -L / 2 + 10); road.add(under);
    for (const k of [-1, 0, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W - 0.36, L).rotateX(-Math.PI / 2), k ? mats.road : mats.road2);
      strip.position.set(laneX(k), 0, -L / 2 + 10); road.add(strip);
    }
    // the hit line: where a note is when it is time to hit it, a pad in each lane that lights up when its note is in reach
    hitLine = new THREE.Group(); scene.add(hitLine);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, 0.16), mats.red); bar.position.y = 0.03; hitLine.add(bar);
    for (const k of [-1, 0, 1]) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W - 0.5, 0.9).rotateX(-Math.PI / 2), mats.pad.clone()); pad.position.set(laneX(k), 0.02, 0);
      const you = new THREE.Mesh(new THREE.CircleGeometry(0.32, 3).rotateZ(Math.PI / 2).scale(1, 1.3, 1).rotateX(-Math.PI / 2), mats.ink); you.position.set(laneX(k), 0.03, 0.95); you.name = 'you';
      hitLine.add(pad, you); pads.push({ pad, you });
    }
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, L), mats.ink); e.position.set(s * (W / 2 + 0.15), 0.25, -L / 2 + 10); road.add(e); }
    for (let i = 0; i < 24; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(W, 0.025, 0.12), mats.ink); scene.add(b); beats.push(b); }
    // buildings either side, recycled as you pass
    for (let i = 0; i < 36; i++) {
      const h = 6 + Math.random() * 30, w = 4 + Math.random() * 6;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), i % 5 ? mats.side : mats.ink);
      b.userData = { side: i % 2 ? 1 : -1, h, w, z0: -(i >> 1) * 9 };
      scene.add(b); city.push(b);
    }
    return true;
  }

  // ---- notes: a pool of meshes for each kind ----
  function makeNote(type) {
    const g = new THREE.Group();
    const orb = (r = 0.38) => { g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), mats.red)); const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.14, 2), mats.outline); g.add(o); };
    if (type === 'tap') { orb(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 32), mats.ink); g.add(ring); g.position.y = 1.15; }
    if (type === 'air') {
      orb(); g.position.y = 2.9;
      const up = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), mats.ink); up.position.y = 0.72; g.add(up);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), mats.ink); pole.position.y = -1.6; g.add(pole);
    }
    if (type === 'slam') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 36).rotateX(Math.PI / 2), mats.red); ring.position.y = 0.06; g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 30).rotateX(Math.PI / 2), mats.ink); ring2.position.y = 0.06; g.add(ring2);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4).rotateX(Math.PI), mats.ink); arrow.name = 'arrow'; arrow.position.y = 1.7; g.add(arrow);
    }
    if (type === 'hold') {
      orb(0.34); g.position.y = 1.15;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1).translate(0, 0, -0.5), mats.redGlow); bar.name = 'bar'; g.add(bar);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1).translate(0, 0, -0.5), mats.ink); spine.name = 'spine'; g.add(spine);
      const tail = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 24), mats.ink); tail.name = 'tail'; g.add(tail);
    }
    if (type === 'barrier') {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(LANE_W - 0.4, 1.3, 0.3), mats.ink); wall.position.y = 0.65; g.add(wall);
      for (const k of [-1, 0, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.32, 0.32), mats.red); s.position.set(k * 0.8, 0.65, 0); s.rotation.z = 0.5; g.add(s); }
    }
    scene.add(g); return g;
  }
  function noteMesh(n) {
    if (n.mesh) return n.mesh;
    const pool = pools[n.type] || (pools[n.type] = []);
    const g = pool.pop() || makeNote(n.type); g.visible = true; n.mesh = g; return g;
  }
  function freeNote(n) { if (!n.mesh) return; n.mesh.visible = false; pools[n.type].push(n.mesh); n.mesh = null; }
  function burst(x, y, z, big) {
    const m = burstPool.find(b => !b.visible) || (() => { const b = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 32), mats.burst.clone()); scene.add(b); burstPool.push(b); return b; })();
    m.visible = true; m.position.set(x, y, z); m.userData.t = 0; m.userData.big = big; m.material.color.set(accent.hex);
  }

  // ---- the HUD ----
  const hudEls = {};
  for (const k of ['cdSong', 'cdScore', 'cdCombo', 'cdAcc', 'cdJudge', 'cdHpFill', 'cdHint', 'cdHow', 'cdResults', 'cdGrade', 'cdStats', 'cdBest', 'cdRetry', 'cdBack']) hudEls[k] = $(k);
  hudEls.cdRetry.addEventListener('click', () => { start(track.id); input.lock(); });
  hudEls.cdBack.addEventListener('click', () => exit());
  let judgeT = 0;
  function judge(text, cls) { const j = hudEls.cdJudge; j.textContent = text; j.className = `cdJudge show ${cls}`; judgeT = 0.5; void j.offsetWidth; }

  function start(id) {
    track = trackById(id); if (!track || !setup()) return false;
    chart = makeChart(track); run = createRun(chart); clock = -0.3; lastBeat = -1; shake = 0; flash = 0; jumpT = 0;
    for (const p of Object.values(pools)) for (const g of p) g.visible = false;
    best = loadCadenceBest(track.id, storage);
    root.classList.add('show'); hudEls.cdResults.classList.remove('show');
    hudEls.cdSong.textContent = `\u266a ${track.name} \u00b7 ${track.bpm} BPM`;
    // nothing moves until you do: read the card, then the song starts on your first move or key
    waiting = true; hudEls.cdHow.classList.add('show'); hudEls.cdHint.classList.remove('show');
    active = true; resize();
    return true;
  }
  /** your first move: the card goes and the song starts from the top */
  function go() {
    waiting = false; hudEls.cdHow.classList.remove('show'); hudEls.cdHint.classList.add('show');
    clock = -0.3; music.setTrack(track.id, true); music.setMode('menu'); music.setMode('play');
  }
  const moved = inp => inp.leftPressed || inp.rightPressed || Math.abs(inp.move?.x || 0) > 0.1 || inp.strikePressed || inp.jumpPressed || inp.dashPressed || inp.slamPressed || inp.deflectPressed;
  function exit() {
    active = false; waiting = false; hudEls.cdHow.classList.remove('show'); root.classList.remove('show'); hudEls.cdResults.classList.remove('show');
    if (run) for (const n of run.notes) freeNote(n);
    try { document.exitPointerLock(); } catch { /* not locked */ }
    onExit?.();
  }
  function finish() {
    const acc = accuracyOf(run), grade = run.failed ? 'F' : gradeOf(run), c = run.counts;
    const improved = !run.failed && saveCadenceBest(track.id, { score: run.score, acc, grade }, storage);
    hudEls.cdGrade.textContent = grade; hudEls.cdGrade.className = `cdGrade g${grade}`;
    hudEls.cdStats.textContent = `${run.failed ? 'Ran out of health' : 'Cleared'} \u00b7 ${run.score.toLocaleString()} pts \u00b7 ${(acc * 100).toFixed(1)}% \u00b7 max combo ${run.maxCombo}\nPerfect ${c.perfect} \u00b7 Great ${c.great} \u00b7 Good ${c.good} \u00b7 Miss ${c.miss}`;
    const b = loadCadenceBest(track.id, storage);
    hudEls.cdBest.textContent = improved ? 'A new best!' : b ? `Best: ${b.score.toLocaleString()} (${b.grade})` : '';
    hudEls.cdResults.classList.add('show');
    try { document.exitPointerLock(); } catch { /* not locked */ }
  }
  function resize() {
    if (!renderer) return;
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  function frame(dt, inp) {
    if (!active) return;
    if (waiting && moved(inp)) go();
    // the song's clock; without sound (or before it starts) keep our own. Held still while the card is up
    const st = waiting ? null : music.songTime();
    clock = waiting ? -0.3 : st !== null && st > -1 ? st : clock + dt;
    if (!run.over && !waiting) {
      // each press in song time, from when it actually happened rather than when this frame came round
      const now = performance.now(), at = {};
      for (const [k, ms] of Object.entries(inp.pressedAt || {})) at[k] = clock - Math.max(0, Math.min(0.1, (now - ms) / 1000));
      const evs = stepRun(run, { ...inp, at }, clock, dt);
      if (inp.jumpPressed) jumpT = 0.55;
      if (inp.dashPressed) dashT = 0.3;
      for (const e of evs) {
        const n = e.note, z = n ? -n.t * SPEED : 0, x = n ? laneX(n.lane) : 0, y = n?.mesh?.position.y ?? 1.1;
        if (e.type === 'judge') { judge(NAMES[e.grade], e.grade); burst(x, y, z, e.grade === 'perfect'); if (n.type !== 'hold') freeNote(n); audio.play(n.type === 'slam' ? 'cadSlam' : e.grade === 'good' ? 'cadGood' : 'cadHit'); if (n.type === 'slam') shake = 0.18; }
        if (e.type === 'miss') { judge('MISS', 'miss'); freeNote(n); flash = 0.35; audio.play('cadMiss'); }
        if (e.type === 'bump') { judge('BUMP', 'miss'); shake = 0.35; flash = 0.5; audio.play('cadBump'); freeNote(n); }
        if (e.type === 'dodge') freeNote(n);
        if (e.type === 'holdDone') { judge('HOLD!', 'perfect'); audio.play('cadHit'); freeNote(n); }
        if (e.type === 'holdDrop') { judge('DROPPED', 'miss'); freeNote(n); }
        if (e.type === 'fail' || e.type === 'finish') finish();
      }
      if (inp.restart) { start(track.id); return; }
    }
    // the HUD
    hudEls.cdScore.textContent = run.score.toLocaleString();
    hudEls.cdCombo.textContent = run.combo > 1 ? `${run.combo} combo` : '';
    hudEls.cdAcc.textContent = `${(accuracyOf(run) * 100).toFixed(1)}%`;
    hudEls.cdHpFill.style.width = `${run.hp}%`;
    judgeT -= dt; if (judgeT <= 0) hudEls.cdJudge.classList.remove('show');
    root.style.setProperty('--flash', String(Math.max(0, flash)));
    flash = Math.max(0, flash - dt * 1.5);

    // the world
    const zNow = -clock * SPEED;
    jumpT = Math.max(0, jumpT - dt);
    const hop = jumpT > 0 ? Math.sin((1 - jumpT / 0.55) * Math.PI) * 1.4 : 0;
    shake = Math.max(0, shake - dt);
    const sx = shake ? (Math.random() - 0.5) * shake * 0.6 : 0, sy = shake ? (Math.random() - 0.5) * shake * 0.4 : 0;
    dashT = Math.max(0, dashT - dt);
    const lunge = dashT > 0 ? Math.sin((1 - dashT / 0.3) * Math.PI) * 1.2 : 0;   // a dash lurches you forward through the wall
    camera.position.set(run.x * 0.92 + sx, EYE + hop + sy, zNow + 4 - lunge);
    camera.fov = 70 + lunge * 8; camera.updateProjectionMatrix();
    camera.rotation.set(-0.12 - hop * 0.03, 0, -(inp.move?.x || 0) * 0.05);
    road.position.z = zNow;
    // the hit line sits where notes are due; a lane's pad glows as its note comes into reach, brightest right on time
    hitLine.position.z = zNow;
    for (const [k, { pad, you }] of pads.entries()) {
      const lane = k - 1;
      let near = 1;
      for (const n of run.notes) { if (n.t > clock + 0.5) break; if (!n.done && n.lane === lane && n.type !== 'barrier') near = Math.min(near, Math.abs(n.t - clock) / 0.5); }
      const ready = near < JUDGE.good / 0.5;
      pad.material.opacity = 0.12 + (1 - near) * 0.45 + (ready ? 0.25 : 0);
      pad.material.color.set(accent.hex);
      you.visible = run.lane === lane;
    }
    // beat lines, the one under you flashing on each beat
    const beat = 60 / track.bpm, b0 = Math.floor(clock / beat);
    beats.forEach((m, k) => { const bt = (b0 + k) * beat; m.position.set(0, 0.015, -bt * SPEED); m.scale.y = (b0 + k) % 4 === 0 ? 3 : 1; });
    if (b0 !== lastBeat) { lastBeat = b0; }
    for (const b of city) {
      const u = b.userData, span = 18 * 9;
      const z = zNow + 12 - ((((zNow + 12 - u.z0) % span) + span) % span);   // each one somewhere ahead of you, wrapping round
      b.position.set(u.side * (LANE_W * 1.5 + 14 + u.w / 2), u.h / 2, z);
    }
    // notes within sight
    for (const n of run.notes) {
      const riding = run.holding === n;   // a hold being held stays drawn
      if (n.done && !riding) { freeNote(n); continue; }
      if (n.t > clock + AHEAD) break;
      const g = noteMesh(n), z = -n.t * SPEED;
      g.position.x = laneX(n.lane); g.position.z = z;
      if (n.type === 'tap' || n.type === 'air' || n.type === 'hold') g.children[0].rotation.y = clock * 3;
      if (n.type === 'slam') g.getObjectByName('arrow').position.y = 1.5 + Math.abs(Math.sin(clock * Math.PI * 2 / beat)) * 0.4;
      if (n.type === 'hold') {
        const len = n.dur * SPEED, held = run.holding === n ? Math.min(len, (clock - n.t) * SPEED) : 0;
        g.position.z = z - held;   // the head rides along with you while you hold
        for (const k of ['bar', 'spine']) g.getObjectByName(k).scale.z = Math.max(0.01, len - held);
        g.getObjectByName('tail').position.z = -(len - held);
      }
    }
    for (const b of burstPool) {
      if (!b.visible) continue;
      b.userData.t += dt; const k = b.userData.t / 0.35;
      b.scale.setScalar(1 + k * (b.userData.big ? 3 : 2)); b.material.opacity = Math.max(0, 1 - k); b.lookAt(camera.position);
      if (k >= 1) b.visible = false;
    }
    renderer.render(scene, camera);
  }

  return { start, frame, exit, get active() { return active; }, get over() { return !!run?.over; } };
}

/** the song list on the Cadence tab */
export function showCadenceList(tracks, storage, onPick) {
  const list = document.getElementById('cadenceList'); list.replaceChildren();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  list.append(el('div', 'lvgroup', 'Songs'));
  for (const t of tracks) {
    const b = el('button', 'lv'); b.id = `cd-${t.id}`;
    b.append(el('span', 'n', t.name));
    const best = loadCadenceBest(t.id, storage);
    b.append(el('span', 'b', `${t.bpm} BPM \u00b7 ${best ? `best ${best.score.toLocaleString()} \u00b7 ${best.grade}` : 'not played yet'}`));
    b.addEventListener('click', () => onPick(t.id));
    list.append(b);
  }
}
