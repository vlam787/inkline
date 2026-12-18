import * as THREE from 'three';
import { COL } from './scene.js';

const SHAKE = { kill: 0.12, slamLand: 0.28, death: 0.35, blocked: 0.18, breakFloor: 0.1 };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WORDS = ['POW!', 'BONK!', 'WHAM!', 'SPLAT!', 'BOP!'];

/** A cartoon impact star with a word in it, drawn once per word. */
function burstTex(word) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  g.beginPath();
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? 70 : 118 - (i % 4) * 10; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath();
  g.fillStyle = '#ffd25a'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#1a1220'; g.stroke();
  g.rotate(-0.15);
  g.font = '52px Rye, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = '#fff4d8'; g.strokeText(word, 0, 4); g.fillStyle = '#b8302c'; g.fillText(word, 0, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createFx(scene) {
  const parts = [];
  const geo = { blob: new THREE.IcosahedronGeometry(1, 1), shard: new THREE.PlaneGeometry(1, 0.6), ring: new THREE.TorusGeometry(1, 0.1, 6, 40), puff: new THREE.SphereGeometry(1, 10, 8) };
  const mat = {
    ink: new THREE.MeshBasicMaterial({ color: COL.ink }),
    white: new THREE.MeshBasicMaterial({ color: COL.white, transparent: true }),
    paper: new THREE.MeshBasicMaterial({ color: COL.top, side: THREE.DoubleSide }),
  };
  const paints = [COL.ink, COL.ink, COL.teal, COL.gold, COL.red, 0xb05aa8].map(c => new THREE.MeshBasicMaterial({ color: c }));
  let bursts = null;
  let shake = 0, trail = 0;

  function spawn(g, m, pos, vel, size, life, grav = 20, spin = 0) {
    const mesh = new THREE.Mesh(g, m.transparent ? m.clone() : m);
    mesh.position.copy(pos); mesh.scale.setScalar(size);
    scene.add(mesh);
    const part = { mesh, vel, life, max: life, size, grav, spin, kind: 'mesh' };
    parts.push(part);
    return part;
  }
  function burst(pos, size = 2.2) {
    bursts = bursts || WORDS.map(w => new THREE.SpriteMaterial({ map: burstTex(w), depthTest: false, transparent: true }));
    const s = new THREE.Sprite(bursts[Math.floor(Math.random() * bursts.length)]);
    s.position.copy(pos); s.renderOrder = 10;
    s.material.rotation = (Math.random() - 0.5) * 0.5;
    scene.add(s);
    parts.push({ mesh: s, vel: new THREE.Vector3(0, 1.5, 0), life: 0.34, max: 0.34, size, grav: 0, kind: 'burst' });
  }
  const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

  function onEvent(e, world) {
    if (SHAKE[e.type]) shake = Math.max(shake, SHAKE[e.type]);
    const pp = world.player.body.pos, P = new THREE.Vector3(pp.x, pp.y, pp.z);
    if (e.type === 'kill' || e.type === 'slamLand') {
      const list = e.type === 'kill' ? [e.enemy] : e.kills;
      for (const en of list) {
        const at = new THREE.Vector3(en.pos.x, en.pos.y, en.pos.z);
        // in first person you end the strike at the enemy, so pop the burst a little beyond it
        const away = at.clone().sub(P).setY(0); if (away.lengthSq() < 1e-6) away.set(0, 0, -1);
        burst(at.clone().addScaledVector(away.normalize(), 3).add(new THREE.Vector3(0, 1.2, 0)), 1.5);
        // splats fly away from the player so they never fill the view
        const out = at.clone().sub(P).setY(0); if (out.lengthSq() < 1e-6) out.set(0, 0, -1); out.normalize();
        const from = at.clone().addScaledVector(out, 1.2);
        for (let i = 0; i < 14; i++) spawn(geo.blob, paints[i % paints.length], from, new THREE.Vector3(out.x * 9 + rnd(6), Math.random() * 8 + 2, out.z * 9 + rnd(6)), 0.04 + Math.random() * 0.07, 0.45 + Math.random() * 0.3);
      }
    }
    if (e.type === 'slamLand') {
      const ring = spawn(geo.ring, mat.ink, P.clone().add(new THREE.Vector3(0, -0.85, 0)), new THREE.Vector3(), 0.5, 0.3, 0);
      ring.kind = 'ring'; ring.mesh.rotation.x = Math.PI / 2;
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        spawn(geo.puff, mat.white, P.clone().add(new THREE.Vector3(Math.cos(a), -0.7, Math.sin(a))), new THREE.Vector3(Math.cos(a) * 6, 1, Math.sin(a) * 6), 0.35, 0.45, 0);
      }
    }
    if (e.type === 'breakFloor') {
      for (let i = 0; i < 22; i++) {
        const at = P.clone().add(new THREE.Vector3(rnd(2), -0.9, rnd(2)));
        spawn(geo.shard, mat.paper, at, new THREE.Vector3(rnd(5), Math.random() * 3, rnd(5)), 0.3 + Math.random() * 0.4, 0.9, 14, 8);
      }
    }
    if (e.type === 'jump' || e.type === 'land') {
      for (let i = 0; i < 4; i++) spawn(geo.puff, mat.white, P.clone().add(new THREE.Vector3(rnd(0.5), -0.85, rnd(0.5))), new THREE.Vector3(rnd(2), 0.5, rnd(2)), 0.18, 0.3, 0);
    }
    if (e.type === 'dash' || e.type === 'grapple') trail = 0.25;
    if (e.type === 'blocked' && e.enemy) burst(new THREE.Vector3(e.enemy.pos.x, e.enemy.pos.y + 1.6, e.enemy.pos.z), 1.2);
  }

  function update(dt, world) {
    if (trail > 0) {
      trail -= dt;
      const pp = world.player.body.pos;
      spawn(geo.puff, mat.white, new THREE.Vector3(pp.x + rnd(0.4), pp.y - 0.6 + rnd(0.3), pp.z + rnd(0.4)), new THREE.Vector3(), 0.2, 0.3, 0);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt;
      if (p.life <= 0) { scene.remove(p.mesh); if (p.kind === 'mesh' && p.mesh.material.transparent) p.mesh.material.dispose(); parts.splice(i, 1); continue; }
      const k = p.life / p.max;
      if (p.kind === 'ring') { p.mesh.scale.setScalar(0.5 + (1 - k) * 4); continue; }
      if (p.kind === 'burst') {
        // pop in big, settle, then shrink away
        const age = 1 - k, s = age < 0.2 ? p.size * (age / 0.2) * 1.25 : p.size * (1 - Math.max(0, age - 0.7) / 0.3);
        p.mesh.scale.set(s, s, 1); p.mesh.position.addScaledVector(p.vel, dt);
        continue;
      }
      p.vel.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.spin) { p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.y += p.spin * 0.7 * dt; }
      p.mesh.scale.setScalar(p.size * (0.3 + 0.7 * k));
      if (p.mesh.material.transparent) p.mesh.material.opacity = k;
    }
    shake *= Math.exp(-9 * dt); if (shake < 0.004) shake = 0;
    if (reduced || shake <= 0) return { x: 0, y: 0 };
    return { x: rnd(shake * 0.5), y: rnd(shake * 0.5) };
  }

  function clear() {
    for (const p of parts) { scene.remove(p.mesh); if (p.kind === 'mesh' && p.mesh.material.transparent) p.mesh.material.dispose(); }
    parts.length = 0; shake = 0; trail = 0;
  }

  return { onEvent, update, clear };
}
