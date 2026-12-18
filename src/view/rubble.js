import * as THREE from 'three';
import { shatterPieces, wallPieces } from './shatter.js';

// Scribble floors: a cracked-concrete texture (jagged ink fissures, chips, grit, a faint red glow down the
// deepest cracks so you can tell it will give way), and the break itself: the slab splits into chunks that
// burst away from where you landed and tumble into the pit, with a dust cloud and an ink shockwave ring.
const TEX_SCALE = 0.12;   // the floor shader samples the map at worldXZ * 0.12
const WALL_SCALE = 0.16;  // a cracked wall samples it at (x + z, y) * 0.16

/** A seamless cracked-slab texture. */
export function crackTexture(size = 384) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  let s = 91; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = Array.from({ length: 26 }, () => [r(), r()]);
  const tint = P.map(() => (r() - 0.5) * 14);
  const pairHash = (a, b) => { const k = Math.min(a, b) * 31 + Math.max(a, b); return (Math.sin(k * 12.9898) * 43758.5453) % 1; };
  const img = g.createImageData(size, size), d = img.data;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let u = px / size, v = py / size;
    // jag the crack lines
    u += 0.006 * Math.sin(v * 61 + u * 17) + 0.004 * Math.sin(v * 173 + u * 41) + 0.0025 * Math.sin(v * 389 + 1.3);
    v += 0.006 * Math.sin(u * 59 + v * 11) + 0.004 * Math.sin(u * 167 + v * 37) + 0.0025 * Math.sin(u * 401 + 0.7);
    let d1 = 9, d2 = 9, i1 = 0, i2 = 0;
    for (let i = 0; i < P.length; i++) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const dx = P[i][0] + ox - u, dy = P[i][1] + oy - v, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < d1) { d2 = d1; i2 = i1; d1 = dd; i1 = i; } else if (dd < d2) { d2 = dd; i2 = i; }
    }
    const e = d2 - d1, ph = Math.abs(pairHash(i1, i2)), width = 0.0025 + 0.006 * ph;
    let L = 236 + tint[i1] + (Math.random() - 0.5) * 16;      // pale slab with grit, each plate its own shade
    let R = L, G = L - 2, B = L - 7;
    if (e < width * 3) { const k = 1 - e / (width * 3); R -= 18 * k; G -= 18 * k; B -= 18 * k; }   // worn, sunken edges
    if (e < width) {
      const k = 1 - e / width;
      R = 13 + (R - 13) * (1 - k); G = 12 + (G - 12) * (1 - k); B = 11 + (B - 11) * (1 - k);
      if (ph > 0.82 && e < width * 0.3 && d1 > 0.012) { R = 224; G = 48; B = 30; }   // the deep ones glow red
    }
    const o = (py * size + px) * 4; d[o] = R; d[o + 1] = G; d[o + 2] = B; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // hairline cracks branching off, and chips knocked out of the surface
  g.strokeStyle = 'rgba(13,12,11,.55)'; g.lineCap = 'round';
  for (let k = 0; k < 34; k++) {
    let x = r() * size, y = r() * size, a = r() * Math.PI * 2;
    g.lineWidth = 0.5 + r() * 0.7; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 4; i++) { a += (r() - 0.5) * 1.6; x += Math.cos(a) * (3 + r() * 6); y += Math.sin(a) * (3 + r() * 6); g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = 'rgba(13,12,11,.35)';
  for (let k = 0; k < 40; k++) {
    const x = r() * size, y = r() * size, rad = 1 + r() * 3.5;
    g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.lineTo(x + Math.cos(a) * rad * (0.6 + r() * 0.6), y + Math.sin(a) * rad * (0.6 + r() * 0.6)); } g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

const dustTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    for (let k = 0; k < 14; k++) {
      const x = 34 + Math.random() * 60, y = 34 + Math.random() * 60, rad = 18 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(150,147,140,.35)'); gr.addColorStop(1, 'rgba(150,147,140,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
})();

export function createRubble(scene, crackMap, colors) {
  const topMat = new THREE.MeshBasicMaterial({ map: crackMap });
  const sideMat = new THREE.MeshBasicMaterial({ color: colors.side });
  const breakMat = new THREE.MeshBasicMaterial({ color: colors.dark });
  const mats = [breakMat, breakMat, topMat, sideMat, breakMat, breakMat];   // +x -x +y -y +z -z
  // bricks from a wall: its cracked faces on the two sides you see, broken edges everywhere else
  const wallMatsX = [breakMat, breakMat, breakMat, breakMat, topMat, topMat];   // a wall running along x faces ±z
  const wallMatsZ = [topMat, topMat, breakMat, breakMat, breakMat, breakMat];   // one running along z faces ±x
  const wallRingGeo = new THREE.RingGeometry(0.85, 1, 48);                       // stands up, faces +z
  const pieces = [], dust = [], rings = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);
  const tmpE = new THREE.Euler();

  /** floorAt(x, y, z): the top of the ground below that point, or null over the void */
  function shatter(block, impact, floorAt = () => null) {
    const ps = shatterPieces(block, impact);
    for (const p of ps) {
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      // top-face uvs match the floor exactly, so the break starts from what you were standing on
      const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) if (nrm.getY(i) > 0.5) uv.setXY(i, (p.x + pos.getX(i)) * TEX_SCALE, (p.z + pos.getZ(i)) * TEX_SCALE);
      const m = new THREE.Mesh(geo, mats); m.position.set(p.x, p.y, p.z);
      p.floor = floorAt(p.x, p.y, p.z) ?? -1e9;
      scene.add(m); pieces.push({ m, p, life: 3.2 });
    }
    const top = block.max[1];
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex(), transparent: true, depthWrite: false, opacity: 0 }));
      const a = Math.random() * Math.PI * 2, rad = Math.random() * 3;
      sp.position.set(impact.x + Math.cos(a) * rad, top + 0.4, impact.z + Math.sin(a) * rad);
      scene.add(sp); dust.push({ sp, v: new THREE.Vector3(Math.cos(a) * (3 + Math.random() * 5), 0.6 + Math.random() * 1.6, Math.sin(a) * (3 + Math.random() * 5)), age: 0, max: 1.1 + Math.random() * 0.7, k: 2.5 + Math.random() * 2.5 });
    }
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(impact.x, top + 0.06, impact.z); scene.add(ring); rings.push({ ring, age: 0 });
  }

  /**
   * a cracked wall smashed by a dash: the bricks burst the way you were going, the ones you hit about as fast
   * as you (so you see them go), each still showing the cracked face it had in the wall; dust, and a ring of ink
   */
  function smash(block, impact, dir, floorAt = () => null, speed = 0) {
    for (const p of wallPieces(block, impact, dir, Math.random, speed)) {
      const geo = new THREE.BoxGeometry(p.w, p.h, p.d);
      // the wall faces' uvs match the wall exactly, so the bricks are the wall you just broke
      const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const face = p.alongX ? Math.abs(nrm.getZ(i)) > 0.5 : Math.abs(nrm.getX(i)) > 0.5;
        if (face) uv.setXY(i, (p.x + pos.getX(i) + p.z + pos.getZ(i)) * WALL_SCALE, (p.y + pos.getY(i)) * WALL_SCALE);
      }
      const m = new THREE.Mesh(geo, p.alongX ? wallMatsX : wallMatsZ); m.position.set(p.x, p.y, p.z);
      p.floor = floorAt(p.x, p.y, p.z) ?? -1e9;
      scene.add(m); pieces.push({ m, p, life: 3.0 });
    }
    const ring = new THREE.Mesh(wallRingGeo, new THREE.MeshBasicMaterial({ color: colors.ink, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(impact.x, impact.y, impact.z); ring.lookAt(impact.x + dir.x, impact.y, impact.z + dir.z);
    scene.add(ring); rings.push({ ring, age: 0 });
    for (let i = 0; i < 22; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex(), transparent: true, depthWrite: false, opacity: 0 }));
      sp.position.set(impact.x + (Math.random() - 0.5) * 3, impact.y + (Math.random() - 0.3) * 2.5, impact.z + (Math.random() - 0.5) * 3);
      const s = 3 + Math.random() * 6 + speed * (0.3 + Math.random() * 0.4);
      scene.add(sp); dust.push({ sp, v: new THREE.Vector3(dir.x * s + (Math.random() - 0.5) * 3, 0.4 + Math.random() * 1.5, dir.z * s + (Math.random() - 0.5) * 3), age: 0, max: 0.9 + Math.random() * 0.6, k: 2 + Math.random() * 2 });
    }
  }

  function update(dt) {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const P = pieces[i], p = P.p, m = P.m;
      if (p.delay > 0) { p.delay -= dt; m.position.set(p.x + (Math.random() - 0.5) * 0.04, p.y, p.z + (Math.random() - 0.5) * 0.04); continue; }
      if (!p.rest) {
        p.vy -= 28 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        // land on the floor below: bounce a little, then lie there as rubble
        if (p.y - p.h / 2 < p.floor && p.y + p.vy * -0.05 > p.floor - 2) {
          p.y = p.floor + p.h / 2; p.vy = -p.vy * 0.25; p.vx *= 0.45; p.vz *= 0.45; p.spin = p.spin.map(v => v * 0.4);
          if (Math.abs(p.vy) < 1.2) { p.rest = true; m.rotation.x *= 0.1; m.rotation.z *= 0.1; }
        }
      }
      m.position.set(p.x, p.y, p.z);
      if (!p.rest) tmpE.set(m.rotation.x + p.spin[0] * dt, m.rotation.y + p.spin[1] * dt, m.rotation.z + p.spin[2] * dt);
      if (!p.rest) m.rotation.copy(tmpE);
      P.life -= dt;
      if (P.life < 0.5) m.scale.setScalar(Math.max(0.01, P.life / 0.5));
      if (P.life <= 0) { scene.remove(m); m.geometry.dispose(); pieces.splice(i, 1); }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const D = dust[i]; D.age += dt;
      const k = D.age / D.max;
      D.v.multiplyScalar(Math.pow(0.18, dt)); D.sp.position.addScaledVector(D.v, dt);
      D.sp.scale.setScalar(D.k * (0.6 + k * 1.6));
      D.sp.material.opacity = Math.min(1, D.age * 8) * (1 - k) * 0.9;
      if (k >= 1) { scene.remove(D.sp); D.sp.material.dispose(); dust.splice(i, 1); }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const R = rings[i]; R.age += dt;
      const k = Math.min(1, R.age / 0.45), e = 1 - Math.pow(1 - k, 3);
      R.ring.scale.setScalar(0.5 + e * 9); R.ring.material.opacity = 0.6 * (1 - k);
      if (k >= 1) { scene.remove(R.ring); R.ring.material.dispose(); rings.splice(i, 1); }
    }
  }

  function clear() {
    for (const P of pieces) { scene.remove(P.m); P.m.geometry.dispose(); }
    for (const D of dust) { scene.remove(D.sp); D.sp.material.dispose(); }
    for (const R of rings) { scene.remove(R.ring); R.ring.material.dispose(); }
    pieces.length = dust.length = rings.length = 0;
  }
  return { shatter, smash, update, clear };
}
