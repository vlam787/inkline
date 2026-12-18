import * as THREE from 'three';
import { rayHit } from '../sim/targeting.js';

const lerp = (a, b, k) => a + (b - a) * k;

/** Over-the-shoulder follow camera: pulls back and widens FOV with speed, never clips through walls. */
export function createFollowCam(camera) {
  const pivot = new THREE.Vector3();
  let k = 0, first = true;
  return {
    snap() { first = true; },
    update(world, yaw, pitch, dt, shake = { x: 0, y: 0 }) {
      const b = world.player.body, p = b.pos;
      const target = new THREE.Vector3(p.x, p.y + 1.25, p.z);
      if (first) { pivot.copy(target); first = false; }
      else pivot.lerp(target, Math.min(1, dt * 22));
      const hs = Math.hypot(b.vel.x, b.vel.z);
      k = lerp(k, Math.max(0, Math.min(1, (hs - 10) / 15)), Math.min(1, dt * 4));
      const fwd = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
      const dist = 4.5 + 2 * k;
      const want = pivot.clone().addScaledVector(fwd, -dist).addScaledVector(right, 0.85).add(new THREE.Vector3(0, 0.7, 0));
      const t = rayHit(pivot, want, world.blocks);
      const pos = t === null ? want : pivot.clone().lerp(want, Math.max(0.05, t - 0.2 / pivot.distanceTo(want)));
      camera.position.copy(pos);
      camera.position.x += shake.x; camera.position.y += shake.y;
      camera.lookAt(pivot.clone().addScaledVector(fwd, 12).addScaledVector(right, 0.25));
      const fov = 70 + 18 * k;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      return k;
    },
  };
}
