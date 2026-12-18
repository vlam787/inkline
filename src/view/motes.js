import * as THREE from 'three';
import { COL } from './scene.js';

// Ink motes hanging in the air around the camera. They stay put in the world, so when you move they
// stream past and stretch into streaks: the main cue for how fast you are going.
const N = 320, BOX = 36;

export function createMotes(scene) {
  const geo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: COL.ink, transparent: true, opacity: 0.55, depthWrite: false }), N);
  mesh.frustumCulled = false; scene.add(mesh);
  const pts = Array.from({ length: N }, () => new THREE.Vector3(Math.random() * BOX, Math.random() * BOX * 0.6, Math.random() * BOX));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3(), scl = new THREE.Vector3(), dir = new THREE.Vector3();
  const wrap = (v, c, size) => c - size / 2 + ((((v - (c - size / 2)) % size) + size) % size);

  return {
    /** cam: camera position; vel: player velocity; k: 0..1 how fast it should feel */
    update(cam, vel, k) {
      const sp = Math.hypot(vel.x, vel.y, vel.z);
      if (k < 0.02 || sp < 1) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.material.opacity = 0.1 + 0.25 * k;
      dir.set(-vel.x, -vel.y, -vel.z).divideScalar(sp);
      q.setFromUnitVectors(up, dir);
      const len = 0.05 + sp * 0.045 * (0.4 + k);
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        pos.set(wrap(p.x, cam.x, BOX), wrap(p.y, cam.y, BOX * 0.6), wrap(p.z, cam.z, BOX));
        // keep a clear bubble round the eye so nothing pokes the lens
        const d2 = pos.distanceToSquared(cam);
        const s = d2 < 4 ? 0 : 1;
        m4.compose(pos, q, scl.set(s * (1 + k), s * len, s * (1 + k)));
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
