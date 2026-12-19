import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia ??= () => ({ matches: false });
const { createFpCam } = await import('../src/view/fpcam.js');

const fakeCamera = () => ({ fov: 90, position: { set() {} }, rotation: { set() {} }, updateProjectionMatrix() {} });
const worldAt = (vz, dash) => ({ state: 'running', alpha: 1, prevPos: { x: 0, y: 0.9, z: 0 },
  player: { body: { pos: { x: 0, y: 0.9, z: 0 }, vel: { x: 0, y: 0, z: vz }, onGround: true }, dash: dash ? {} : null, lunge: null, grapple: null } });

test('a restart mid-dash drops the speed view at once: no wide view or rush carried into the new run', () => {
  const camera = fakeCamera(), opts = { fov: 90, speedFov: true, headBob: 0.6, shake: 0.8 };
  const cam = createFpCam(camera, opts);
  cam.onEvent({ type: 'dash' }, worldAt(-35, true));
  for (let i = 0; i < 30; i++) cam.update(worldAt(-35, true), Math.PI, 0, 1 / 60);
  assert.ok(camera.fov > 105, `dashing widens the view: ${camera.fov}`);
  cam.reset();
  const look = cam.update(worldAt(0, false), Math.PI, 0, 1 / 60);
  assert.ok(Math.abs(camera.fov - 90) < 0.5, `fov right after restart ${camera.fov}`);
  assert.equal(look.speedK, 0);
});
