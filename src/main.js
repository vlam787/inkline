import { createScene } from './view/scene.js';
import { createStickman } from './view/stickman.js';
import { createFollowCam } from './view/camera.js';
import { createInput } from './input.js';
import { LEVELS } from './sim/levels.js';
import { createWorld, stepWorld, restart, setPaused } from './sim/world.js';

{
  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const view = createScene(canvas);
  const man = createStickman();
  view.scene.add(man.group);
  const cam = createFollowCam(view.camera);
  const input = createInput(canvas);
  let storage = null;
  try { storage = localStorage; } catch { storage = null; }

  let world = null;
  function load(i) {
    world = createWorld(LEVELS[i], storage);
    world.index = i;
    view.build(world);
    input.st.yaw = Math.PI; input.st.pitch = -0.08;
    cam.snap();
  }
  function doRestart() { restart(world); input.st.yaw = Math.PI; input.st.pitch = -0.08; cam.snap(); }

  canvas.addEventListener('click', () => { if (!input.st.locked) input.lock(); });
  $('resumeBtn').addEventListener('click', () => input.lock());
  input.onLockChange(locked => {
    setPaused(world, !locked);
    $('pause').classList.toggle('show', !locked && world.state !== 'finished');
  });

  load(0);
  // handle for debugging in the console
  globalThis.inkline = { get world() { return world; }, input, load };
  $('loading').remove();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const t = now / 1000;
    const inp = input.frame();
    if (inp.restart) doRestart();
    const evs = stepWorld(world, inp, dt);
    for (const e of evs) if (e.type === 'land' || e.type === 'slamLand') man.land(e.type === 'slamLand' ? 1 : 0.5);
    cam.update(world, input.st.yaw, input.st.pitch, dt);
    view.sync(world, t);
    man.pose(world.player, t, dt);
    view.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
