import * as THREE from 'three';
import { accent } from '../accent.js';
import { LOOK } from '../theme.js';
import { slashTilt } from '../masteryplan.js';

// The nine Mastery finishes' world effects (masteryplan.js says what each one is). Every slash, hit or miss, draws
// its own big effect across the view, laid along the cut; a kill adds a larger one where the enemy fell. Drawn over
// the world (no depth test) so a wall never hides them, and short-lived so they never cover the run for long.
// Looks only, like everything in itemfx.js, which hosts these: it passes in its helpers and calls
// slash(id, side) on a swing and kill(id, at, ctx) on a kill.

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function texOf(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const memo = f => { let v = null; return () => v || (v = f()); };
/** a white shape with an ink outline baked in: tinted, the white takes the colour and the outline stays dark, so
 *  pale effects still read on the light themes' paper */
function outlined(w, h, draw, px = 4) {
  return texOf(w, h, (g) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const k = document.createElement('canvas'); k.width = w; k.height = h; const kg = k.getContext('2d');
    // the outline follows the solid shape only, not its soft glow
    const d = c.getContext('2d').getImageData(0, 0, w, h), o = kg.createImageData(w, h);
    for (let i = 3; i < d.data.length; i += 4) o.data[i] = d.data[i] > 140 ? 255 : 0;
    kg.putImageData(o, 0, 0);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.drawImage(k, Math.cos(a) * px, Math.sin(a) * px); }
    g.drawImage(c, 0, 0);
  });
}
/** dark themes light effects up additively; on paper, light adds nothing, so the same effects are drawn plainly */
const DARK = () => { const c = new THREE.Color(LOOK.col.fog); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.4; };
const TEX = {
  // a loaded brush dragged fast: a solid body of bristle streaks, ragged at both ends
  brush: memo(() => texOf(1024, 192, (g, w, h) => {
    for (let i = 0; i < 260; i++) {
      const y = h / 2 + rnd(h * 0.36) * Math.random(), x0 = 40 + Math.random() * 110, x1 = w - 30 - Math.random() * 200;
      g.strokeStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.65})`; g.lineWidth = 2 + Math.random() * 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(w / 2, y - 18 + rnd(6), x1, y + rnd(10)); g.stroke();
    }
    g.globalCompositeOperation = 'destination-in';
    const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.08, '#000'); m.addColorStop(0.8, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
  })),
  // an enso: one brushed circle, thick where the brush landed, thinning to a dry gap
  enso: memo(() => texOf(512, 512, (g, w) => {
    const c = w / 2;
    for (let i = 0; i < 70; i++) {
      const off = rnd(26), wid = 3 + Math.random() * 9;
      g.strokeStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`; g.lineWidth = wid; g.lineCap = 'round';
      g.beginPath(); g.arc(c, c, c * 0.72 + off, -1.2, -1.2 + 5.3 * (0.8 + Math.random() * 0.2)); g.stroke();
    }
  })),
  drop: memo(() => texOf(32, 64, g => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(30, 30, 28, 60, 16, 62); g.bezierCurveTo(4, 60, 2, 30, 16, 2); g.fill(); })),
  // a claw gash: a long tapered spindle, soft-glowing at the edges
  gash: memo(() => texOf(512, 48, (g, w, h) => {
    g.shadowColor = '#fff'; g.shadowBlur = 10; g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(8, h / 2); g.quadraticCurveTo(w * 0.45, h * 0.1, w - 8, h / 2 - 2); g.quadraticCurveTo(w * 0.45, h * 0.62, 8, h / 2); g.fill();
  })),
  // a crescent moon with a glow round it
  crescent: memo(() => outlined(512, 512, (g, w) => {
    const c = w / 2; g.shadowColor = '#fff'; g.shadowBlur = 40; g.fillStyle = '#fff';
    g.beginPath(); g.arc(c, c, c * 0.8, 0, 6.283); g.fill();
    g.shadowBlur = 0; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(c + c * 0.32, c - c * 0.12, c * 0.74, 0, 6.283); g.fill();
  })),
  moon: memo(() => outlined(256, 256, (g, w) => {
    const c = w / 2, r = g.createRadialGradient(c, c, c * 0.5, c, c, c); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.62, 'rgba(255,255,255,1)'); r.addColorStop(0.66, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, d = Math.random() * c * 0.45; g.fillStyle = 'rgba(150,160,190,.35)'; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 6 + Math.random() * 16, 0, 6.283); g.fill(); }
  })),
  glow: memo(() => texOf(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); })),
  spiral: memo(() => texOf(256, 256, (g, w) => { g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let a = 0.3; a < 17; a += 0.06) { g.lineWidth = 3 + a * 0.75; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * a * 6.6, w / 2 + Math.sin(a) * a * 6.6); g.lineTo(w / 2 + Math.cos(a + 0.07) * (a + 0.07) * 6.6, w / 2 + Math.sin(a + 0.07) * (a + 0.07) * 6.6); g.stroke(); } })),
  // a beam of light: bright at its root, fading out along its length
  beam: memo(() => texOf(256, 16, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 3, w, h - 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, w * 0.6, h); })),
  star: memo(() => outlined(128, 128, (g, w) => { const c = w / 2; g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, r = i % 2 ? 10 : 58; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.fill(); })),
  ring: memo(() => texOf(256, 256, (g, w) => { const c = w / 2, r = g.createRadialGradient(c, c, c * 0.62, c, c, c); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.45, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); })),
  thinring: memo(() => outlined(256, 256, (g, w) => { g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 8; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 14, 0, 6.283); g.stroke(); })),
  shard: memo(() => texOf(64, 64, g => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 2); g.lineTo(52, 50); g.lineTo(22, 62); g.lineTo(10, 30); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(32, 2); g.lineTo(52, 50); g.lineTo(32, 40); g.fill(); })),
  // a bell drawn in strokes of light, with its clapper
  bell: memo(() => outlined(256, 256, (g, w) => {
    g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.lineWidth = 9; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(68, 196); g.bezierCurveTo(80, 170, 70, 60, 128, 52); g.bezierCurveTo(186, 60, 176, 170, 188, 196); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(40, 204); g.lineTo(216, 204); g.stroke();
    g.beginPath(); g.arc(128, 40, 12, 0, 6.283); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 222, 13, 0, 6.283); g.fill();
  })),
  ball: memo(() => outlined(64, 64, g => {
    g.fillStyle = '#fbfaf4'; g.beginPath(); g.arc(32, 32, 28, 0, 6.283); g.fill();
    g.strokeStyle = '#d6332a'; g.lineWidth = 3;
    for (const s of [-1, 1]) { g.beginPath(); g.arc(32 + s * 34, 32, 22, s < 0 ? -0.9 : Math.PI - 0.9, s < 0 ? 0.9 : Math.PI + 0.9); g.stroke(); }
  })),
};

