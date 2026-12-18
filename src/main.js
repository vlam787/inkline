import { createScene } from './view/scene.js';
import { createFpCam } from './view/fpcam.js';
import { createViewmodel } from './view/viewmodel.js';
import { createFilm } from './view/film.js';
import { createFx } from './view/fx.js';
import { createAudio } from './view/audio.js';
import { createHud } from './view/hud.js';
import { createInput } from './input.js';
import { LEVELS } from './sim/levels.js';
import { loadBest } from './sim/run.js';
import { createWorld, stepWorld, restart, setPaused } from './sim/world.js';

{
  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const view = createScene(canvas);
  const cam = createFpCam(view.camera);
  const arms = createViewmodel(view.M);
  const film = createFilm();
  const fx = createFx(view.scene);
  const audio = createAudio();
  const hud = createHud();
  const input = createInput(canvas);
  let storage = null;
  try { storage = localStorage; } catch { storage = null; }

  // 'menu' | 'play' | 'results'
  let mode = 'menu', world = null, deadT = 0;
  const hot = window.claude?.hot;

  function resetView() {
    input.st.yaw = Math.PI; input.st.pitch = -0.02;
    cam.reset(); arms.reset(); fx.clear(); deadT = 0;
  }
  function load(i) {
    world = createWorld(LEVELS[i], storage);
    world.index = i;
    view.build(world);
    resetView();
    hot?.snapshot?.(() => ({ level: world.index }));
  }
  function doRestart() { restart(world); resetView(); }

  function begin(i) {
    audio.unlock();
    if (i !== world.index) load(i); else doRestart();
    mode = 'play';
    film.iris('in', 0.5);
    hud.show('menu', false); hud.show('results', false); hud.show('pause', false);
    // stay paused until the mouse is actually captured; show the pause card if that is refused
    setPaused(world, !input.st.locked);
    requestLock();
  }
  let lockTimer = 0;
  function requestLock() {
    input.lock();
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => { if (mode === 'play' && !input.st.locked) { setPaused(world, true); hud.show('pause', true); } }, 400);
  }
  function openMenu() {
    mode = 'menu';
    hud.show('results', false); hud.show('pause', false);
    try { document.exitPointerLock(); } catch { /* not locked */ }
    hud.showLevelSelect(LEVELS, LEVELS.map(l => loadBest(l.id, storage)), begin);
  }
  function finish() {
    mode = 'results';
    try { document.exitPointerLock(); } catch { /* not locked */ }
    const hasNext = world.index < LEVELS.length - 1;
    hud.showResults(world.result, world.level, world.best, hasNext);
  }

  canvas.addEventListener('click', () => { if (mode === 'play' && !input.st.locked) { audio.unlock(); requestLock(); } });
  // anywhere on the pause card resumes, except its other buttons
  $('pause').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (btn && btn.id !== 'resumeBtn') return;
    audio.unlock(); requestLock();
  });
  document.addEventListener('pointerlockerror', () => { if (mode === 'play') { setPaused(world, true); hud.show('pause', true); } });
  $('pauseRestart').addEventListener('click', () => begin(world.index));
  $('pauseMenu').addEventListener('click', openMenu);
  $('resRetry').addEventListener('click', () => begin(world.index));
  $('resNext').addEventListener('click', () => begin(Math.min(LEVELS.length - 1, world.index + 1)));
  $('resMenu').addEventListener('click', openMenu);
  input.onLockChange(locked => {
    if (mode !== 'play') return;
    setPaused(world, !locked);
    hud.show('pause', !locked);
  });

  const SOUND = new Set(['jump', 'airJump', 'strike', 'kill', 'whiff', 'dash', 'slam', 'slamLand', 'breakFloor', 'grapple', 'blocked', 'death', 'gateOpen', 'finish', 'noInk', 'land']);
  function handle(e) {
    if (SOUND.has(e.type)) audio.play(e.type);
    fx.onEvent(e, world);
    cam.onEvent(e, world);
    arms.onEvent(e);
    if (e.type === 'noInk') hud.noInk();
    if (e.type === 'gateOpen') hud.flash('THE END is open!', 1);
    if (e.type === 'death') { hud.flash(e.cause === 'fall' ? 'yikes!' : 'kaboom!', 0.6); deadT = 0.5; film.iris('out', 0.4); }
  }

  const start = (data = {}) => {
    load(Number.isInteger(data.level) && LEVELS[data.level] ? data.level : 0);
    $('loading').remove();
    openMenu();
    requestAnimationFrame(frame);
  };
  // handle for debugging in the console
  addEventListener('resize', () => arms.resize()); arms.resize();
  globalThis.inkline = { get world() { return world; }, get mode() { return mode; }, input, begin };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const t = now / 1000;
    const inp = input.frame();
    if (mode === 'play') {
      if (inp.restart) doRestart();
      for (const e of stepWorld(world, inp, dt)) handle(e);
      if (world.state === 'dead' && deadT > 0) { deadT -= dt; if (deadT <= 0) { doRestart(); film.iris('in', 0.35); } }
      if (world.state === 'finished') finish();
    } else if (mode === 'results') {
      if (inp.restart || inp.enter) begin(world.index);
      else if (inp.next && world.index < LEVELS.length - 1) begin(world.index + 1);
    }
    const shake = fx.update(dt, world);
    const look = cam.update(world, input.st.yaw, input.st.pitch, dt, shake);
    view.camera.updateMatrixWorld();
    view.sync(world, t);
    arms.update(world, view.camera, input.st.yaw, input.st.pitch, dt, t, look);
    hud.update(world, view.camera, mode === 'play' ? look.speedK : 0, dt);
    film.update(dt);
    const r = view.renderer;
    r.clear(); r.render(view.scene, view.camera);
    if (mode === 'play' && world.state !== 'dead') { r.clearDepth(); r.render(arms.scene, arms.camera); }
    requestAnimationFrame(frame);
  }

  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
}
