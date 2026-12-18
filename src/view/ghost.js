// Draws your best run: a translucent ink runner replaying it in time with you, and its whole path as a faint dashed line.
import * as THREE from 'three';
import { TUNE } from '../sim/config.js';
import { ghostAt, ghostPath } from '../sim/ghost.js';

export function createGhostView(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xe0301e, transparent: true, opacity: 0.38, depthWrite: false, fog: false });
  const edge = new THREE.MeshBasicMaterial({ color: 0x0d0c0b, transparent: true, opacity: 0.3, side: THREE.BackSide, depthWrite: false, fog: false });
  const fig = new THREE.Group(); fig.visible = false; scene.add(fig);
  const add = (geo, y, m = mat) => { const o = new THREE.Mesh(geo, m); o.position.y = y; fig.add(o); return o; };
  // a lean running silhouette: torso leaning into the run, head, and a blade trailing behind
  const torso = add(new THREE.CapsuleGeometry(0.24, 0.75, 4, 10), 1.05); torso.rotation.x = -0.28;
  add(new THREE.CapsuleGeometry(0.27, 0.78, 4, 10), 1.05, edge).rotation.x = -0.28;
  add(new THREE.SphereGeometry(0.2, 12, 10), 1.72);
  const legs = [-0.13, 0.13].map(x => { const l = add(new THREE.CapsuleGeometry(0.1, 0.62, 4, 8), 0.42); l.position.x = x; return l; });
  const blade = add(new THREE.BoxGeometry(0.04, 0.05, 0.9), 1.0); blade.position.set(0.38, 1.0, 0.35); blade.rotation.x = 0.5;

  const pathMat = new THREE.LineDashedMaterial({ color: 0xe0301e, dashSize: 0.6, gapSize: 0.9, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
  let line = null, shown = null, stride = 0;
  const prev = new THREE.Vector3();

  function setPath(g) {
    if (line) { scene.remove(line); line.geometry.dispose(); line = null; }
    shown = g;
    if (!g) return;
    const pts = ghostPath(g).map(([x, y, z]) => new THREE.Vector3(x, y - TUNE.bodyHalf.y + 0.08, z));
    line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pathMat);
    line.computeLineDistances(); line.frustumCulled = false; scene.add(line);
  }

  return {
    /** opts.ghost: the setting; camPos: hide the runner when it would block your view */
    update(world, camPos, dt, on = true) {
      const g = on ? world.ghost : null;
      if (g !== shown) setPath(g);
      if (!g || world.state === 'dead') { fig.visible = false; return null; }
      const e = world.state === 'ready' ? 0 : world.elapsed;
      const p = ghostAt(g, e), q = ghostAt(g, e + 0.05);
      fig.visible = true;
      fig.position.set(p.x, p.y - TUNE.bodyHalf.y, p.z);
      const dx = q.x - p.x, dz = q.z - p.z, moving = Math.hypot(dx, dz) > 0.02;
      if (moving) fig.rotation.y = Math.atan2(dx, dz);
      // stride
      const sp = prev.distanceTo(fig.position) / Math.max(dt, 1e-3); prev.copy(fig.position);
      stride += dt * Math.min(16, sp * 0.9);
      legs[0].rotation.x = Math.sin(stride) * 0.7 * Math.min(1, sp / 8); legs[1].rotation.x = -legs[0].rotation.x;
      // fade out up close so it never blinds you, and when it has finished
      const near = Math.hypot(camPos.x - p.x, camPos.y - p.y, camPos.z - p.z);
      const a = Math.min(1, Math.max(0, (near - 1.5) / 4)) * (p.done ? 0.5 : 1);
      mat.opacity = 0.38 * a; edge.opacity = 0.3 * a;
      return { x: p.x, y: p.y + 1.3, z: p.z, done: p.done };
    },
  };
}
