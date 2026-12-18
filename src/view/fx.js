import * as THREE from 'three';
import { COL } from './scene.js';

const SHAKE = { kill: 0.15, slamLand: 0.3, death: 0.4, blocked: 0.2, breakFloor: 0.12 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createFx(scene) {
  const parts = [];
  const geo = { blob: new THREE.IcosahedronGeometry(1, 0), shard: new THREE.PlaneGeometry(1, 0.6), ring: new THREE.TorusGeometry(1, 0.08, 6, 40) };
  const mat = {
    ink: new THREE.MeshBasicMaterial({ color: COL.ink }), red: new THREE.MeshBasicMaterial({ color: COL.red }),
    blue: new THREE.MeshBasicMaterial({ color: COL.blue, transparent: true, opacity: 0.8 }),
    paper: new THREE.MeshBasicMaterial({ color: 0xfffdf8, side: THREE.DoubleSide }),
  };
  let shake = 0, trail = 0;
  const trailMat = mat.blue;

  function spawn(g, m, pos, vel, size, life, grav = 18, spin = 0) {
    const mesh = new THREE.Mesh(g, m.transparent ? m.clone() : m);
    mesh.position.copy(pos); mesh.scale.setScalar(size);
    scene.add(mesh);
    const part = { mesh, vel, life, max: life, size, grav, spin, ring: false };
    parts.push(part);
    return part;
  }
  const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

  function onEvent(e, world) {
    if (SHAKE[e.type]) shake = Math.max(shake, SHAKE[e.type]);
    const pp = world.player.body.pos, P = new THREE.Vector3(pp.x, pp.y, pp.z);
    if (e.type === 'kill' || (e.type === 'slamLand')) {
      const list = e.type === 'kill' ? [e.enemy] : e.kills;
      for (const en of list) {
        const at = new THREE.Vector3(en.pos.x, en.pos.y, en.pos.z);
        for (let i = 0; i < 22; i++) {
          const v = new THREE.Vector3(rnd(9), Math.random() * 10 + 2, rnd(9));
          spawn(geo.blob, i < 4 ? mat.red : mat.ink, at, v, 0.08 + Math.random() * 0.16, 0.5 + Math.random() * 0.4);
        }
      }
    }
    if (e.type === 'slamLand') {
      const ring = spawn(geo.ring, mat.ink, P.clone().add(new THREE.Vector3(0, -0.85, 0)), new THREE.Vector3(), 0.5, 0.35, 0, 0);
      ring.ring = true; ring.mesh.rotation.x = Math.PI / 2;
    }
    if (e.type === 'breakFloor') {
      for (let i = 0; i < 26; i++) {
        const at = P.clone().add(new THREE.Vector3(rnd(2), -0.9, rnd(2)));
        spawn(geo.shard, mat.paper, at, new THREE.Vector3(rnd(5), Math.random() * 3, rnd(5)), 0.3 + Math.random() * 0.4, 0.9, 14, 8);
      }
    }
    if (e.type === 'dash' || e.type === 'grapple' || e.type === 'airJump') { trail = e.type === 'airJump' ? 0.12 : 0.3; }
    if (e.type === 'death') {
      for (let i = 0; i < 30; i++) spawn(geo.blob, mat.ink, P, new THREE.Vector3(rnd(7), Math.random() * 8, rnd(7)), 0.1 + Math.random() * 0.12, 0.7);
    }
  }

  function update(dt, world) {
    if (trail > 0) {
      trail -= dt;
      const pp = world.player.body.pos;
      for (let i = 0; i < 2; i++) spawn(geo.blob, trailMat, new THREE.Vector3(pp.x + rnd(0.3), pp.y + rnd(0.6), pp.z + rnd(0.3)), new THREE.Vector3(), 0.12, 0.3, 0);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt;
      if (p.life <= 0) { scene.remove(p.mesh); if (p.mesh.material.transparent) p.mesh.material.dispose(); parts.splice(i, 1); continue; }
      const k = p.life / p.max;
      if (p.ring) { p.mesh.scale.setScalar(0.5 + (1 - k) * 3.5); continue; }
      p.vel.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.spin) { p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.y += p.spin * 0.7 * dt; }
      p.mesh.scale.setScalar(p.size * (0.3 + 0.7 * k));
      if (p.mesh.material.transparent) p.mesh.material.opacity = 0.8 * k;
    }
    shake *= Math.exp(-8 * dt); if (shake < 0.005) shake = 0;
    if (reduced || shake <= 0) return { x: 0, y: 0 };
    return { x: rnd(shake), y: rnd(shake) };
  }

  function clear() { for (const p of parts) scene.remove(p.mesh); parts.length = 0; shake = 0; trail = 0; }

  return { onEvent, update, clear };
}
