import { createScene } from './view/scene.js';
import { createFpCam } from './view/fpcam.js';
import { createViewmodel } from './view/viewmodel.js';
import { FINISH_STYLE } from './view/finishes.js';
import { cardFinish } from './view/cardfx.js';
import { showFinisherBanner, hideFinisherBanner } from './view/finisherbanner.js';
import { FINISHER } from './finisherplan.js';
import { createFilm } from './view/film.js';
import { createFx } from './view/fx.js';
import { createAudio } from './view/audio.js';
import { createMusic } from './view/music.js';
import { createMotes } from './view/motes.js';
import { createHud, fmt } from './view/hud.js';
import { createGhostView } from './view/ghost.js';
import { createSpeedLines } from './view/speedlines.js';
import { speedLook, vanishPoint, BURST } from './view/speedfx.js';
import * as THREE from 'three';
import { createBoard } from './online.js';
import { ONLINE } from './online-config.js';
import { createBoardUI } from './view/boardui.js';
import { createSettingsUI } from './view/settingsui.js';
import { createInput } from './input.js';
import { loadBinds, saveBinds, bindLabel } from './keybinds.js';
import { TRACKS, trackById, resolveTrack, loadJukebox, saveJukebox } from './tracks.js';
import { modeTrack, SURVIVAL_LATE, ROOM_MUSIC } from './loops.js';
import { createRoomUI } from './view/roomui.js';
import { roomStages } from './room/rules.js';
import { setAccent, loadAccent, onAccent, applyCss } from './accent.js';
import { createAccentUI } from './view/accentui.js';
import { createCustomUI } from './view/customui.js';
import { masteryMoment } from './masteryplan.js';
import { loadCosmetics, saveCosmetics, finishFor, worn, loadOwned, onlyWearable, itemById, lookOf, lookLoadout, masteryWeapon, fitMastery } from './cosmetics.js';
import { createItemFx } from './view/itemfx.js';
import { LOOK, needsReload } from './theme.js';
import { createCadenceRings, createCadenceHud, showCadenceList } from './view/cadenceview.js';
import { makeCadenceLevel } from './sim/cadence.js';
import { createWalletUI, isTester } from './view/walletui.js';
import { createItemPreview } from './view/itempreview.js';
import { createModeTabs } from './view/modeui.js';
import { shownBoards } from './modes.js';
import { movesetOf } from './movesets.js';
import { createReplay, stepReplay, enemyCutAt, ghostEndTime, replayGate, REPLAY_SPEEDS } from './sim/replay.js';
import { GF, loadGhost } from './sim/ghost.js';
import { repaintMaterials } from './view/accentpaint.js';
import { loadSettings, saveSettings, aimFor, mutedWhenAway } from './settings.js';
import { TUNE } from './sim/config.js';
import { RANKS } from './sim/style.js';
import { LEVELS } from './sim/levels.js';
import { PUZZLES, MOVE_LABEL } from './sim/puzzles.js';
import { ARENAS, SURV, loadSurvivalBest, saveSurvivalBest } from './sim/survival.js';
import { STORMS, UPGRADES, pickUpgrade, loadStormBest, saveStormBest, xpFor } from './sim/inkstorm.js';
import { showStormList, showStormIntro, updateStormStrip, showPick, hidePick, showOverrun } from './view/stormui.js';
import { showPuzzleList, puzzleLabel, showPuzzleIntro, hidePuzzleIntro, updateRuleStrip, showArenaList, showArenaIntro, updateSurvivalStrip, showSurvived } from './view/puzzleui.js';
// every playable level: the tutorials and stages, then the puzzles
const ALL = [...LEVELS, ...PUZZLES, ...ARENAS, ...STORMS];
const isPuzzle = i => i >= LEVELS.length && i < LEVELS.length + PUZZLES.length;
// a real puzzle has no ghost, replay or Watch (times only); Practice levels have them like stages
const isArena = i => i >= LEVELS.length + PUZZLES.length && i < LEVELS.length + PUZZLES.length + ARENAS.length;
const isStorm = i => i >= LEVELS.length + PUZZLES.length + ARENAS.length;
import { loadBest } from './sim/run.js';
import { createWorld, stepWorld, restart, setPaused } from './sim/world.js';

