import { createScene } from './view/scene.js';
import { createStickman } from './view/stickman.js';
import { LEVELS } from './sim/levels.js';
import { createWorld } from './sim/world.js';

{
  const canvas = document.getElementById('game');
  const view = createScene(canvas);
  const man = createStickman();
  view.scene.add(man.group);
  const world = createWorld(LEVELS[0]);
  view.build(world);
  document.getElementById('loading').remove();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, p = world.player.body.pos;
    view.camera.position.set(p.x + 0.8, p.y + 2, p.z + 5);
    view.camera.lookAt(p.x, p.y + 0.6, p.z - 6);
    view.sync(world, t);
    man.pose(world.player, t, dt);
    view.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