function paperPlane(mat) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0.18, 0, 0.2, 0, 0.05, 0.12, 0, 0, -0.3, -0.18, 0, 0.2, 0, 0.05, 0.12, 0, 0, -0.3, 0, 0.05, 0.12, 0, -0.08, 0.15], 3));
  geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
}
const RAINBOW = [0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x32ade6, 0x5856d6, 0xaf52de];

export function createMasteryFx({ camera, add, camDir }) {
  const dark = DARK(), chalk = dark ? 0xffffff : LOOK.col.ink;   // the colour a streak of light leaves: white at night, ink on paper
  /** a sprite drawn over the world: always faces you, never hidden by a wall */
  const spr = (map, color, w, h, rot = 0, glow = false) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, depthTest: false, rotation: rot, blending: glow && dark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.scale.set(w, h, 1); s.renderOrder = 12; return s;
  };
  const alpha = (o, a) => { o.material.opacity = Math.max(0, a); };
  /** where you look: eye, forward, right and up */
  const frame = () => {
    const f = camDir(), r = V().crossVectors(f, UP); if (r.lengthSq() < 1e-4) r.set(1, 0, 0); r.normalize();
    return { o: camera.position.clone(), f, r, u: V().crossVectors(r, f).normalize() };
  };
  const inView = (F, d, x = 0, y = 0) => F.o.clone().addScaledVector(F.f, d).addScaledVector(F.r, x).addScaledVector(F.u, y);
  /** a direction in the plane of the view, at screen angle a (0: right, up is positive) */
  const along = (F, a) => F.r.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.u, Math.sin(a));
  const later = (t, fn) => { let done = false; add(new THREE.Object3D(), t + 0.05, (dt, k, p) => { if (!done && p >= t) { done = true; fn(); } }); };
  /** drops that fall under gravity from a point, in colour col */
  const drops = (at, col, n, speed = 2, size = 0.07, life = 0.8, up = 1) => {
    for (let i = 0; i < n; i++) {
      const d = spr(TEX.drop(), col, size, size * 2), v = V(rnd(speed), up * Math.random() * speed, rnd(speed));
      d.position.copy(at); add(d, life * (0.7 + Math.random() * 0.5), (dt, k) => { v.y -= 9 * dt; d.position.addScaledVector(v, dt); alpha(d, Math.min(1, k * 3)); });
    }
  };
  const motes = (at, col, n, spread = 1, life = 1, glow = true) => {
    for (let i = 0; i < n; i++) {
      const m = spr(TEX.glow(), col, 0.12, 0.12, 0, glow), v = V(rnd(spread), rnd(spread) + 0.3, rnd(spread));
      m.position.copy(at); const s = 0.06 + Math.random() * 0.12;
      add(m, life * (0.6 + Math.random() * 0.6), (dt, k) => { m.position.addScaledVector(v, dt); v.multiplyScalar(1 - dt * 1.5); m.scale.setScalar(s * (0.5 + k)); alpha(m, k); });
    }
  };
  let flip = false;

  const SLASH = {
    'm-blade'(F, a) {
      const at = inView(F, 2.2), s = spr(TEX.brush(), accent.num, 2.8, 0.55, a);
      s.position.copy(at); add(s, 0.6, (dt, k, p) => { const e = ease(p / 0.09); s.scale.set(2.8 * (0.35 + 0.65 * e), 0.55 * (1.1 - 0.1 * e), 1); alpha(s, Math.min(1, k * 1.8)); });
      const dir = along(F, a);
      for (let i = 0; i < 9; i++) later(0.04 + i * 0.012, () => drops(at.clone().addScaledVector(dir, (i / 8 - 0.5) * 2.4), accent.num, 1, 0.4, 0.06, 0.7, -0.2));
    },
    'm-claws'(F, a) {
      const n = along(F, a + Math.PI / 2);
      for (let i = -1; i <= 1; i++) {
        const at = inView(F, 2.1).addScaledVector(n, i * 0.24), back = spr(TEX.gash(), LOOK.col.ink, 2.4, 0.2, a), lit = spr(TEX.gash(), accent.num, 2.2, 0.1, a, true);
        back.position.copy(at); lit.position.copy(at); lit.renderOrder = 13;
        const d = (i + 1) * 0.025;
        add(back, 0.5, (dt, k, p) => { const e = ease((p - d) / 0.07); back.scale.x = 2.4 * e; alpha(back, Math.min(1, k * 2) * 0.85); });
        add(lit, 0.5, (dt, k, p) => { const e = ease((p - d) / 0.07); lit.scale.x = 2.2 * e; alpha(lit, Math.min(1, k * 2)); });
      }
    },
    'm-scythe'(F, a) {
      const at = inView(F, 2.4), c = spr(TEX.crescent(), 0xeef2ff, 1.7, 1.7, a + 2.3, true);
      c.position.copy(at); add(c, 0.65, (dt, k, p) => { const z = 1.7 * (0.8 + 0.25 * ease(p / 0.2)); c.scale.set(z, z, 1); c.material.rotation += dt * 0.6 * Math.sign(a); alpha(c, Math.min(1, k * 2)); });
      motes(at, 0xdfe6ff, 12, 0.8, 0.9);
    },
    'm-karambit'(F, a) {
      const at = inView(F, 2).addScaledVector(along(F, a), 0.4), s = spr(TEX.spiral(), LOOK.col.ink, 1.3, 1.3, a), s2 = spr(TEX.spiral(), accent.num, 0.8, 0.8, -a);
      s.position.copy(at); s2.position.copy(at); s2.renderOrder = 13;
      const sp = Math.sign(a) || 1;
      add(s, 0.5, (dt, k, p) => { s.material.rotation -= dt * 14 * sp; const z = 0.3 + 1.2 * ease(p / 0.25); s.scale.set(z, z, 1); alpha(s, Math.min(1, k * 2)); });
      add(s2, 0.45, (dt, k, p) => { s2.material.rotation += dt * 18 * sp; const z = 0.2 + 0.8 * ease(p / 0.2); s2.scale.set(z, z, 1); alpha(s2, Math.min(1, k * 2)); });
    },
    'm-lightblade'(F, a) {
      const root = inView(F, 2.3).addScaledVector(along(F, a), -0.9);
      RAINBOW.forEach((col, i) => {
        const b = a + (i - 3) * 0.09, dir = along(F, b), s = spr(TEX.beam(), col, 0.1, 0.07, b, true);
        add(s, 0.42, (dt, k, p) => { const L = 2.8 * ease(p / 0.1); s.scale.set(L, 0.07, 1); s.position.copy(root).addScaledVector(dir, L / 2 + p * 0.8); alpha(s, Math.min(1, k * 2.2)); });
      });
      const fl = spr(TEX.glow(), 0xffffff, 0.6, 0.6, 0, true); fl.position.copy(root); add(fl, 0.2, (dt, k) => alpha(fl, k));
    },
    'm-kunai'(F, a) {
      for (let i = 0; i < 3; i++) {
        const m = paperPlane(new THREE.MeshBasicMaterial({ color: i === 1 ? accent.num : LOOK.col.white, side: THREE.DoubleSide, transparent: true, depthTest: false }));
        m.renderOrder = 12; m.scale.setScalar(0.9);
        m.position.copy(inView(F, 1.4, rnd(0.3), -0.15 + i * 0.12));
        const v = F.f.clone().multiplyScalar(13).addScaledVector(along(F, a + (i - 1) * 0.35), 4).addScaledVector(F.u, 1.5);
        add(m, 0.9, (dt, k) => { v.y -= 3 * dt; m.position.addScaledVector(v, dt); m.lookAt(m.position.clone().sub(v)); m.rotateZ(k * 12); m.material.opacity = Math.min(1, k * 3); });
      }
    },
    'm-fists'(F, a) {
      const at = inView(F, 1.9, Math.sign(a) * 0.25), r = spr(TEX.ring(), 0x30333c, 0.3, 0.3), rim = spr(TEX.thinring(), 0xc6d0ff, 0.3, 0.3, 0, true);
      r.position.copy(at); rim.position.copy(at); rim.renderOrder = 13;
      add(r, 0.38, (dt, k, p) => { const z = 0.3 + 2.4 * ease(p / 0.3); r.scale.set(z, z, 1); alpha(r, k * 0.9); });
      add(rim, 0.3, (dt, k, p) => { const z = 0.3 + 2.6 * ease(p / 0.26); rim.scale.set(z, z, 1); alpha(rim, k); });
      for (let i = 0; i < 6; i++) {
        const b = i / 6 * 6.283 + rnd(0.3), dir = along(F, b), s = spr(TEX.shard(), 0x1c1d21, 0.16, 0.16, b);
        add(s, 0.35, (dt, k, p) => { s.position.copy(at).addScaledVector(dir, 0.2 + 1.3 * ease(p / 0.3)); alpha(s, k); });
      }
    },
    'm-mace'(F) {
      const at = inView(F, 2.3);
      for (let i = 0; i < 2; i++) {
        const r = spr(TEX.thinring(), 0xf2b632, 0.2, 0.2, 0, true); r.position.copy(at);
        later(i * 0.09, () => add(r, 0.5, (dt, k, p) => { const z = 0.2 + 2.4 * ease(p / 0.45); r.scale.set(z, z, 1); alpha(r, k); }));
      }
    },
    'm-bat'(F, a) {
      const ball = spr(TEX.ball(), 0xffffff, 0.22, 0.22); ball.position.copy(inView(F, 1.5, 0, -0.1));
      const v = F.f.clone().multiplyScalar(26).addScaledVector(F.u, 7).addScaledVector(F.r, -Math.sign(a) * 5);
      let acc = 0;
      add(ball, 0.75, (dt, k) => {
        v.y -= 10 * dt; ball.position.addScaledVector(v, dt); ball.material.rotation += dt * 25; alpha(ball, Math.min(1, k * 3));
        for (acc += dt; acc > 0.012; acc -= 0.012) {   // the chalk streak it leaves
          const g = spr(TEX.glow(), chalk, 0.3, 0.3, 0, true); g.position.copy(ball.position);
          add(g, 0.3, (dt2, k2) => { g.scale.setScalar(0.3 * k2); alpha(g, k2 * (dark ? 0.8 : 0.45)); });
        }
      });
      const fl = spr(TEX.star(), 0xffffff, 0.7, 0.7, rnd(1), true); fl.position.copy(inView(F, 1.5, 0, -0.1)); add(fl, 0.15, (dt, k) => { alpha(fl, k); fl.scale.setScalar(0.7 + (1 - k)); });
    },
  };

  const KILL = {
    'm-blade'(at) {
      const c = at.clone().add(V(0, 0.5, 0)), e = spr(TEX.enso(), accent.num, 0.5, 0.5, Math.random() * 6.28);
      e.position.copy(c); add(e, 1.2, (dt, k, p) => { const z = 0.5 + 2.4 * ease(p / 0.16); e.scale.set(z, z, 1); e.material.rotation += dt * 0.5; alpha(e, Math.min(1, k * 2.5)); });
      drops(c, LOOK.col.ink, 18, 3.5, 0.1, 1); drops(c, accent.num, 10, 3, 0.08, 1);
    },
    'm-claws'(at) {
      const c = at.clone().add(V(0, 0.5, 0)), F = frame();
      for (let i = 0; i < 5; i++) {
        const a = (i < 3 ? 0.7 : -0.7) + rnd(0.1), n = along(F, a + Math.PI / 2), off = (i < 3 ? i - 1 : i - 3.5) * 0.3;
        const lit = spr(TEX.gash(), accent.num, 2.6, 0.14, a, true); lit.position.copy(c).addScaledVector(n, off);
        const d = i * 0.04; add(lit, 0.9, (dt, k, p) => { lit.scale.x = 2.6 * ease((p - d) / 0.07); alpha(lit, Math.min(1, k * 2)); });
      }
      motes(c, accent.num, 16, 2.2, 0.8);
    },
    'm-scythe'(at) {
      const c = at.clone().add(V(0, 0.75, 0)), m = spr(TEX.moon(), 0xeef1ff, 1.5, 1.5, 0, true), cr = spr(TEX.crescent(), 0xffffff, 2.1, 2.1, 0, true);
      m.position.copy(c).add(V(0, -0.6, 0)); cr.position.copy(c);
      add(m, 1.4, (dt, k, p) => { m.position.y = c.y - 0.6 * (1 - ease(p / 0.35)); alpha(m, Math.min(1, k * 2) * Math.min(1, p * 6)); });
      add(cr, 0.9, (dt, k) => { cr.material.rotation += dt * 9; alpha(cr, k * 0.9); });
      motes(c, 0xdfe6ff, 26, 1.6, 1.4);
    },
    'm-karambit'(at) {
      const c = at.clone().add(V(0, 0.5, 0)), s = spr(TEX.spiral(), LOOK.col.ink, 2.6, 2.6), s2 = spr(TEX.spiral(), accent.num, 2, 2);
      s.position.copy(c); s2.position.copy(c);
      add(s, 0.4, (dt, k) => { s.material.rotation -= dt * 16; const z = 0.1 + 2.5 * k; s.scale.set(z, z, 1); });
      add(s2, 0.4, (dt, k) => { s2.material.rotation += dt * 20; const z = 0.1 + 1.9 * k; s2.scale.set(z, z, 1); });
      later(0.38, () => {   // wound tight: it snaps
        const r = spr(TEX.thinring(), accent.num, 0.3, 0.3, 0, true); r.position.copy(c);
        add(r, 0.35, (dt, k, p) => { const z = 0.3 + 3 * ease(p / 0.3); r.scale.set(z, z, 1); alpha(r, k); });
        drops(c, LOOK.col.ink, 14, 4, 0.09, 0.8);
      });
    },
    'm-lightblade'(at) {
      const c = at.clone().add(V(0, 0.5, 0)), F = frame();
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * 6.283, dir = along(F, a), s = spr(TEX.beam(), RAINBOW[i % 7], 0.1, 0.09, a, true);
        add(s, 0.8, (dt, k, p) => { const L = 2.6 * ease(p / 0.18); s.scale.set(L, 0.09, 1); s.position.copy(c).addScaledVector(dir, L / 2); alpha(s, Math.min(1, k * 2)); });
      }
      for (let i = 0; i < 18; i++) {
        const st = spr(TEX.star(), RAINBOW[i % 7], 0.2, 0.2, rnd(1), true), v = V(rnd(2.5), rnd(2.5) + 0.5, rnd(2.5)); st.position.copy(c);
        add(st, 0.9, (dt, k) => { st.position.addScaledVector(v, dt); v.multiplyScalar(1 - dt * 2); st.material.rotation += dt * 4; alpha(st, k); });
      }
      const fl = spr(TEX.glow(), 0xffffff, 1.6, 1.6, 0, true); fl.position.copy(c); add(fl, 0.25, (dt, k) => alpha(fl, k * (dark ? 1 : 0.5)));
    },
    'm-kunai'(at) {
      const c = at.clone().add(V(0, 0.3, 0));
      for (let i = 0; i < 10; i++) {
        const m = paperPlane(new THREE.MeshBasicMaterial({ color: i % 3 ? LOOK.col.white : accent.num, side: THREE.DoubleSide, transparent: true, depthTest: false }));
        m.renderOrder = 12; m.scale.setScalar(1.3);
        const ph = i / 10 * 6.283, sp = 3 + Math.random() * 2;
        add(m, 1.6, (dt, k, p) => {
          const a = ph + p * sp, r = 0.5 + p * 1.1, pos = c.clone().add(V(Math.cos(a) * r, p * 1.5 - 0.2, Math.sin(a) * r));
          const ahead = c.clone().add(V(Math.cos(a + 0.2) * r, (p + 0.03) * 1.5 - 0.2, Math.sin(a + 0.2) * r));
          m.position.copy(pos); m.lookAt(pos.clone().multiplyScalar(2).sub(ahead)); m.material.opacity = Math.min(1, k * 3);
        });
      }
    },
    'm-fists'(at) {
      const c = at.clone().add(V(0, 0.5, 0));
      for (let i = 0; i < 2; i++) {
        const r = spr(TEX.ring(), i ? 0xc6d0ff : 0x30333c, 0.4, 0.4, 0, !!i); r.position.copy(c);
        later(i * 0.08, () => add(r, 0.6, (dt, k, p) => { const z = 0.4 + 4.2 * ease(p / 0.45); r.scale.set(z, z, 1); alpha(r, k); }));
      }
      for (let i = 0; i < 16; i++) {
        const s = spr(TEX.shard(), i % 4 ? 0x1c1d21 : 0xc6d0ff, 0.22, 0.22, rnd(3)), v = V(rnd(6), 2 + Math.random() * 4, rnd(6));
        s.position.copy(c); add(s, 0.9, (dt, k) => { v.y -= 12 * dt; s.position.addScaledVector(v, dt); s.material.rotation += dt * 10; alpha(s, Math.min(1, k * 3)); });
      }
    },
    'm-mace'(at) {
      const c = at.clone().add(V(0, 0.8, 0)), b = spr(TEX.bell(), 0xf2b632, 1.8, 1.8, 0, true);
      b.position.copy(c); add(b, 1.5, (dt, k, p) => { b.material.rotation = Math.sin(p * 14) * 0.35 * k; const z = 1.8 * (0.7 + 0.3 * ease(p / 0.15)); b.scale.set(z, z, 1); alpha(b, Math.min(1, k * 2)); });
      for (let i = 0; i < 4; i++) {
        const r = spr(TEX.thinring(), 0xf2b632, 0.3, 0.3, 0, true); r.position.copy(c);
        later(i * 0.22, () => add(r, 0.7, (dt, k, p) => { const z = 0.6 + 4 * ease(p / 0.6); r.scale.set(z, z, 1); alpha(r, k * 0.8); }));
      }
    },
    'm-bat'(at, ctx) {
      const c = at.clone().add(V(0, 0.5, 0)), h = ctx?.heading?.lengthSq?.() > 0.1 ? ctx.heading.clone().normalize() : camDir().setY(0).normalize();
      const ball = spr(TEX.ball(), 0xffffff, 0.35, 0.35); ball.position.copy(c);
      const v = h.multiplyScalar(40).add(V(0, 18, 0)); let acc = 0;
      add(ball, 1.1, (dt, k) => {
        v.y -= 14 * dt; ball.position.addScaledVector(v, dt); ball.material.rotation += dt * 30; alpha(ball, Math.min(1, k * 3));
        for (acc += dt; acc > 0.01; acc -= 0.01) {
          const g = spr(TEX.glow(), Math.random() < 0.25 ? 0xd6332a : chalk, 0.5, 0.5, 0, true); g.position.copy(ball.position);
          add(g, 0.45, (dt2, k2) => { g.scale.setScalar(0.5 * k2); alpha(g, k2 * (dark ? 0.85 : 0.5)); });
        }
      });
      const st = spr(TEX.star(), 0xffffff, 1, 1, rnd(1), true); st.position.copy(c);
      add(st, 0.3, (dt, k) => { st.scale.setScalar(0.8 + 1.4 * (1 - k)); alpha(st, k); });
      motes(c, 0xf4f1ea, 14, 1.5, 0.9, false);
    },
  };

  return {
    has: id => id in SLASH,
    /** a slash with Mastery id; side: the hand that swung ('L' or 'R'), which way the cut runs */
    slash(id, side) { flip = !flip; SLASH[id]?.(frame(), slashTilt(side || (flip ? 'R' : 'L'))); },
    /** a kill with Mastery id at the enemy's middle */
    kill(id, at, ctx) { KILL[id]?.(at, ctx); },
  };
}