{
  const $ = id => document.getElementById(id);
  let storage = null;
  try { storage = localStorage; } catch { storage = null; }
  // the accent colour is set before anything is drawn, so everything is made in it from the start
  setAccent(loadAccent(storage)); applyCss();
  const settings = loadSettings(storage);

  const canvas = $('game');
  const view = createScene(canvas);
  const cam = createFpCam(view.camera, settings);
  const arms = createViewmodel(view.M);
  arms.onCue = name => audio.play(name);   // inspect sounds
  const film = createFilm();
  const fx = createFx(view.scene, view.camera);
  const motes = createMotes(view.scene);
  const audio = createAudio();
  const music = createMusic(audio);
  // ---------- accent colour: a wheel on the main screen; changing it repaints the game live ----------
  onAccent((now, was) => repaintMaterials([view.scene, arms.scene], Object.values(view.M), was, now));
  createAccentUI(storage);
  createModeTabs(storage);
  // ---------- customisation: what each hand holds, and the colour ----------
  // the theme the page opened with paints the page too: colours, font, and GRASSLINE's own name
  {
    const root = document.documentElement; root.dataset.theme = LOOK.id;
    for (const [k, v] of Object.entries(LOOK.css || {})) { if (k === 'color-scheme') root.style.colorScheme = v; else root.style.setProperty(k, v); }
    if (LOOK.title) {
      const h = document.querySelector('#menu h1') || document.querySelector('h1');
      if (h) { h.replaceChildren(LOOK.title.text[0], Object.assign(document.createElement('span'), { textContent: LOOK.title.text[1] })); }
      root.style.setProperty('--title-a', LOOK.title.colour); root.style.setProperty('--title-b', '#2f6b1a');
      document.title = LOOK.title.text.join('');
      const tag = document.querySelector('.presents'); if (tag) tag.textContent = '// SPEED · LEAF · KILL';
    }
  }
  let themeId = LOOK.id;
  let stepRun = 0, birdT = 3;
  const applyTheme = () => view.post.setTheme(themeId, { glow: settings.quality !== 'low' });
  const switchTheme = id => { if (needsReload(themeId, id)) { location.reload(); return; } themeId = id; applyTheme(); };
  const customUI = createCustomUI({ storage, arms, onClose: () => hud.show('menu', true), onTheme: switchTheme, onLooks: () => { cos = wearing(); applyCosmetics(); } });

  // ---------- jukebox: each stage's own track, or one track for every stage ----------
  let jukebox = loadJukebox(storage);
  const jbox = $('jukebox');
  { const o = document.createElement('option'); o.value = 'stage'; o.textContent = 'Each stage and mode’s own music'; jbox.append(o); }
  for (const [group, list] of [['Full songs', TRACKS.filter(t => !t.loop)], ...['calm', 'happy', 'upbeat', 'dark', 'heavy', 'boss'].map(m => [`${m[0].toUpperCase()}${m.slice(1)} loops`, TRACKS.filter(t => t.mood === m)])]) {
    const g = document.createElement('optgroup'); g.label = group;
    for (const t of list) { const o = document.createElement('option'); o.value = t.id; o.textContent = `${t.name} · ${t.blurb}`; g.append(o); }
    jbox.append(g);
  }
  jbox.value = jukebox;
  jbox.addEventListener('change', () => {
    jukebox = jbox.value; saveJukebox(jukebox, storage);
    audio.unlock();
    // preview: the chosen track's intro (or, for 'each stage', the track of the last stage you played)
    music.setTrack(trackFor(world ? world.index : 3), true);
  });
  // each mode's own music, unless the jukebox names one track for everything
  let stormPick = 0;
  function trackFor(i) {
    if (jukebox !== 'stage') return resolveTrack(jukebox, i);
    if (isStorm(i)) return modeTrack('storm', stormPick);
    if (isArena(i)) return modeTrack('survival', i - LEVELS.length - PUZZLES.length);
    if (isPuzzle(i)) return modeTrack('puzzle', i - LEVELS.length);
    return resolveTrack(jukebox, i);
  }
  /** mid-run changes: a boss theme while a Brute lives, heavier music once a survival run gets long */
  function moodSwitch(id) {
    if (jukebox !== 'stage' || id === music.track.id) return;
    music.setTrack(id, true); nowPlaying(id);
  }
  let nowT = 0;
  function nowPlaying(id) {
    const el = $('nowPlaying'), t = trackById(id);
    el.textContent = `♪ ${t.name}`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(nowT); nowT = setTimeout(() => el.classList.remove('on'), 3200);
  }
  const hud = createHud();
  const ghostView = createGhostView(view.scene);
  // cosmetic items (cosmetics.js): looks and sounds only, read from the loadout on this device
  const itemFx = createItemFx(view.scene, view.camera);
  // only what you own (from boxes) can be worn; tester mode (see tester.js) can wear everything
  const wearing = () => onlyWearable(loadCosmetics(storage), id => isTester() || loadOwned(storage).has(id));
  { const L = loadCosmetics(storage), fit = fitMastery(L, { L: arms.weaponIn('L'), R: arms.weaponIn('R') }); if (fit !== L) saveCosmetics(fit, storage); }   // a Mastery worn without its weapon (an older save) comes off
  let cos = wearing(), finisherT = 0;
  let shown = cos;   // the loadout on screen: yours, or while watching a replay, its runner's (never mixed)
  const speedLines = createSpeedLines(document.getElementById('speedlines'));
  function applyCosmetics(L = cos) {
    shown = L;
    arms.finishResolver = w => finishFor(L, w);
    for (const s of ['L', 'R']) arms.setFinish(s, finishFor(L, arms.weaponIn(s)));
    const w = worn(L); itemFx.setItems({ burst: w.burst, trail: w.trail }); speedLines.setStyle(w.trail); fx.setCleanKill(itemFx.cleanKill); fx.setNoSlash(() => !!(arms.finishOf('L') || arms.finishOf('R')));
    fx.setKillInk(() => FINISH_STYLE[arms.finishOf('R') || arms.finishOf('L')]?.ink ?? null);
    view.setGateStyle(L.gate);
  }
  let shownSkin;   // the ghost skin on the runner now (set each frame from whose ghost it is)
  applyCosmetics();
  addEventListener('storage', e => { if (e.key === 'inkline.cosmetics' || e.key === 'inkline.owned') { cos = wearing(); applyCosmetics(); } });   // worn or found in another tab
  let burst = 0; const heading = new THREE.Vector3();
  // rival: another player's ghost picked from a leaderboard; it stays for retries of that stage
  let rival = null;
  // ghostless: the stage was started with Play from its card, so no ghost runs (kept for retries of that stage)
  let ghostless = null;
  function applyGhostChoice() {
    if (rival && rival.level !== world.level.id) rival = null;
    if (ghostless && ghostless !== world.level.id) ghostless = null;
    if (rival) { world.ghost = rival.ghost; world.ghostIdx = 0; }
    else if (ghostless) { world.ghost = null; world.ghostIdx = 0; }
  }
  const onlineBoard = createBoard(ONLINE);
  const boardUI = createBoardUI({ board: onlineBoard, levels: LEVELS, puzzles: PUZZLES, puzzleLabel, storage, myTitle: () => worn(cos).title, onClose: () => openMenu(),
    modes: shownBoards([{ mode: 'survival', group: 'Survival', boards: ARENAS.map(l => ({ id: l.id, name: l.name })) }, { mode: 'swarm', group: 'Inkstorm', boards: STORMS.map(l => ({ id: l.id, name: l.name })) },
      { mode: 'cadence', group: 'Cadence', boards: TRACKS.filter(t => !t.room).map(t => ({ id: `cadence-${t.id}`, name: t.name })) }]),
    onRace: (levelId, ghost) => { const i = ALL.findIndex(l => l.id === levelId); if (i < 0) return; rival = { level: levelId, ghost }; ghostless = null; begin(i); },
    onWatch: (levelId, ghost, label) => { const i = ALL.findIndex(l => l.id === levelId); if (i >= 0) watch(i, ghost, label); } });
  let binds = loadBinds(storage);
  const input = createInput(canvas, settings, () => binds);
  // Cadence: the rhythm run (in development). A song's road is a level of its own, run in the game world; this keeps its
  // screen (score, rings, the how-to card and results) and keeps the run in time with the music
  const cadRings = createCadenceRings(view.scene);
  let cadSync = null, cadYaw = null;   // cadYaw: where the assist is turning the view   // song time minus run time, measured once the song is playing
  const cadHud = createCadenceHud({ storage,
    onStart: () => { audio.unlock(); if (world.cad) world.cad.assist = cadHud.assist; cadHud.started(); setPaused(world, !input.active); requestLock(); },
    onRetry: () => playCadence(world.cad.C.track),
    onBack: () => { cadHud.hide(); music.setFocus(1); audio.setSfxScale(1); mode = 'menu'; openMenu(); } });
  const CADENCE_LOUD = 1.8, CADENCE_SFX = 0.35;
  function playCadence(id) {
    const track = trackById(id); if (!track) return;
    audio.unlock(); document.getElementById('blackout')?.classList.remove('on');
    world = createWorld(makeCadenceLevel(track), storage);
    world.index = -1; world.aim = aimFor(settings.aimAssist);
    view.build(world); resetView(); cadSync = null;
    mode = 'play'; rival = null;
    music.setTrack(track.id, true); music.setMode('menu');   // quiet until you start: the song starts from the top on your first move
    music.setFocus(CADENCE_LOUD); audio.setSfxScale(CADENCE_SFX);   // the song is the game here: up front, the blades and hits under it
    settingsUI.close();
    for (const o of ['menu', 'results', 'pause', 'boards']) hud.show(o, false);
    film.iris('in', 0.5);
    cadHud.show(track);
    setPaused(world, true);
    try { document.exitPointerLock(); } catch { /* not locked */ }
  }
  const again = () => (world.cad ? playCadence(world.cad.C.track) : begin(world.index));
  // daily login rewards and the inventory (top right of the menu)
  const walletUI = createWalletUI({ storage, audio, board: onlineBoard, onTheme: switchTheme, onEquip: () => { cos = wearing(); const mw = masteryWeapon(cos); if (mw) customUI.wield(mw); applyCosmetics(); } });   // a Mastery puts its weapon in both hands
  // point at any item in a menu for a card with a live preview of what it does
  createItemPreview({ storage });
  // the controls list on the menu shows your keys
  function showBinds() {
    for (const el of document.querySelectorAll('kbd[data-act]')) el.textContent = bindLabel(binds, el.dataset.act);
  }
  showBinds();

  // 'menu' | 'play' | 'results' | 'replay'
  let mode = 'menu', world = null, deadT = 0;
  // ---------- watching a ghost in first person ----------
  let replay = null, replayFrom = 'menu';
  const rpBar = $('replayBar');
  function watch(i, ghost, label = 'Ghost') {
    if (!ghost) return;
    replayFrom = mode === 'results' ? 'results' : 'menu';
    rival = null; load(i);
    replay = createReplay(ghost, world.blocks, world.anchors); replay.label = label; replay.from = replayFrom; replay.g = replay.g || ghost;
    applyCosmetics(lookLoadout(ghost.look));   // the run as its runner wore it: finishes, kill bursts, trail, gate (an older run: the usual look for what it never kept)
    world.state = 'replay';
    mode = 'replay';
    try { document.exitPointerLock(); } catch { /* not locked */ }
    settingsUI.close();
    for (const o of ['menu', 'results', 'pause', 'boards']) hud.show(o, false);
    music.setMode('play'); film.iris('in', 0.5);
    $('rpWho').textContent = `Watching ${label} · ${ALL[i].name}`;
    setSpeed(1); rpBar.classList.add('show');
  }
  function setSpeed(s) { if (!replay) return; replay.speed = s; for (const b of rpBar.querySelectorAll('[data-speed]')) b.classList.toggle('on', Number(b.dataset.speed) === s); $('rpPause').textContent = s === 0 ? 'Play' : 'Pause'; if (s) replay.lastSpeed = s; }
  function restartReplay() { if (!replay) return; const r = replay; watch(world.index, r.g, r.label); replayFrom = r.from; replay.from = r.from; }
  function exitReplay() {
    if (mode !== 'replay') return;
    if (roomPreview) { endPreview(); load(world.index); mode = 'results'; roomUI.openLock(); return; }   // back to choosing, not the menu
    rpBar.classList.remove('show'); replay = null;
    applyCosmetics();   // back to your own trail
    load(world.index);
    openMenu();
  }
  function replayFrame(dt) {
    const r = stepReplay(replay, dt), P = world.player, b = P.body;
    world.prevPos = { x: r.x, y: r.y, z: r.z }; b.pos = { x: r.x, y: r.y, z: r.z }; b.vel = r.vel;
    b.onGround = !!(r.flags & GF.ground);
    P.dash = r.flags & GF.dash ? {} : null; P.lunge = r.flags & GF.lunge ? {} : null; P.slamming = !!(r.flags & GF.slam);
    P.grapple = r.hook ? { point: r.hook } : null;   // so the rope is drawn
    world.time = r.clock ?? replay.t; world.elapsed = replay.t;   // the timer shows the run's clock: bonus kills take time off it
    for (const ev of r.events) {
      try {
        if (ev === 'kill') {
          const e = enemyCutAt(world.enemies, b.pos);
          if (e) { e.alive = false; safely(handle, { type: 'kill', enemy: e, via: 'lunge' }); }
          if (!world.gateOpen && world.enemies.every(x => !x.alive || x.bonus)) { world.gateOpen = true; safely(handle, { type: 'gateOpen' }); }
        } else if (ev === 'gateOpen') { /* below */ } else if (ev === 'grapple' || ev === 'bonus') audio.play(ev);
        else safely(handle, { type: ev });
      } catch { /* a replayed event the effects could not draw: skip it */ }
    }
    // the exit opens when the run's did (any enemy the kills above missed was down by then: take it away too)
    if (!world.gateOpen && replayGate(r.events, b.pos, world.level.gate)) {
      for (const e of world.enemies) if (e.alive && !e.bonus) e.alive = false;
      world.gateOpen = true; safely(handle, { type: 'gateOpen' });
    }
    const end = ghostEndTime(replay.g);
    $('rpTime').textContent = `${fmt(world.time)} / ${fmt(replay.g.time || end)}`;
    $('rpFill').style.width = `${(replay.t / end) * 100}%`;
    if (r.done && replay.speed) setSpeed(0);
    return r;
  }
  for (const b of rpBar.querySelectorAll('[data-speed]')) b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  $('rpPause').addEventListener('click', () => { if (!replay) return; if (replay.speed) setSpeed(0); else { if (replay.t >= ghostEndTime(replay.g)) restartReplay(); setSpeed(replay.lastSpeed || 1); } });
  $('rpRestart').addEventListener('click', restartReplay);
  $('rpExit').addEventListener('click', exitReplay);
  addEventListener('keydown', e => {
    if (mode !== 'replay' || roomClip) return;   // a tournament clip plays straight through
    if (e.code === 'Escape') exitReplay();
    else if (e.code === 'Space') { e.preventDefault(); $('rpPause').click(); }
    else if (e.code === 'KeyR') restartReplay();
  });
  // ---------- tournament rooms (view/roomui.js): the game starts their race, stops it, and plays their clips ----------
  let roomClip = false, hurryShown = false, roomPreview = false;   // roomPreview: watching one of your own runs from Lock in, mid-race
  const ROOM_STAGES = roomStages(LEVELS, PUZZLES);   // every stage and puzzle, tutorials and practice included
  function endPreview() { roomPreview = false; rpBar.classList.remove('show'); replay = null; applyCosmetics(); }
  function roomStop() {
    if (roomPreview) endPreview();
    clearTimeout(finisherT); itemFx.stopFinisher(); hideFinisherBanner();
    hud.show('results', false); hud.show('pause', false); hidePuzzleIntro();
    if (world) setPaused(world, true);
    mode = 'menu'; music.setMode('menu');
    try { document.exitPointerLock(); } catch { /* not locked */ }
  }
  const roomUI = createRoomUI({ board: onlineBoard, online: ONLINE, audio, music, stages: ROOM_STAGES, storage,
    getName: () => boardUI.name, setName: n => boardUI.setName(n), local: new URLSearchParams(location.search).has('roomlocal'),
    hooks: {
      raceStart(stageId) {
        const i = ALL.findIndex(l => l.id === stageId); if (i < 0) return;
        document.body.classList.add('inRoomRace'); hurryShown = false;
        rival = null; ghostless = stageId; hud.show('menu', false);
        begin(i); music.setTrack(ROOM_MUSIC.race, true);
      },
      raceEnd() { document.body.classList.remove('inRoomRace'); $('roomHurry').classList.remove('on'); ghostless = null; roomStop(); },
      playClip(stageId, ghost, label) {
        const i = ALL.findIndex(l => l.id === stageId); if (i < 0) return;
        if (roomPreview) endPreview();
        roomClip = true; rpBar.classList.add('roomClip'); hud.show('menu', false);
        watch(i, ghost, label);
      },
      watchOwn(stageId, ghost, label) {   // one of your runs, from Lock in: the replay bar's Back returns to Lock in
        const i = ALL.findIndex(l => l.id === stageId); if (i < 0) return;
        roomPreview = true; hud.show('results', false);
        watch(i, ghost, label);
      },
      clipLeft: () => (mode === 'replay' && replay ? ghostEndTime(replay.g) - replay.t : null),   // seconds to the replay's last frame
      stopClip() {
        if (mode === 'replay') { rpBar.classList.remove('show'); replay = null; applyCosmetics(); }
        roomClip = false; rpBar.classList.remove('roomClip'); mode = 'menu';
      },
      leave() { document.body.classList.remove('inRoomRace'); openMenu(); },
      backToRace() { if (mode === 'results') hud.show('results', true); },
    } });
  $('menuRoom').addEventListener('click', () => { audio.unlock(); audio.play('uiTap'); hud.show('menu', false); roomUI.open(); });
  $('resLock').addEventListener('click', () => { audio.play('uiTap'); hud.show('results', false); roomUI.openLock(); });
  /** the race clock under the timer, and the finish-up call at 5 minutes left */
  function roomClockFrame() {
    // shown the whole race, whatever screen you're on (playing, results, locked in and waiting)
    const st = roomUI.inRoom ? roomUI.match?.state : null, on = !!(st && st.phase === 'race' && roomUI.endsAt);
    document.body.classList.toggle('roomClockOn', on);
    if (!on) return;
    const left = roomUI.endsAt - Date.now(), s = Math.max(0, Math.ceil(left / 1000));
    const c = $('roomClock'), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, lbl = `Tournament · ${st.raceMins} min`;
    if (c.lastChild.textContent !== text) c.lastChild.textContent = text;
    if (c.firstChild.textContent !== lbl) c.firstChild.textContent = lbl;
    c.classList.toggle('hurry', left <= Math.min(300000, st.raceMins * 60000 / 2)); c.classList.toggle('last', left <= 10000);
    if (!roomUI.racing) return;
    if (!hurryShown && left <= 300000 && left > 295000 && roomUI.match?.state.raceMins > 5) { hurryShown = true; audio.play('finishUp'); $('roomHurry').classList.add('on'); setTimeout(() => $('roomHurry').classList.remove('on'), 3500); }
  }
  const hot = window.claude?.hot;

  let saveTimer = 0;
  const updateAway = () => audio.setAway(mutedWhenAway(settings, { hidden: document.hidden, focused: document.hasFocus() }));
  addEventListener('blur', updateAway); addEventListener('focus', updateAway); document.addEventListener('visibilitychange', updateAway);
  function applySettings(save = true) {
    audio.setVolumes(settings);
    updateAway();
    film.setStrength(settings.filmEffects);
    view.setQuality(settings.quality); applyTheme();
    if (world) world.aim = aimFor(settings.aimAssist);
    if (save) { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveSettings(settings, storage), 250); }
  }
  const settingsUI = createSettingsUI(settings, () => applySettings(), {
    get: () => binds,
    set: b => { binds = b; saveBinds(binds, storage); showBinds(); },
    captureNext: fn => input.captureNext(fn),
    cancelCapture: () => input.cancelCapture(),
  });

  function resetView() {
    input.setView(Math.PI, -0.02);
    cam.reset(); arms.reset(); fx.clear(); itemFx.clear(); deadT = 0;
  }
  function load(i) {
    cadHud.hide(); music.setFocus(1); audio.setSfxScale(1);
    world = createWorld(ALL[i], storage);
    world.index = i;
    world.lookOf = () => lookOf(cos);   // what you wear as you finish goes into the ghost, so anyone watching or racing your run sees it that way
    world.aim = aimFor(settings.aimAssist);
    view.build(world);
    resetView();
    hot?.snapshot?.(() => ({ level: world.index }));
  }
  // any restart brings the picture back: restarting while the death iris is closing used to leave it shut (black)
  function doRestart() { restart(world); applyGhostChoice(); world.aim = aimFor(settings.aimAssist); resetView(); film.open(0.35); }

  let shownFor = -1;
  function begin(i) {
    clearTimeout(finisherT); itemFx.stopFinisher();
    if (shown !== cos) applyCosmetics();   // straight from a replay: back in your own look
    audio.unlock(); document.getElementById('blackout')?.classList.remove('on');
    if (i !== world.index) load(i); else doRestart();
    view.hideGate(false); hideFinisherBanner();
    applyGhostChoice();
    mode = 'play';
    stormPick = Math.floor(Math.random() * 1e6);
    const track = trackFor(i), changed = track !== music.track.id;
    music.setTrack(track);
    music.setMode('play');
    if (changed || i !== shownFor) { nowPlaying(track); shownFor = i; }
    film.iris('in', 0.5);
    settingsUI.close();
    hud.show('menu', false); hud.show('results', false); hud.show('pause', false);
    // a puzzle you have not just been playing stops on a card that explains it; Start captures the mouse
    if ((isPuzzle(i) || isArena(i) || isStorm(i)) && introFor !== i) {
      introFor = i; setPaused(world, true);
      try { document.exitPointerLock(); } catch { /* not locked */ }
      const go = () => { setPaused(world, !input.active); requestLock(); };
      if (isStorm(i)) showStormIntro(ALL[i], loadStormBest(ALL[i].id, storage), go);
      else if (isArena(i)) showArenaIntro(ALL[i], loadSurvivalBest(ALL[i].id, storage), go);
      else showPuzzleIntro(ALL[i], PUZZLES.slice(0, i - LEVELS.length + 1).filter(p => !!p.puzzle.practice === !!ALL[i].puzzle.practice).length, go);
      return;
    }
    // stay paused until the mouse is actually captured; show the pause card if that is refused
    setPaused(world, !input.active);
    requestLock();
  }
  let introFor = -1;
  let lockTimer = 0;
  let lockRefused = false;   // this page will not capture the mouse (some embedded browsers refuse)
  function showPause() {
    $('pauseNote').hidden = !lockRefused; input.setFree(false); setPaused(world, true); hud.show('pause', true); music.setMode('pause'); }
  /**
   * capture failed. If it has worked on this page before, this is a passing refusal (Chrome makes you wait
   * about a second after Esc): stay on the pause card so the mouse never wanders out mid-run; a click retries.
   * Only a page that has never allowed capture (an embedded copy) falls back to playing with a free mouse.
   */
  function playFree() {
    if (mode !== 'play' || input.st.locked || settingsUI.isOpen) return;
    if (input.st.everLocked) { showPause(); return; }
    lockRefused = true;
    input.setFree(true); setPaused(world, false); hud.show('pause', false); music.setMode('play');
  }
  function requestLock() {
    input.lock();
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => { if (mode === 'play' && !input.st.locked) playFree(); }, 400);
  }
  input.onEscape(() => { if (mode === 'play' && !world.storm?.picking && !cadHud.howOpen && !customUI.isOpen) showPause(); });
  function openMenu() {
    cadHud.hide(); music.setFocus(1); audio.setSfxScale(1);
    walletUI.menuOpened();
    mode = 'menu'; introFor = -1; hidePuzzleIntro(); hidePick();
    music.setMode('menu');
    hud.show('results', false); hud.show('pause', false);
    try { document.exitPointerLock(); } catch { /* not locked */ }
    const pick = i => { rival = null; if (world && i === world.index) load(i); begin(i); };
    // a stage opens its card: Play (no ghost), Race my best, and the leaderboard with Race / Watch
    const card = i => {
      const l = ALL[i], best = loadBest(l.id, storage), own = loadGhost(l.id, storage);
      const label = l.tutorial ? `T${i + 1}. ${l.name}` : l.race ? l.name : `${LEVELS.slice(0, i + 1).filter(x => !x.tutorial && !x.race).length}. ${l.name}`;
      hud.show('menu', false);
      boardUI.openLevel(l, label, best, {
        onPlay: () => { rival = null; ghostless = l.id; if (world && i === world.index) load(i); begin(i); },
        onRaceSelf: own ? () => { rival = null; ghostless = null; if (world && i === world.index) load(i); begin(i); } : null,
        onBack: () => openMenu(),
      });
    };
    hud.showLevelSelect(LEVELS, LEVELS.map(l => loadBest(l.id, storage)), card);
    // a puzzle opens its card too: its leaderboard, Play, and racing your best or others' ghosts
    const puzzleCard = k => {
      const l = PUZZLES[k], i = LEVELS.length + k, own = loadGhost(l.id, storage);
      hud.show('menu', false);
      boardUI.openLevel(l, `${puzzleLabel(PUZZLES, k)}. ${l.name}`, loadBest(l.id, storage), {
        onPlay: () => { rival = null; ghostless = l.id; pick(i); },
        onRaceSelf: own ? () => { rival = null; ghostless = null; pick(i); } : null,
        onBack: () => openMenu(),
      });
    };
    showPuzzleList(PUZZLES, PUZZLES.map(l => loadBest(l.id, storage)), puzzleCard);
    showArenaList(ARENAS, ARENAS.map(a => loadSurvivalBest(a.id, storage)), k => pick(LEVELS.length + PUZZLES.length + k));
    showStormList(STORMS, STORMS.map(a => loadStormBest(a.id, storage)), k => pick(LEVELS.length + PUZZLES.length + ARENAS.length + k));
    showCadenceList(TRACKS.filter(t => !t.room), storage, id => playCadence(id));
  }
  function finish() {
    if (world.cad) {
      mode = 'results'; music.setMode('menu'); try { document.exitPointerLock(); } catch { /* not locked */ }
      const r = cadHud.results(world.cad);
      walletUI.earn('song', { song: world.cad.C.track, grade: r.rank, assist: r.assist, failed: r.rank === 'F' });
      boardUI.onFinish(world.level, r, document.getElementById('cdBoard'));
      return;
    }
    mode = 'results';
    music.setMode('menu');
    try { document.exitPointerLock(); } catch { /* not locked */ }
    // coins for a stage run (puzzles pay once for a clear instead, on the menu's rewards card)
    if (world.result && world.index < LEVELS.length && world.level.medals) walletUI.earn('run', { course: world.level.id, gold: world.level.medals.gold, time: world.result.time, prev: world.result.prev });
    // a Mythic set plays its finisher first (unless finishers are off), then the card; any key or click (after a moment) skips to the card and
    // Restart to a new run, and either way showFinish() runs first, so the run always posts
    if (cos.mythic && world.result && settings.finishers) {
      mode = 'finisher'; finisherAt = performance.now(); view.hideGate(true); itemFx.finisher(cos.mythic, world); audio.mythic(cos.mythic, 'finish');
      showFinisherBanner(cos.mythic, itemById(cos.mythic)?.name || '', finisherMs(cos.mythic));
      const w0 = world; clearTimeout(finisherT);
      for (const [ms, k] of FINISHER[cos.mythic]?.kicks || []) setTimeout(() => { if (world === w0 && mode === 'finisher') fx.kick(k * settings.shake); }, ms);
      finisherT = setTimeout(() => endFinisher(w0), finisherMs(cos.mythic));
      return;
    }
    showFinish();
  }
  // when each finisher lands its big hits (ms, strength), for the screen shake
  const finisherMs = id => FINISHER[id]?.ms || 2800;   // each finisher's length and big hits: finisherplan.js
  // any key or mouse button skips a finisher to the card
  // (not in its first third of a second: you are often still pressing keys or clicking as you cross the line)
  let skippedFinisher = false, finisherAt = 0;
  const skipFinisher = () => { if (mode === 'finisher' && performance.now() - finisherAt > 350) { skippedFinisher = true; endFinisher(world); } };
  addEventListener('keydown', e => { if (!e.repeat && e.code !== 'Escape') skipFinisher(); }, true);
  addEventListener('pointerdown', skipFinisher, true);
  function endFinisher(w0) {
    clearTimeout(finisherT); hideFinisherBanner(); itemFx.stopFinisher();
    if (world === w0 && mode === 'finisher') { mode = 'results'; showFinish(); }
  }
  function showFinish() {
    if (roomUI.racing && world.result) roomUI.onRun(world.result);   // a tournament run: kept for Lock in
    const hasNext = isPuzzle(world.index) ? world.index < LEVELS.length + PUZZLES.length - 1 : world.index < LEVELS.length - 1 && !ALL[world.index + 1].race && !world.level.race;
    hud.showResults(world.result, world.level, world.best, hasNext);
    cardFinish(document.querySelector('#results .card'), settings.finishers ? cos.gate : null, world.result?.time ? fmt(world.result.time) : '', n => audio.play(n));
    boardUI.onFinish(world.level, { ...world.result, rank: RANKS[world.result.topRank]?.letter });
    if (world.result) walletUI.collectFor(world.level.id);   // its first clear, medal, Ace star or puzzle clear, paid now
  }
  function openSettings(from) {
    audio.unlock();
    hud.show(from, false);
    settingsUI.open(() => hud.show(from, true));
  }

  canvas.addEventListener('click', () => { if (mode === 'play' && !input.active && !settingsUI.isOpen) { audio.unlock(); requestLock(); } });
  // in free mode a click still tries to capture the mouse, so play upgrades to full capture when the page allows it
  canvas.addEventListener('click', () => { if (mode === 'play' && input.st.free) input.lock(); });
  // anywhere on the pause card resumes, except its other buttons
  $('pause').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (btn && btn.id !== 'resumeBtn') return;
    audio.unlock(); music.setMode('play'); requestLock();
  });
  document.addEventListener('pointerlockerror', () => { clearTimeout(lockTimer); playFree(); });
  $('pauseRestart').addEventListener('click', () => again());
  $('pauseMenu').addEventListener('click', openMenu);
  $('pauseSettings').addEventListener('click', () => openSettings('pause'));
  $('pauseCustom').addEventListener('click', () => { audio.unlock(); hud.show('pause', false); customUI.open(() => hud.show('pause', true)); });
  $('menuSettings').addEventListener('click', () => openSettings('menu'));
  // fullscreen: a button on the menu and pause screens
  const canFull = !!document.documentElement.requestFullscreen;
  const fullLabel = () => { for (const b of document.querySelectorAll('.fullBtn')) { b.hidden = !canFull; b.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; } };
  function toggleFull() {
    if (!canFull) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
  document.addEventListener('fullscreenchange', fullLabel); fullLabel();
  $('menuFull').addEventListener('click', toggleFull);
  $('pauseFull').addEventListener('click', toggleFull);
  $('menuCustom').addEventListener('click', () => { audio.unlock(); hud.show('menu', false); customUI.open(); });
  $('menuBoards').addEventListener('click', () => { hud.show('menu', false); boardUI.open(); });
  $('resRetry').addEventListener('click', () => again());
  const nextIndex = () => isArena(world.index) || isStorm(world.index) || world.level.race ? world.index : Math.min((isPuzzle(world.index) ? LEVELS.length + PUZZLES.length : LEVELS.findIndex(l => l.race)) - 1, world.index + 1);   // the race is never 'next'
  $('resNext').addEventListener('click', () => begin(nextIndex()));
  $('resMenu').addEventListener('click', openMenu);
  $('resWatch').addEventListener('click', () => { if (world.result?.ghost) watch(world.index, world.result.ghost, 'your run'); });
  // the first click anywhere starts the menu music (browsers block sound until then)
  addEventListener('pointerdown', () => { audio.unlock(); if (mode !== 'play') music.setMode('menu'); }, { once: true });
  // on the first real click (never on a bare page load): give your old posted runs the replays this browser kept for them
  addEventListener('pointerdown', () => setTimeout(() => boardUI.backfill(), 1500), { once: true });
  input.onLockChange(locked => {
    if (mode !== 'play') return;
    if (locked) { setPaused(world, false); hud.show('pause', false); music.setMode('play'); }
    else if (!settingsUI.isOpen && !input.st.free && !world.storm?.picking) showPause();
  });

  const SOUND = new Set(['breakWall', 'deflectSwing', 'parry', 'grappleJump', 'pierce', 'jump', 'airJump', 'strike', 'kill', 'whiff', 'dash', 'slam', 'slamLand', 'stomp', 'breakFloor', 'grapple', 'blocked', 'death', 'gateOpen', 'finish', 'noInk', 'land', 'mantle', 'bonus']);   // rankUp is played above, only for the higher ranks
  /** run an event handler; if it throws, log it and carry on, so the game never freezes on one bad event */
  function safely(fn, e) { try { fn(e); } catch (err) { console.error('event', e?.type, err); } }
  function handle(e) {
    if (SOUND.has(e.type) && !e.quiet) audio.play(e.type);
    fx.onEvent(e, world);
    if (['kill', 'strike', 'whiff', 'parry', 'pierce'].includes(e.type)) queueMicrotask(() => {   // after the arms pick the hand that swung
      const f = finishFor(shown, arms.weaponIn(arms.swingSide === 'both' ? 'R' : arms.swingSide));
      itemFx.onEvent({ ...e, side: arms.swingSide === 'L' ? 'L' : 'R' }, world, f);
      const mm = masteryMoment(e.type, f); if (mm) audio.mastery(f, mm);
      if (e.type === 'kill' && shown.mythic) audio.mythic(shown.mythic, 'kill');
      else if (e.type === 'strike' && shown.mythic) audio.mythic(shown.mythic, e.enemy ? 'hit' : 'swing');
      else if (e.type === 'whiff' && shown.mythic) audio.mythic(shown.mythic, 'swing');
    });
    const bk = e.type === 'slamLand' ? BURST.slam : BURST[e.type];
    if (bk) burst = Math.max(burst, bk);
    cam.onEvent(e, world);
    arms.onEvent(e);
    if (['strike', 'kill', 'whiff', 'pierce', 'deflectSwing'].includes(e.type) && !e.quiet) {
      // the hand(s) that swung add their weapon's own sound
      const hit = e.type === 'kill' || e.type === 'pierce', sides = arms.swingSide === 'both' ? ['L', 'R'] : [arms.swingSide];
      for (const s of sides) audio.weapon(movesetOf(arms.weaponIn(s)).sound, hit);
    }
    if (e.type === 'noInk') hud.noInk();
    // Cadence
    if (e.type === 'cadStart') { music.setTrack(world.cad.C.track, true); music.setMode('menu'); music.setMode('play'); cadSync = null; }
    if (e.type === 'cadHit') { cadHud.judge(e.grade); if (cos.sound) audio.playHit(cos.sound, e.grade, world.cad?.combo || 0); else audio.play(e.grade === 'perfect' || e.grade === 'great' ? 'cadHit' : 'cadGood'); }
    if (e.type === 'cadMiss') { cadHud.judge('miss'); audio.play('cadMiss'); }
    if (e.type === 'cadFall') { cadHud.hurt(0.6); audio.play('cadBump'); input.setView(e.yaw, -0.05); cam.reset(); }
    if (e.type === 'forbidden') { const rules = world.level.puzzle?.rules || world.level.survival?.rules || {}; audio.play('noInk'); hud.flash(rules[e.move] === 0 ? `No ${MOVE_LABEL[e.move]}` : `Out of ${MOVE_LABEL[e.move]}`, 0.7); }
    if (e.type === 'rankUp' && e.rank >= 3) audio.play('rankUp');
    if (e.type === 'gateOpen') hud.flash('EXIT OPEN', 1);
    if (e.type === 'bonus') hud.bonusFlash();
    if (e.type === 'bonus') hud.flash(`BONUS  \u2212${(TUNE.bonusTime * e.count).toFixed(1)}s`, 0.7);
    if (e.type === 'death' && world.storm) {
      const S = world.storm, run = { time: world.time, kills: S.kills, level: S.level }, was = loadStormBest(world.level.id, storage), improved = saveStormBest(world.level.id, run, storage);
      walletUI.earn('survive', { mode: 'inkstorm', secs: world.time });
      hud.flash('OVERRUN', 1);
      setTimeout(() => { if (mode !== 'play' || !world.storm || world.state !== 'dead') return; mode = 'results'; music.setMode('menu'); try { document.exitPointerLock(); } catch { /* not locked */ } showOverrun(world.level, run, improved ? run : was, improved); boardUI.onFinish(world.level, { improved, time: run.time, kills: run.kills }); }, 900);
    } else if (e.type === 'death' && world.surv) {
      const t = world.time, best = loadSurvivalBest(world.level.id, storage), improved = saveSurvivalBest(world.level.id, t, storage);
      walletUI.earn('survive', { mode: 'survival', secs: t });
      hud.flash(e.cause === 'fall' ? 'FELL' : 'CAUGHT', 1);
      setTimeout(() => { if (mode !== 'play' || !world.surv || world.state !== 'dead') return; mode = 'results'; music.setMode('menu'); try { document.exitPointerLock(); } catch { /* not locked */ } showSurvived(world.level, t, improved ? t : best, improved, world.surv.wave, world.surv.kills); boardUI.onFinish(world.level, { improved, time: t, kills: world.surv.kills }); }, 900);
    } else if (e.type === 'death') { hud.flash(e.cause === 'fall' ? 'FELL' : e.cause === 'wave' ? 'SWEPT' : 'HIT', 0.6); deadT = 0.5; film.iris('out', 0.4); }
    if (e.type === 'bounce') audio.play(e.big ? 'bounceBig' : 'bounce');
    if (e.type === 'hookSnap' || e.type === 'hookWait' || e.type === 'spit' || e.type === 'caught') audio.play(e.type);
    if (e.type === 'lockOn' || e.type === 'bolt') audio.play(e.type);   // puzzle hazards
    if (e.type === 'drum') { const q = world.player.body.pos; if (Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < 30) audio.play('drum'); }   // only drummers whose rings can reach you
    if (e.type === 'slamWait' || e.type === 'strikeWait' || e.type === 'deflectWait') audio.play('hookWait');
    // survival: waves, events, camping and the floor giving way
    if (e.type === 'wave') { hud.flash(`WAVE ${e.n}`, 1.1); audio.play('rankUp'); }
    if (e.type === 'waveClear') hud.flash('WAVE CLEAR', 1);
    if (e.type === 'camping') { hud.flash('KEEP MOVING', 1.2); audio.play('surge'); }
    if (e.type === 'surge') { hud.flash({ blackout: 'BLACKOUT', lowGravity: 'LOW GRAVITY', hunt: 'THE HUNT' }[e.kind] || 'SURGE', 1.4); audio.play('surge'); }
    if (e.type === 'tileCrack') audio.play('tileCrack');
    if (e.type === 'surge' || e.type === 'surgeEnd') $('blackout').classList.toggle('on', e.type === 'surge' && e.kind === 'blackout');
    if (e.type === 'tileFall') audio.play('breakFloor');
    if (e.type === 'spawn' && Math.random() < 0.5) audio.play('spawn');
    if (e.type === 'bruteSpawn') moodSwitch(modeTrack('boss', world.storm.kills));
    if (e.type === 'kill' && e.enemy?.type === 'brute' && !world.enemies.some(x => x.alive && x.type === 'brute')) moodSwitch(modeTrack('storm', stormPick + 1 + world.storm.kills));
    if (['inkShot', 'charge', 'levelUp', 'chest', 'hurt', 'bruteSpawn', 'hitBrute', 'dashWait'].includes(e.type)) audio.play(e.type);
    if (e.type === 'hurt') hud.flash(`${'\u2665'.repeat(Math.max(0, e.hp))}`, 0.5);
    if (e.type === 'pick') {   // a level or a chest: the run waits while you choose
      try { document.exitPointerLock(); } catch { /* not locked */ }
      showPick(e, UPGRADES, id => { if (pickUpgrade(world, id)) { hidePick(); requestLock(); } });
    }
  }

  const start = (data = {}) => {
    load(Number.isInteger(data.level) && ALL[data.level] ? data.level : 0);
    applySettings(false);
    $('loading').remove();
    openMenu();
    requestAnimationFrame(frame);
  };
  addEventListener('resize', () => arms.resize()); arms.resize();
  // handle for debugging in the console
  globalThis.inkline = { room: roomUI, arms, view, audio, itemFx, ghostView, wallet: walletUI, cosmetics: { get: () => cos, set(L) { cos = L; applyCosmetics(); } }, get world() { return world; }, get mode() { return mode; }, input, begin, settings, music, handle: e => handle(e), watch: (i, g, l) => watch(i, g, l), get replay() { return replay; }, get cadSync() { return cadSync; } };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    roomClockFrame();
    const t = now / 1000;
    // Cadence's assist turns the view along the road (the way it walks you), smoothly
    if (mode === 'play' && world.cad?.assist && world.state === 'running') {
      const v = world.player.body.vel;
      if (Math.hypot(v.x, v.z) > 1) {
        const want = Math.atan2(v.x, v.z);
        if (cadYaw === null) cadYaw = want;
        cadYaw += Math.atan2(Math.sin(want - cadYaw), Math.cos(want - cadYaw)) * (1 - Math.exp(-6 * dt));
        input.setView(cadYaw, -0.06);
      }
    } else cadYaw = null;
    const inp = input.frame(dt);
    let rp = null;
    if (mode === 'replay') rp = replayFrame(dt);
    else if (mode === 'play') {
      if (inp.restart) { if (world.cad) { again(); requestAnimationFrame(frame); return; } doRestart(); }
      if (inp.inspect && !world.paused) arms.inspect();
      // Cadence keeps the run on the song's own clock, so what you see is what you hear (a pause or a hitch re-measures)
      let stepDt = dt;
      if (world.cad && world.state === 'running' && !world.paused) {
        const st = music.songTime();
        if (st !== null) {
          // after a pause or a long hitch, take the gap as the new offset and step as usual
          if (cadSync === null || Math.abs(st - cadSync - (world.elapsed + dt)) > 0.25) cadSync = st - (world.elapsed + dt);
          stepDt = Math.max(0, Math.min(0.1, st - cadSync - world.elapsed));
        }
      }
      for (const e of stepWorld(world, inp, stepDt)) safely(handle, e);
      if (world.state === 'dead' && deadT > 0) { deadT -= dt; if (deadT <= 0) doRestart(); }
      if (world.state === 'finished') finish();
    } else if (mode === 'finisher') {
      if (inp.restart) { endFinisher(world); begin(world.index); }
      else if ((inp.enter || inp.next) && performance.now() - finisherAt > 350) endFinisher(world);
      skippedFinisher = false;
    } else if (mode === 'results' && skippedFinisher) {
      skippedFinisher = false;   // the press that skipped a finisher only shows the card (Restart still restarts)
      if (inp.restart && !world.cad) begin(world.index);
    } else if (mode === 'results') {
      if ((inp.restart || inp.enter) && !world.cad) begin(world.index);
      else if (inp.restart && world.cad) again();
      else if (inp.next && nextIndex() > world.index && !roomUI.racing) begin(nextIndex());
    }
    itemFx.update(dt, world);
    const s = fx.update(dt, world), shake = { x: s.x * settings.shake, y: s.y * settings.shake, r: (s.r || 0) * settings.shake, p: (s.p || 0) * settings.shake };
    const yaw = rp ? rp.yaw : input.st.yaw, pitch = rp ? rp.pitch : input.st.pitch;
    const look = cam.update(world, yaw, pitch, dt, shake);
    const feel = (mode === 'play' && world.state === 'running') || mode === 'replay' ? look.speedK : 0;
    music.setIntensity(feel * 1.2 + (world.player.lunge ? 0.3 : 0));
    audio.setWind(feel);
    motes.update(view.camera.position, world.player.body.vel, settings.speedLines ? feel : feel * 0.4);
    view.camera.updateMatrixWorld();
    view.sync(world, t);
    arms.update(world, view.camera, yaw, pitch, dt, t, look);
    // a ghost looks as its runner wore it when they set it: another player's in their skin and trail (older runs: plain),
    // your own best as you wore it then (an older best that kept no look: what you wear now)
    const gRec = rival ? rival.ghost?.look || { skin: null, trail: null } : world.ghost?.look;
    const gLook = gRec ? { skin: gRec.skin || null, trail: worn(lookLoadout(gRec)).trail || null } : { skin: cos.ghost || null, trail: worn(cos).trail || null };
    if (gLook.skin !== shownSkin) { shownSkin = gLook.skin; ghostView.setSkin(shownSkin); }
    const gm = ghostView.update(world, view.camera.position, dt, settings.ghost && mode === 'play' && !world.cad);
    itemFx.ghostTrail(gm ? gm.trail : null, dt, gLook.trail);
    cadRings.update(world.cad ? world : null, view.camera);
    if (world.cad) cadHud.update(world.cad, dt);
    if (world.storm) updateStormStrip(mode === 'play' ? world : null, xpFor);
    else if (world.surv) updateSurvivalStrip(mode === 'play' ? world : null, SURV); else updateRuleStrip(mode === 'play' ? world : null);
    if (world.surv && mode === 'play' && !world.surv.lateMusic && world.surv.t > SURVIVAL_LATE) { world.surv.lateMusic = true; moodSwitch(modeTrack('survivalLate', world.index)); }
    hud.update(world, view.camera, mode === 'play' || mode === 'replay' ? look.speedK : 0, dt, settings, gm);
    film.update(dt);
    // speed blur and lines, pulled toward where you are heading
    burst = Math.max(0, burst - dt * 2.8);
    const playing = (mode === 'play' && world.state === 'running') || (mode === 'replay' && replay?.speed > 0);
    const sl = speedLook({ speedK: playing ? look.speedK : 0, burst: playing ? burst : 0 }, settings);
    const v = world.player.body.vel;
    if (Math.hypot(v.x, v.y, v.z) > 2) heading.set(v.x, v.y * 0.5, v.z).normalize().multiplyScalar(20).add(view.camera.position).project(view.camera);
    else heading.set(0, 0, 0);
    const vp = vanishPoint(heading);
    view.post.set(settings.quality === 'low' ? { blur: 0, aberr: 0 } : sl, vp);
    speedLines.update(dt, sl.lines, vp);
    // footsteps on the theme's ground (grass, concrete; ink is silent), and birds in GRASSLINE's trees
    if (mode === 'play' && world.state === 'running') {
      const b = world.player.body, hs = Math.hypot(b.vel.x, b.vel.z);
      if (b.onGround && hs > 2.5) { stepRun += hs * dt; if (stepRun > 2.4) { stepRun = 0; audio.play('step'); } } else stepRun = 1.6;
    }
    if (LOOK.sfx === 'grass' && (birdT -= dt) <= 0) { birdT = 4 + Math.random() * 9; if (mode === 'play' || mode === 'menu') audio.play('bird'); }
    if (LOOK.sfx === 'concrete' && (birdT -= dt) <= 0) { birdT = 7 + Math.random() * 12; if (mode === 'play' || mode === 'menu') audio.play('city'); }   // the city, far off
    view.render((mode === 'play' && world.state !== 'dead') || mode === 'replay' ? arms : null);
    requestAnimationFrame(frame);
  }

  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
}
