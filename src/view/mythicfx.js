import * as THREE from 'three';
import { createRibbon } from './ribbons.js';
import { constellation, glassCracks, inkSplats } from '../finisherplan.js';

// The five Mythic sets' world effects: each kill burst is a small scene of its own, and each trail is richer than
// any Legendary's. Looks only, like everything in itemfx.js, which hosts these: it passes in its helpers and calls
// burst(id, at, ctx) on a kill and trail(id, state, src, at, fast, dash, dt, now) every frame you move.

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function texOf(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const memo = f => { let v = null; return () => v || (v = f()); };
const TEX = {
  glow: memo(() => texOf(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); })),
  sky: memo(() => texOf(256, 256, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.62, 'rgba(255,255,255,.96)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); })),
  ring: memo(() => texOf(256, 256, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, w * 0.36, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); })),
  beam: memo(() => texOf(32, 8, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); })),
  flame: memo(() => texOf(64, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.6, h * 0.55); r.addColorStop(0, 'rgba(255,250,210,1)'); r.addColorStop(0.3, 'rgba(255,170,40,.9)'); r.addColorStop(0.7, 'rgba(220,50,10,.5)'); r.addColorStop(1, 'rgba(120,0,0,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(w / 2, 2); g.bezierCurveTo(w * 0.95, h * 0.45, w, h * 0.85, w / 2, h - 2); g.bezierCurveTo(0, h * 0.85, w * 0.05, h * 0.45, w / 2, 2); g.fill();
  })),
  galaxy: memo(() => texOf(128, 128, (g, w) => { const c = w / 2; for (let i = 0; i < 700; i++) { const arm = i % 2, t = Math.random(), a = t * 7 + arm * Math.PI + rnd(0.35), r = t * c * 0.9; g.fillStyle = `rgba(${t < 0.2 ? '255,240,255' : '30,10,60'},${0.9 - t * 0.6})`; g.beginPath(); g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 2.6 - t * 1.6, 0, 6.283); g.fill(); } })),
  // a round window onto deep space: near-black, nebula clouds in violet, pink and blue, and a field of stars
  spacedisc: memo(() => texOf(512, 512, (g, w) => {
    const c = w / 2, base = g.createRadialGradient(c, c, 0, c, c, c); base.addColorStop(0, 'rgba(8,4,22,1)'); base.addColorStop(0.7, 'rgba(10,5,28,.97)'); base.addColorStop(1, 'rgba(10,5,28,0)');
    g.fillStyle = base; g.fillRect(0, 0, w, w);
    g.save(); g.beginPath(); g.arc(c, c, c * 0.92, 0, 6.283); g.clip();
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, d = c * (0.25 + Math.random() * 0.6), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d * 0.7, r = 40 + Math.random() * 90, col = ['120,50,230', '230,70,170', '60,90,240', '160,90,255'][i % 4];
      const n = g.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, `rgba(${col},.32)`); n.addColorStop(1, `rgba(${col},0)`); g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 520; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * c * 0.92, big = Math.random() < 0.05;
      g.fillStyle = `rgba(${Math.random() < 0.7 ? '255,255,255' : '210,190,255'},${0.35 + Math.random() * 0.65})`; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, big ? 2.2 : 0.6 + Math.random() * 0.8, 0, 6.283); g.fill();
      if (big) { g.fillRect(c + Math.cos(a) * d - 6, c + Math.sin(a) * d - 0.5, 12, 1); g.fillRect(c + Math.cos(a) * d - 0.5, c + Math.sin(a) * d - 6, 1, 12); } }
    g.restore();
  })),
  // the Dragon's bite: a curved row of fangs (the upper jaw, pointing down; the lower jaw is the same flipped)
  fangs: memo(() => texOf(256, 96, (g, w, h) => {
    const arc = x => 20 + Math.pow((x - w / 2) / (w / 2), 2) * 26;
    g.fillStyle = '#0c0a08'; g.beginPath(); g.moveTo(4, arc(4) - 18);
    for (let x = 4; x <= w - 4; x += 4) g.lineTo(x, arc(x) - 18 + Math.sin(x * 0.2) * 2);
    for (let x = w - 4; x >= 4; x -= 4) g.lineTo(x, arc(x) + 4); g.closePath(); g.fill();
    for (const [x, len] of [[24, 16], [48, 26], [74, 34], [100, 40], [128, 44], [156, 40], [182, 34], [208, 26], [232, 16]]) {
      const y = arc(x), wd = len > 30 ? 11 : 8;
      g.fillStyle = '#fff4d8'; g.beginPath(); g.moveTo(x - wd, y); g.quadraticCurveTo(x - wd * 0.3, y + len * 0.6, x + 1, y + len); g.quadraticCurveTo(x + wd * 0.4, y + len * 0.5, x + wd, y); g.closePath(); g.fill();
      g.strokeStyle = '#e0a91b'; g.lineWidth = 2; g.stroke();
    }
    g.strokeStyle = '#e0a91b'; g.lineWidth = 3; g.beginPath(); for (let x = 4; x <= w - 4; x += 4) { const y = arc(x) - 18 + Math.sin(x * 0.2) * 2; x === 4 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  })),
  scorch: memo(() => texOf(256, 256, (g, w) => {
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, d = Math.random() * 70; const r = g.createRadialGradient(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, 0, w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, 30 + Math.random() * 40); r.addColorStop(0, 'rgba(10,8,6,.35)'); r.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }
    g.strokeStyle = 'rgba(10,8,6,.7)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; g.beginPath(); g.moveTo(w / 2, w / 2); let x = w / 2, y = w / 2; for (let k = 0; k < 6; k++) { x += Math.cos(a + rnd(0.5)) * 14; y += Math.sin(a + rnd(0.5)) * 14; g.lineTo(x, y); } g.stroke(); }
  })),
  scaleStrip: memo(() => { const t = texOf(256, 64, (g, w, h) => {
    g.fillStyle = '#0c0a08'; g.beginPath(); g.moveTo(0, 8); g.lineTo(w, 8); g.lineTo(w, h - 8); g.lineTo(0, h - 8); g.fill();
    for (let row = 0; row < 3; row++) for (let i = -1; i < 17; i++) { const x = i * 16 + (row % 2) * 8, y = 14 + row * 15; g.fillStyle = row === 2 ? '#2a2216' : '#16130f'; g.beginPath(); g.arc(x + 8, y, 8.5, 0, Math.PI); g.fill(); g.strokeStyle = '#d9a12a'; g.lineWidth = 1.8; g.beginPath(); g.arc(x + 8, y, 8, 0.25, Math.PI - 0.25); g.stroke(); }
    g.fillStyle = '#e0a91b'; g.fillRect(0, h - 12, w, 3); }); t.wrapS = THREE.RepeatWrapping; return t; }),
  spines: memo(() => { const t = texOf(128, 32, (g, w, h) => { g.fillStyle = '#fff'; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 10, 2); g.lineTo(x + 14, h); g.fill(); } }); t.wrapS = THREE.RepeatWrapping; return t; }),
  head: memo(() => texOf(128, 128, (g, w) => {
    // in profile, facing right: snout, open jaw with gold teeth, horn sweeping back, red mane
    g.fillStyle = '#c8342a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(40, 40 + i * 6); g.quadraticCurveTo(10 - i, 30 + i * 9, 2, 44 + i * 8); g.lineTo(34, 52 + i * 6); g.fill(); }
    g.fillStyle = '#0c0a08'; g.beginPath(); g.moveTo(30, 50); g.quadraticCurveTo(60, 28, 100, 46); g.lineTo(124, 58); g.lineTo(100, 66); g.lineTo(70, 70); g.lineTo(112, 82); g.lineTo(96, 92); g.quadraticCurveTo(56, 100, 30, 80); g.closePath(); g.fill();
    g.fillStyle = '#ffd24a'; for (let x = 76; x < 118; x += 8) { g.beginPath(); g.moveTo(x, 66); g.lineTo(x + 3, 72); g.lineTo(x + 6, 66); g.fill(); g.beginPath(); g.moveTo(x - 2, 80); g.lineTo(x + 1, 74); g.lineTo(x + 4, 80); g.fill(); }
    g.strokeStyle = '#0c0a08'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(56, 40); g.quadraticCurveTo(36, 14, 8, 10); g.stroke();
    g.strokeStyle = '#e0a91b'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(104, 62); g.quadraticCurveTo(122, 96, 108, 124); g.stroke(); g.beginPath(); g.moveTo(96, 64); g.quadraticCurveTo(80, 104, 92, 126); g.stroke();
    g.fillStyle = '#ffd24a'; g.beginPath(); g.ellipse(78, 50, 6, 4, -0.2, 0, 6.28); g.fill(); g.fillStyle = '#0c0a08'; g.fillRect(77, 47, 2, 6);
  })),
  // a splash of ink: a ragged blot with drops thrown round it
  blot: memo(() => texOf(256, 256, (g, w) => {
    const c = w / 2; g.fillStyle = '#0b0a09'; g.beginPath();
    for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.283, r = c * (0.42 + Math.random() * 0.14 + (i % 4 === 0 ? 0.12 : 0)); i ? g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r) : g.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); }
    g.closePath(); g.fill();
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, d = c * (0.62 + Math.random() * 0.3); g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 3 + Math.random() * 9, 0, 6.283); g.fill(); }
  })),
  // a scrap of page with the enemy drawn on it, for Ashfall
  page: memo(() => texOf(256, 320, (g, w, h) => {
    g.fillStyle = '#f2ead6'; g.fillRect(8, 8, w - 16, h - 16);
    g.strokeStyle = 'rgba(120,100,70,.25)'; for (let y = 40; y < h - 20; y += 18) { g.beginPath(); g.moveTo(24, y); g.lineTo(w - 24, y); g.stroke(); }
    g.fillStyle = '#0d0c0b'; g.beginPath(); g.ellipse(w / 2, h * 0.5, 70, 100, 0, 0, 6.28); g.fill();
    g.fillStyle = '#e0301e'; g.beginPath(); g.arc(w / 2 + 22, h * 0.42, 14, 0, 6.28); g.fill();
  })),
};

/** find the floor under a point from the stage's blocks (or a guess when there's none) */
export function floorBelow(p, world) {
  let y = -Infinity;
  for (const b of world?.blocks || []) if (!b.broken && b.kind !== 'kill' && p.x > b.min[0] && p.x < b.max[0] && p.z > b.min[2] && p.z < b.max[2] && b.max[1] <= p.y + 0.05 && b.max[1] > y) y = b.max[1];
  return y === -Infinity ? p.y - 1.4 : y;
}

export function createMythicFx({ scene, camera, add, sprite, fade, camDir }) {
  // the game's pages are mostly white, so glows are coloured and blended normally (added light vanishes on white)
  const additive = (map, color) => sprite(map, color);
  const lit = (map, color) => sprite(map, color, { blending: THREE.AdditiveBlending });
  const mats = [];
  /** a flat band from a to b, turned to face the eye: lightning, constellation lines */
  function beam(a, b, width, color, opacity = 1) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.beam(), color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    placeBeam(m, a, b, width); return m;
  }
  const _x = V(), _y = V(), _z = V(), _mid = V(), _mx = new THREE.Matrix4();
  function placeBeam(m, a, b, width) {
    _mid.addVectors(a, b).multiplyScalar(0.5); _y.subVectors(b, a); const len = _y.length() || 1e-3; _y.divideScalar(len);
    _z.subVectors(camera.position, _mid).normalize(); _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
    _mx.makeBasis(_x, _y, _z); m.quaternion.setFromRotationMatrix(_mx); m.position.copy(_mid); m.scale.set(width, len, 1);
  }
  /** a group that runs one step for all its parts and frees them all together */
  const scenelet = (life, step) => { const g = new THREE.Group(); add(g, life, (dt, k, t) => step(g, dt, k, t)); return g; };
  const jag = (a, b, n, amp) => { const pts = []; for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i > 0 && i < n) p.add(V(rnd(amp), rnd(amp * 0.3), rnd(amp))); pts.push(p); } return pts; };
  let flashEl = null;
  function screenFlash(colour, ms = 90, peak = 0.55, mode = 'screen') {
    if (!flashEl) { flashEl = document.createElement('div'); flashEl.className = 'mythflash'; Object.assign(flashEl.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 4, opacity: 0, mixBlendMode: 'screen' }); document.body.appendChild(flashEl); }
    flashEl.style.mixBlendMode = mode; flashEl.style.background = colour; flashEl.style.transition = 'none'; flashEl.style.opacity = String(peak);
    requestAnimationFrame(() => { flashEl.style.transition = `opacity ${ms}ms ease-out`; flashEl.style.opacity = '0'; });
  }

  const BURSTS = {
    // a brush-drawn dragon coils up out of the enemy, circles once and climbs away into the sky
    'x-dragon'(at, ctx) {
      const head = ctx.heading.lengthSq() > 0.1 ? ctx.heading.clone().normalize() : camDir().setY(0).normalize();
      const now0 = performance.now() / 1000, clock = () => performance.now() / 1000;
      // body: a scaled ribbon laid down by the head (its age makes it taper to the tail), a gold spine and belly
      const body = createRibbon(scene, camera, { life: 0.6, width: 0.95, map: TEX.scaleStrip(), color: 0xffffff, taper: 0.92, minStep: 0.05 });
      const spine = createRibbon(scene, camera, { life: 0.55, width: 0.16, map: TEX.spines(), color: 0xe0a91b, taper: 0.95, minStep: 0.05 });
      const mane = createRibbon(scene, camera, { life: 0.35, width: 0.5, color: 0xc8342a, color2: 0xe0a91b, opacity: 0.8, taper: 1, wobble: 1.2, minStep: 0.05 });
      const hd = sprite(TEX.head(), 0xffffff, { depthWrite: false }); hd.renderOrder = 4;
      const puff = sprite(TEX.glow(), 0xe0a91b); puff.position.copy(at);
      const spin = Math.random() < 0.5 ? 1 : -1, a0 = Math.random() * 6.28, life = 2.6;
      for (const r of [body, spine, mane]) add(r.mesh, life, () => r.update(clock()));
      let prev = null;
      scenelet(life, (g, dt, k, t) => {
        if (!g.children.length) g.add(hd, puff);
        puff.scale.setScalar(2.4 * Math.min(1, t * 6) * (1 - Math.min(1, t * 2))); puff.material.opacity = Math.max(0, 0.6 - t);
        // the head: a rising, widening helix, then it peels away ahead and up into the sky
        const r = 0.8 + t * 1.2, a = a0 + spin * t * 5.6, peel = Math.max(0, t - 1.0);
        const p = at.clone().add(V(Math.cos(a) * r, 0.2 + t * 2.2 + peel * peel * 4, Math.sin(a) * r)).addScaledVector(head, peel * peel * 8);
        const n = clock();
        body.push(p, n, Math.min(1, t * 5)); spine.push(p.clone().add(V(0, 0.32, 0)), n, Math.min(1, t * 5)); mane.push(p.clone().add(V(0, 0.18, 0)), n, t < 1.6 ? 1 : 0);
        hd.position.copy(p).add(V(0, 0.1, 0)); const hz = 1.5 * Math.min(1, t * 6); hd.scale.set(hz, hz, 1); hd.material.opacity = Math.min(1, k * 4);
        if (prev) { const sv = p.clone().project(camera), sp = prev.clone().project(camera); hd.material.rotation = Math.atan2(sv.y - sp.y, sv.x - sp.x) + (sv.x < sp.x ? Math.PI : 0); hd.scale.x = (sv.x < sp.x ? -1 : 1) * hz; }
        prev = p.clone();
        if (Math.random() < 0.5) {   // gold flecks fall from the body
          const pts = body.points, q = pts[Math.floor(Math.random() * pts.length)]?.p; if (!q) return;
          const e = additive(TEX.glow(), Math.random() < 0.7 ? 0xe0a91b : 0xc8342a); e.position.copy(q).add(V(rnd(0.3), rnd(0.3), rnd(0.3)));
          const v = V(rnd(0.4), -0.6 - Math.random() * 0.6, rnd(0.4));
          add(e, 0.9, (dt2, k2) => { e.position.addScaledVector(v, dt2); const zz = 0.14 * k2; e.scale.set(zz, zz, 1); e.material.opacity = k2; });
        }
      });
      return now0;
    },
    // the enemy is crushed into a point of light, which bursts into a constellation drawn line by line
    'x-night'(at) {
      const right = V().crossVectors(camDir(), UP).normalize(), stars = [], lines = [], N = 8 + Math.floor(Math.random() * 3);
      const centre = at.clone().add(V(0, 1.6, 0));
      for (let i = 0; i < N; i++) {   // a loose chain of stars wandering across the patch of sky
        const a = i / N * Math.PI * 1.6 + rnd(0.35), r = 0.6 + Math.random() * 1.5;
        stars.push({ goal: centre.clone().addScaledVector(right, Math.cos(a) * r * 1.3).add(V(0, Math.sin(a) * r * 0.85, 0)), s: lit(TEX.glow(), 0xe8eeff), ph: Math.random() * 6 });
      }
      const neb = sprite(TEX.sky(), 0x060a22), neb2 = sprite(TEX.glow(), 0x3b1f8a), neb3 = lit(TEX.glow(), 0x2fb6c9), core = lit(TEX.glow(), 0xffffff);
      const motes = Array.from({ length: 36 }, () => { const s = additive(TEX.glow(), 0x3b4fd6), d = V(rnd(1), rnd(1), rnd(1)).normalize().multiplyScalar(1.6 + Math.random()); return { s, d }; });
      scenelet(3.2, (g, dt, k, t) => {
        if (!g.children.length) { neb.renderOrder = 1; neb2.renderOrder = 2; neb3.renderOrder = 3; for (const s of stars) s.s.renderOrder = 5; g.add(neb, neb2, neb3, core, ...stars.map(s => s.s), ...motes.map(m => m.s)); }
        // 0-0.35: motes fall into the point
        for (const m of motes) { const f = 1 - ease(t / 0.35); m.s.position.copy(at).addScaledVector(m.d, f); const z = 0.12 * f + 0.02; m.s.scale.set(z, z, 1); m.s.material.opacity = t < 0.35 ? 1 : 0; }
        const pop = Math.max(0, t - 0.35);
        const cz = t < 0.35 ? 0.4 + t * 2 : 3.2 * Math.max(0, 1 - pop * 3); core.position.copy(at); core.scale.set(cz, cz, 1); core.material.opacity = t < 0.35 ? 0.8 : Math.max(0, 1 - pop * 3);
        const nz = 5.2 * ease(pop * 1.8), on = Math.min(1, k * 2.5) * (pop > 0 ? 1 : 0); const ctr = centre.clone().addScaledVector(camDir(), 0.6);
        neb.position.copy(ctr); neb.scale.set(nz * 1.3, nz, 1); neb.material.opacity = 0.95 * on;
        neb2.position.copy(ctr).addScaledVector(right, 0.9).add(V(0, 0.4, 0)); neb2.scale.set(nz * 0.8, nz * 0.6, 1); neb2.material.opacity = 0.7 * on;
        neb3.position.copy(ctr).addScaledVector(right, -0.8); neb3.scale.set(nz * 0.5, nz * 0.4, 1); neb3.material.opacity = 0.35 * on;
        if (pop > 0.3 && Math.random() < 0.4) { const d = lit(TEX.glow(), 0xffffff); d.renderOrder = 4; d.position.copy(ctr).addScaledVector(right, rnd(nz * 0.45)).add(V(0, rnd(nz * 0.3), 0)); add(d, 0.8, (dt2, k2, t2) => { const z = 0.08 * Math.sin(t2 / 0.8 * Math.PI); d.scale.set(z, z, 1); d.material.opacity = on; }); }
        stars.forEach((s, i) => {
          const f = ease((pop - i * 0.03) / 0.35); s.s.position.copy(at).lerp(s.goal, f);
          const tw = 0.7 + 0.3 * Math.sin(t * 9 + s.ph), z = (0.35 + (i % 3 === 0 ? 0.2 : 0)) * tw * (pop > 0 ? 1 : 0); s.s.scale.set(z, z, 1); s.s.material.opacity = Math.min(1, k * 2.5);
        });
        // the lines draw in one after another once the stars have arrived
        for (let i = 1; i < N; i++) {
          const f = ease((pop - 0.35 - i * 0.07) / 0.18); if (f <= 0) continue;
          if (!lines[i]) { lines[i] = beam(stars[i - 1].goal, stars[i - 1].goal, 0.05, 0xdfe8ff, 0.9); lines[i].material.blending = THREE.AdditiveBlending; lines[i].renderOrder = 4; g.add(lines[i]); }
          const a = stars[i - 1].goal, b = a.clone().lerp(stars[i].goal, f); placeBeam(lines[i], a, b, 0.06); lines[i].material.opacity = 0.85 * Math.min(1, k * 2.5);
        }
      });
    },
    // a bolt out of the sky onto the enemy: two strokes, branches, a white flash and a scorch on the floor
    'x-storm'(at, ctx) {
      const floorY = floorBelow(at, ctx.world), hit = V(at.x, floorY + 0.02, at.z), top = at.clone().add(V(rnd(4), 34, rnd(4)));
      let parts = [];
      const strike = g => {
        for (const p of parts) { g.remove(p); p.geometry.dispose(); p.material.dispose(); } parts = [];
        const pts = jag(top, hit, 16, 1.6);
        for (let i = 0; i < pts.length - 1; i++) { parts.push(beam(pts[i], pts[i + 1], 1.1, 0x1f5fd6, 0.55), beam(pts[i], pts[i + 1], 0.38, 0x7fd0ff, 0.9), beam(pts[i], pts[i + 1], 0.12, 0xffffff, 1)); }
        for (let b = 0; b < 3; b++) {   // forks off the main bolt
          const from = pts[4 + Math.floor(Math.random() * 9)], end = from.clone().add(V(rnd(4), -3 - Math.random() * 5, rnd(4))), bp = jag(from, end, 5, 0.8);
          for (let i = 0; i < bp.length - 1; i++) parts.push(beam(bp[i], bp[i + 1], 0.22, 0x3f8fe6, 0.6), beam(bp[i], bp[i + 1], 0.06, 0xffffff, 1));
        }
        g.add(...parts);
      };
      const glow = additive(TEX.glow(), 0x4fa8ff); glow.position.copy(hit).add(V(0, 0.8, 0));
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: TEX.scorch(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      scorch.rotation.x = -Math.PI / 2; scorch.rotation.z = Math.random() * 6; scorch.position.copy(hit);
      add(scorch, 4, (dt, k) => { scorch.material.opacity = Math.min(1, k * 2.5); });
      if (ctx.big) screenFlash('#27324f', 420, 0.75, 'multiply');   // only the finisher darkens the sky; in play it stays out of your face
      for (let i = 0; i < 30; i++) {   // sparks off the strike
        const s = additive(TEX.glow(), 0x3fa8ff); s.position.copy(hit).add(V(0, 0.2, 0)); const v = V(rnd(7), 3 + Math.random() * 6, rnd(7));
        add(s, 0.6 + Math.random() * 0.4, (dt, k) => { v.y -= 18 * dt; s.position.addScaledVector(v, dt); if (s.position.y < hit.y) { s.position.y = hit.y; v.y *= -0.4; } const z = 0.16 * k + 0.03; s.scale.set(z, z, 1); });
      }
      let lastPhase = -1;
      scenelet(0.9, (g, dt, k, t) => {
        if (!g.children.length) g.add(glow);
        const phase = t < 0.07 ? 0 : t < 0.12 ? -1 : t < 0.24 ? 1 : t < 0.3 ? -1 : t < 0.36 ? 2 : -1;
        if (phase >= 0 && phase !== lastPhase) { strike(g); if (phase === 1 && ctx.big) screenFlash('#27324f', 300, 0.6, 'multiply'); }
        lastPhase = phase; for (const p of parts) p.visible = phase >= 0;
        const z = phase >= 0 ? 7 : 3 * k; glow.scale.set(z, z, 1); glow.material.opacity = phase >= 0 ? 1 : k * 0.6;
        if (t > 0.36 && Math.random() < 0.5) {   // crackle left on the ground
          const a = hit.clone().add(V(rnd(0.8), 0.05, rnd(0.8))), arc = jag(a, a.clone().add(V(rnd(1), Math.random() * 0.6, rnd(1))), 4, 0.25);
          for (let i = 0; i < arc.length - 1; i++) { const b = beam(arc[i], arc[i + 1], 0.08, 0x3fa8ff); add(b, 0.06, () => {}); }
        }
      });
    },
    // the enemy erupts into a pillar of fire: a white-hot core, a column of flame, a ring of fire on the scorched
    // floor, the dark husk shrinking inside it, embers spiralling up and smoke rolling off the top
    'x-ember'(at, ctx = {}) {
      const world = ctx.world, fy = floorBelow(at, world), base = V(at.x, fy, at.z), c = at.clone().add(V(0, 0.5, 0));
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: TEX.scorch(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      scorch.rotation.x = -Math.PI / 2; scorch.position.copy(base).add(V(0, 0.02, 0));
      add(scorch, 3.2, (dt, k, t) => { const z = 0.3 + ease(t / 0.4) * 0.7; scorch.scale.set(z, z, 1); scorch.material.opacity = Math.min(1, k * 2) * 0.85; });
      const husk = sprite(TEX.glow(), 0x1a0c06); husk.position.copy(c);
      add(husk, 0.9, (dt, k, t) => { const z = 1.6 * (1 - ease(t / 0.9)) + 0.05; husk.scale.set(z, z * 1.3, 1); husk.material.opacity = 0.95; });
      const core = additive(TEX.glow(), 0xffb040); core.position.copy(c);
      add(core, 1.1, (dt, k, t) => { const z = 3.4 * Math.min(1, t * 8) * (0.7 + 0.3 * Math.sin(t * 40)) * k; core.scale.set(z, z * 1.3, 1); core.material.opacity = 0.75 * k; });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.copy(base).add(V(0, 0.05, 0));
      add(ring, 0.5, (dt, k) => { const z = 0.5 + (1 - k) * 4; ring.scale.set(z, z, 1); ring.material.opacity = k * 0.9; });
      const flame = (p, h, life, tint = 0xffffff) => {
        const f = additive(TEX.flame(), tint); f.position.copy(p); const sway = rnd(0.6), ph = Math.random() * 6;
        add(f, life, (dt, k, t) => { f.position.y += dt * (1.2 + h * 0.5); f.position.x += Math.sin(t * 9 + ph) * dt * sway; const z = h * Math.sin(Math.min(1, t / life) * Math.PI); f.scale.set(z * 0.55, z, 1); f.material.opacity = Math.min(1, k * 2); });
      };
      scenelet(1.6, (g, dt, k, t) => {
        if (t < 1.1) for (let i = 0; i < 3; i++) flame(c.clone().add(V(rnd(0.35), -0.4 + rnd(0.2), rnd(0.35))), 1.4 + Math.random() * 1.4 * (1 - t), 0.5 + Math.random() * 0.3, Math.random() < 0.3 ? 0xfff0c0 : 0xffffff);   // the column
        if (t < 1.3 && Math.random() < 0.8) { const a = Math.random() * 6.283, r = 0.9 + Math.random() * 0.4 * Math.min(1, t * 3); flame(base.clone().add(V(Math.cos(a) * r, 0.25, Math.sin(a) * r)), 0.5 + Math.random() * 0.5, 0.4); }   // the ring of fire
        if (t < 1.2) {   // embers spiralling up out of it
          const e = additive(TEX.glow(), Math.random() < 0.5 ? 0xffa040 : 0xff5a10), a0 = Math.random() * 6.283, r0 = 0.2 + Math.random() * 0.6, sp = 2 + Math.random() * 3, rise = 1.5 + Math.random() * 2.5;
          add(e, 1.4, (dt2, k2, t2) => { e.position.copy(c).add(V(Math.cos(a0 + t2 * sp) * r0 * (1 + t2), t2 * rise, Math.sin(a0 + t2 * sp) * r0 * (1 + t2))); const z = 0.1 * k2 * (0.6 + 0.4 * Math.sin(t2 * 30 + a0)) + 0.02; e.scale.set(z, z, 1); });
        }
        if (t > 0.2 && t < 1.4 && Math.random() < 0.35) {   // smoke rolling off the top
          const sm = sprite(TEX.glow(), 0x3a3430, { opacity: 0 }); sm.position.copy(c).add(V(rnd(0.4), 1.6 + Math.random() * 0.6, rnd(0.4))); const v = V(rnd(0.4), 0.9 + Math.random() * 0.6, rnd(0.4));
          add(sm, 1.8, (dt2, k2, t2) => { sm.position.addScaledVector(v, dt2); const z = 0.8 + t2 * 1.6; sm.scale.set(z, z, 1); sm.material.opacity = 0.35 * Math.min(1, t2 * 4) * k2; });
        }
      });
    },
    // a small black hole opens where the enemy was: a patch of deep space around it, a glowing spiral accretion disk,
    // a bright photon ring hugging the dark, stars and the enemy's pieces spiralling in; then it collapses and
    // flings the light back out as a violet shockwave and a spray of stars
    'x-void'(at, ctx = {}) {
      const big = !!ctx.big, SC = ctx.scale || 1;
      const c = at.clone().add(V(0, 0.5, 0)), cd = camDir(), right = V().crossVectors(cd, UP).normalize(), up = V().crossVectors(right, cd).normalize();
      const space = sprite(TEX.spacedisc(), 0xffffff); space.renderOrder = 1;
      const neb = sprite(TEX.glow(), 0x7a3fe6, { blending: THREE.AdditiveBlending }); neb.renderOrder = 2;
      const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.renderOrder = 4;
      const photon = sprite(TEX.ring(), 0xf0e0ff, { blending: THREE.AdditiveBlending }); photon.renderOrder = 5;
      const disk = new THREE.Mesh(new THREE.RingGeometry(1.05, 2.8, 96, 4), new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, op: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float t, op; varying vec2 vP;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){ float r = length(vP), a = atan(vP.y, vP.x);
            float arm = pow(0.5 + 0.5 * sin(a * 2.0 - log(r) * 6.0 - t * 4.0), 2.0);
            float fine = 0.5 + 0.5 * sin(a * 9.0 - log(r) * 14.0 - t * 7.0);
            float spk = step(0.975, h(floor(vec2(a * 30.0 - t * 3.0, r * 22.0))));
            float fall = smoothstep(2.8, 1.4, r) * smoothstep(1.03, 1.15, r);
            vec3 hot = vec3(1.0, 0.9, 0.78), mid = vec3(0.95, 0.38, 0.78), cold = vec3(0.3, 0.25, 1.0);
            vec3 col = mix(hot, mix(mid, cold, smoothstep(1.6, 2.6, r)), smoothstep(1.1, 1.7, r));
            float lum = fall * (0.25 + arm * 0.8 + fine * 0.25) + spk * fall * 1.8;
            gl_FragColor = vec4(col * lum * op, 1.0); }`,
      })); disk.renderOrder = 3;
      const stars = Array.from({ length: 34 }, () => {   // stars of the patch of sky, spiralling in
        const st = sprite(TEX.glow(), Math.random() < 0.6 ? 0xffffff : 0xc9a8ff, { blending: THREE.AdditiveBlending }); st.renderOrder = 3;
        return { m: st, r: 1.2 + Math.random() * 2.4, a: Math.random() * 6.28, z: 0.05 + Math.random() * 0.1 };
      });
      const shards = Array.from({ length: 12 }, () => {
        const geo = new THREE.BufferGeometry(), s = 0.1 + Math.random() * 0.16; geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s, rnd(0.08), 0, rnd(0.1), s, 0], 3));
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: Math.random() < 0.3 ? 0xe0301e : 0x0d0c0b, side: THREE.DoubleSide, transparent: true }));
        return { m, r: 0.8 + Math.random() * 1.6, a: Math.random() * 6.28, y: rnd(0.8), sp: V(rnd(9), rnd(9), rnd(9)) };
      });
      const tilt = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), cd.clone().negate().lerp(UP, 0.82).normalize());   // the disk seen nearly edge-on, tipped toward you
      let banged = false;
      scenelet(2.2, (g, dt, k, t) => {
        if (!g.children.length) { g.add(space, neb, hole, disk, photon, ...stars.map(s => s.m), ...shards.map(s => s.m)); disk.quaternion.copy(tilt); }
        const grow = ease(t / 0.35), crush = t > 1.15 ? Math.max(0, 1 - (t - 1.15) / 0.12) : 1, R = 0.45 * grow * crush * SC, sky = ease(t / 0.3) * Math.max(0, 1 - Math.max(0, t - 1.2) / 0.7);
        space.position.copy(c).addScaledVector(cd, 0.8); const sz = 6.5 * SC * (0.6 + 0.4 * sky); space.scale.set(sz, sz, 1); space.material.opacity = 0.92 * sky;
        neb.position.copy(space.position); neb.scale.set(sz * 0.7, sz * 0.4, 1); neb.material.rotation = t * 0.2; neb.material.opacity = 0.35 * sky; space.material.rotation = -t * 0.25;
        hole.position.copy(c); hole.scale.setScalar(Math.max(0.001, R));
        disk.position.copy(c); disk.scale.setScalar(Math.max(0.001, R * 1.15)); disk.material.uniforms.t.value = t; disk.material.uniforms.op.value = crush;
        photon.position.copy(c); const pz = R * 2.35; photon.scale.set(pz, pz, 1); photon.material.opacity = crush * (0.8 + 0.2 * Math.sin(t * 20));
        for (const s of stars) {
          if (t < 1.15) { s.r = Math.max(0.05, s.r - dt * (0.3 + 0.9 / s.r)); s.a += dt * (1 + 3 / s.r); }
          s.m.visible = t < 1.15 && sky > 0.05;
          s.m.position.copy(c).addScaledVector(right, Math.cos(s.a) * s.r * SC).addScaledVector(up, Math.sin(s.a) * s.r * SC * 0.45);
          const z = s.z * SC * (0.6 + 0.4 * Math.sin(t * 15 + s.a * 9)); s.m.scale.set(z, z, 1);
        }
        for (const s of shards) {
          if (t < 1.15) { s.r = Math.max(0.05, s.r - dt * (0.6 + 1.4 / s.r)); s.a += dt * (2 + 4 / s.r); }
          s.m.visible = t < 1.15 && s.r > 0.08;
          s.m.position.copy(c).add(V(Math.cos(s.a) * s.r * SC, s.y * Math.min(1, s.r / 2) * SC, Math.sin(s.a) * s.r * SC)); s.m.rotation.x += s.sp.x * dt; s.m.rotation.y += s.sp.y * dt;
          s.m.scale.setScalar((Math.min(1, s.r / 1.2) * 0.8 + 0.2) * SC);
        }
        if (t > 1.27 && !banged) {
          banged = true; if (big) screenFlash('#2a1450', 260, 0.55, 'multiply');
          const flash = lit(TEX.glow(), 0xffffff); flash.position.copy(c); flash.renderOrder = 6; add(flash, 0.3, (dt2, k2) => { const z = 4 * SC * (1.3 - k2); flash.scale.set(z, z, 1); flash.material.opacity = k2; });
          const wave = sprite(TEX.ring(), 0x8a4fff); wave.position.copy(c); add(wave, 0.7, (dt2, k2) => { const z = (0.5 + (1 - k2) * 9) * SC; wave.scale.set(z, z, 1); wave.material.opacity = k2; });
          for (let i = 0; i < 46; i++) {   // what was swallowed is flung back out as starlight
            const st = sprite(TEX.glow(), Math.random() < 0.5 ? 0x6a2fd6 : 0x1a0a3a); st.position.copy(c); const v = right.clone().multiplyScalar(rnd(1)).addScaledVector(up, rnd(0.5)).addScaledVector(cd, rnd(0.5)).normalize().multiplyScalar((5 + Math.random() * 7) * SC);
            add(st, 0.8, (dt2, k2) => { v.multiplyScalar(1 - dt2 * 2.5); st.position.addScaledVector(v, dt2); const z = 0.14 * k2 + 0.03; st.scale.set(z, z, 1); });
          }
        }
      });
    },
  };

  /** one frame of a Mythic trail for a source (you or your ghost); S0 holds its counters */
  function trail(id, S0, src, at, fast, dash, dt, now, world) {
    const amt = Math.max(fast, dash ? 1 : 0); if (amt <= 0) return;
    S0.acc = (S0.acc || 0) + dt * amt * (dash ? 110 : 65);
    const back = V(-src.vel.x, 0, -src.vel.z); if (back.lengthSq() > 0.01) back.normalize();
    while (S0.acc >= 1) {
      S0.acc--;
      if (id === 'x-dragon') {   // gold embers swirling round your line, with the odd scale catching the light
        const glint = Math.random() < 0.15, e = additive(glint ? TEX.glow() : TEX.glow(), glint ? 0xfff0b0 : 0xffb030);
        const ph = Math.random() * 6, r = 0.3 + Math.random() * 0.5, base = at.clone().add(V(0, rnd(0.6), 0)).addScaledVector(back, 0.4), s0 = glint ? 0.35 : 0.16;
        add(e, 0.9, (dt2, k2, t2) => { e.position.copy(base).add(V(Math.cos(ph + t2 * 6) * r * (1 + t2), t2 * 0.5, Math.sin(ph + t2 * 6) * r * (1 + t2))); const z = s0 * k2 * (glint ? 0.6 + 0.4 * Math.sin(t2 * 30) : 1); e.scale.set(z, z, 1); e.material.opacity = k2; });
      } else if (id === 'x-night') {   // twinkling stardust and soft nebula puffs
        if (Math.random() < 0.18) {
          const n = additive(TEX.glow(), Math.random() < 0.5 ? 0x1a1450 : 0x3b1f8a); n.position.copy(at).add(V(rnd(0.4), rnd(0.5), rnd(0.4)));
          add(n, 1.6, (dt2, k2, t2) => { const z = 0.6 + t2 * 1.2; n.scale.set(z, z, 1); n.material.opacity = 0.28 * k2; });
        } else {
          const s = additive(TEX.glow(), Math.random() < 0.5 ? 0x5a6cff : 0x9b7bff), ph = Math.random() * 6, z0 = 0.08 + Math.random() * 0.12; s.position.copy(at).add(V(rnd(0.5), rnd(0.7), rnd(0.5)));
          add(s, 1.8, (dt2, k2, t2) => { const z = z0 * (0.5 + 0.5 * Math.sin(t2 * 12 + ph)) * k2 + 0.01; s.scale.set(z, z, 1); });
        }
      } else if (id === 'x-storm') {   // lightning arcing from you to the floor, and sparks
        if (Math.random() < 0.22) {
          const from = at.clone().add(V(rnd(0.3), 0.3, rnd(0.3))), fy = floorBelow(from, world), to = V(from.x + rnd(1.2), fy + 0.02, from.z + rnd(1.2));
          const pts = jag(from, to, 5, 0.3);
          for (let i = 0; i < pts.length - 1; i++) { const b = beam(pts[i], pts[i + 1], 0.06, 0xffffff); b.renderOrder = 3; add(b, 0.07, () => {}); const gl = beam(pts[i], pts[i + 1], 0.3, 0x2f7fe6, 0.7); add(gl, 0.07, () => {}); }
        } else {
          const s = additive(TEX.glow(), 0x3fa8ff); s.position.copy(at).add(V(rnd(0.3), rnd(0.4), rnd(0.3))); const v = V(rnd(3), Math.random() * 3, rnd(3)).addScaledVector(back, 2);
          add(s, 0.35, (dt2, k2) => { v.y -= 12 * dt2; s.position.addScaledVector(v, dt2); const z = 0.09 * k2 + 0.02; s.scale.set(z, z, 1); });
        }
      } else if (id === 'x-ember') {   // embers rising and little flames where you've just been
        if (Math.random() < 0.3) {
          const f = additive(TEX.flame(), 0xffffff); f.position.copy(at).add(V(rnd(0.25), -0.5 + rnd(0.2), rnd(0.25)));
          add(f, 0.4, (dt2, k2, t2) => { f.position.y += dt2 * 1.2; const z = 0.6 * Math.sin(Math.min(1, t2 / 0.4) * Math.PI); f.scale.set(z * 0.55, z, 1); f.material.opacity = k2; });
        } else {
          const e = additive(TEX.glow(), Math.random() < 0.5 ? 0xffa040 : 0xff5a10); e.position.copy(at).add(V(rnd(0.4), rnd(0.5), rnd(0.4)));
          const v = V(rnd(0.4), 0.8 + Math.random() * 1.2, rnd(0.4)), ph = Math.random() * 6;
          add(e, 1.2, (dt2, k2, t2) => { v.x += rnd(2) * dt2; e.position.addScaledVector(v, dt2); const z = 0.08 * (0.6 + 0.4 * Math.sin(t2 * 28 + ph)) * k2 + 0.015; e.scale.set(z, z, 1); });
        }
      } else if (id === 'x-void') {   // stars and the odd tiny spiral galaxy, swirling into your wake
        const r0 = 0.3 + Math.random() * 0.5, a0 = Math.random() * 6.283, ph = Math.random() * 6, base = at.clone().addScaledVector(back, 0.3);
        if (Math.random() < 0.12) {
          const gx = sprite(TEX.galaxy(), Math.random() < 0.5 ? 0xc9a8ff : 0x8fb0ff); gx.position.copy(base).add(V(rnd(0.5), rnd(0.5), rnd(0.5))); const z0 = 0.35 + Math.random() * 0.35;
          add(gx, 1.4, (dt2, k2, t2) => { gx.material.rotation = ph + t2 * 3; const z = z0 * Math.min(1, t2 * 5) * k2; gx.scale.set(z, z * 0.6, 1); gx.material.opacity = k2; });
        } else {
          const st = sprite(TEX.glow(), Math.random() < 0.55 ? 0x2a1460 : 0x7a4fe0); const z0 = 0.06 + Math.random() * 0.1;
          add(st, 1.0, (dt2, k2, t2) => { st.position.copy(base).add(V(Math.cos(a0 + t2 * 5) * r0 * k2, rnd(0.02) + Math.sin(ph) * 0.4, Math.sin(a0 + t2 * 5) * r0 * k2)); const z = z0 * (0.5 + 0.5 * Math.sin(t2 * 20 + ph)) + 0.02; st.scale.set(z, z, 1); st.material.opacity = k2; });
        }
      }
    }
  }

  // ---------- finishers: each set's own moment as you cross the finish line (lengths: finisherplan.js) ----------
  // A finisher draws in the world ahead of you and on layers over the whole screen; stopFinisher() clears it all
  // at once (a skip, a restart). The world parts end on their own.
  const fin = { layers: new Set(), timers: new Set() };
  const later = (sec, fn) => { const h = setTimeout(() => { fin.timers.delete(h); fn(); }, sec * 1000); fin.timers.add(h); };
  const clamp01 = v => Math.max(0, Math.min(1, v)), ramp = (t, a, b) => clamp01((t - a) / (b - a));
  /** a canvas over the whole screen, cleared and drawn by draw(g, W, H, t) every frame for dur seconds */
  function screenLayer(dur, draw, z = 4) {
    const c = document.createElement('canvas'), dpr = Math.min(1.5, devicePixelRatio || 1);
    c.className = 'mythlayer'; Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: z });
    document.body.appendChild(c); const g = c.getContext('2d'), t0 = performance.now(), L = { c, raf: 0, end: null };
    fin.layers.add(L);
    const done = () => { cancelAnimationFrame(L.raf); c.remove(); fin.layers.delete(L); L.end?.(); };
    const step = () => {
      const t = (performance.now() - t0) / 1000; if (t > dur || !c.isConnected) { done(); return; }
      const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
      try { draw(g, W, H, t); } catch (err) { console.warn('finisher layer', err); done(); return; }
      L.raf = requestAnimationFrame(step);
    };
    L.done = done; step(); return L;
  }
  const gameCanvas = () => document.getElementById('game');
  function unwarp() { const gc = gameCanvas(); if (gc) { gc.style.transform = ''; gc.style.filter = ''; } }
  function stopFinisher() {
    for (const h of fin.timers) clearTimeout(h); fin.timers.clear();
    for (const L of [...fin.layers]) L.done(); unwarp();
  }
  const onScreen = p => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; };
  /** a soft round light: rgb as 'r,g,b' */
  const glow = (g, x, y, r, rgb, a) => { if (r <= 0 || a <= 0) return; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  /** a four-point star of light */
  const glint = (g, x, y, r, a) => { if (a <= 0) return; g.save(); g.globalAlpha = Math.min(1, a); g.fillStyle = '#fff'; for (const [sx, sy] of [[1, 0.07], [0.07, 1]]) { g.beginPath(); g.ellipse(x, y, r * sx, r * sy, 0, 0, 6.283); g.fill(); } g.restore(); };
  /** stroke the first fraction k (0..1) of a polyline of screen points */
  function partLine(g, pts, k) {
    let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let left = total * clamp01(k); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && left > 0; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay), f = Math.min(1, left / (d || 1));
      g.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); left -= d;
    }
    g.stroke();
  }

  // ----- Starfall: night falls over the whole screen and one great constellation draws itself across it -----
  function starfall() {
    const C = constellation(), S0 = 0.65, D = 1.85;   // the figure draws from S0 for D seconds
    const field = Array.from({ length: 280 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() < 0.07 ? 1.5 : 0.35 + Math.random() * 0.75, ph: Math.random() * 6, f: 1.5 + Math.random() * 5 }));
    const neb = ['70,40,170', '30,70,180', '130,40,150', '20,100,160', '60,30,130'].map(col => ({ x: Math.random(), y: 0.1 + Math.random() * 0.7, r: 0.3 + Math.random() * 0.35, col }));
    const shoot = Array.from({ length: 5 }, (_, i) => ({ t: 2.7 + i * 0.12, x: 0.35 + Math.random() * 0.6, y: 0.02 + Math.random() * 0.3, dx: -(0.4 + Math.random() * 0.25), dy: 0.2 + Math.random() * 0.15 }));
    screenLayer(3.6, (g, W, H, t) => {
      const sc = H / 720, dark = ramp(t, 0, 0.5) * (1 - ramp(t, 3.05, 3.6)), fade = 1 - ramp(t, 3.0, 3.55);
      const flare = ramp(t, 2.55, 2.68) * (1 - ramp(t, 2.68, 3.3));
      g.fillStyle = `rgba(2,4,14,${0.94 * dark})`; g.fillRect(0, 0, W, H);
      for (const n of neb) glow(g, n.x * W, n.y * H, n.r * H, n.col, 0.2 * dark);
      for (const s of field) { const a = dark * ramp(t, 0.15, 0.8) * (0.35 + 0.65 * Math.sin(t * s.f + s.ph) ** 2); g.fillStyle = `rgba(225,232,255,${a})`; g.fillRect(s.x * W, s.y * H, s.r * sc * 2, s.r * sc * 2); }
      const P = i => [C.stars[i].x * W, C.stars[i].y * H];
      g.lineCap = 'round';
      for (const l of C.lines) {
        const k = ease((t - S0 - l.at * D) / 0.3); if (k <= 0) continue;
        const [ax, ay] = P(l.a), [bx, by] = P(l.b), ex = ax + (bx - ax) * k, ey = ay + (by - ay) * k;
        g.strokeStyle = `rgba(120,160,255,${(0.28 + flare * 0.45) * fade})`; g.lineWidth = (7 + flare * 10) * sc; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
        g.strokeStyle = `rgba(238,244,255,${0.92 * fade})`; g.lineWidth = (1.8 + flare * 1.6) * sc; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
        if (k < 1) { glow(g, ex, ey, 18 * sc, '200,215,255', 0.9 * fade); glint(g, ex, ey, 12 * sc, fade); }   // the point of light drawing it
      }
      C.stars.forEach((s, i) => {   // each star lights with a burst as its line reaches it
        const k = t - (S0 + s.at * D); if (k < 0) return;
        const pop = Math.max(0, 1 - k / 0.45), tw = 0.8 + 0.2 * Math.sin(t * 7 + i * 2), size = (s.size === 2 ? 1.6 : 1) * sc, [x, y] = P(i);
        glow(g, x, y, (28 + pop * 70 + flare * 50) * size, '170,195,255', (0.45 + pop * 0.55) * fade);
        glint(g, x, y, (16 + pop * 46 + flare * 36) * size * tw, fade);
        g.fillStyle = `rgba(255,255,255,${fade})`; g.beginPath(); g.arc(x, y, 3.4 * size, 0, 6.283); g.fill();
      });
      if (t > 2.55 && t < 3.45) { const k = (t - 2.55) / 0.9; g.strokeStyle = `rgba(205,220,255,${0.65 * (1 - k)})`; g.lineWidth = (5 - k * 3) * sc; g.beginPath(); g.arc(W / 2, H / 2, ease(k) * Math.hypot(W, H) * 0.62, 0, 6.283); g.stroke(); }
      for (const s of shoot) {
        const k = (t - s.t) / 0.5; if (k < 0 || k > 1) continue;
        const x = (s.x + s.dx * k) * W, y = (s.y + s.dy * k) * H, tx = x - s.dx * 0.3 * W, ty = y - s.dy * 0.3 * H, gr = g.createLinearGradient(x, y, tx, ty);
        gr.addColorStop(0, `rgba(255,255,255,${1 - k})`); gr.addColorStop(1, 'rgba(160,190,255,0)'); g.strokeStyle = gr; g.lineWidth = 2.6 * sc; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
        glint(g, x, y, 10 * sc, 1 - k);
      }
    });
  }

  // ----- Ashfall: the screen burns in from its edges, faster and faster, then blows apart from the middle -----
  function ashfall(world, eye, f, right) {
    const BW = 320, BH = 180, bc = document.createElement('canvas'); bc.width = BW; bc.height = BH;
    const bg = bc.getContext('2d'), img = bg.createImageData(BW, BH), field = new Float32Array(BW * BH);
    const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const nz = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return (hsh(ix, iy) * (1 - ux) + hsh(ix + 1, iy) * ux) * (1 - uy) + (hsh(ix, iy + 1) * (1 - ux) + hsh(ix + 1, iy + 1) * ux) * uy; };
    // how soon each spot burns: 0 at the edges, 1 in the middle, ragged
    for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
      const e = Math.min(Math.min(x, BW - 1 - x) / (BW / 2), Math.min(y, BH - 1 - y) / (BH / 2));
      field[y * BW + x] = e * 0.82 + (nz(x / 22, y / 22) * 0.6 + nz(x / 7, y / 7) * 0.3 + nz(x / 2.5, y / 2.5) * 0.1) * 0.18;
    }
    const BOOM = 1.85, embers = [], ash = [];
    const prog = t => 0.97 * Math.pow(clamp01(t / BOOM), 1.7);   // slow at first, racing in at the end
    screenLayer(3.4, (g, W, H, t) => {
      const sc = H / 720, p = prog(t), charA = t < BOOM ? 1 : 1 - ramp(t, BOOM, BOOM + 0.35), d = img.data;
      if (t < BOOM) { const hr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H * 0.6); hr.addColorStop(0, `rgba(255,140,40,${0.1 + p * 0.25})`); hr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = hr; g.fillRect(0, 0, W, H); }   // the heat, in the part still left
      if (charA > 0) {
        const flick = 0.7 + 0.3 * Math.sin(t * 9);   // the embers in the char glow and dim together
        for (let i = 0; i < BW * BH; i++) {
          const v = field[i], k = i * 4;
          if (v < p - 0.05) { const em = Math.max(0, nz(i % BW / 9 + t * 1.5, Math.floor(i / BW) / 9 - t) - 0.8) * 5 * flick; d[k] = 12 + em * 200; d[k + 1] = 8 + em * 60; d[k + 2] = 6 + em * 8; d[k + 3] = 250; }   // burnt through, a few embers glowing in the char
          else if (v < p) { const r = (v - (p - 0.05)) / 0.05; d[k] = 255; d[k + 1] = 80 + 160 * r; d[k + 2] = 10 + 90 * r; d[k + 3] = 255; }   // the burning edge
          else if (v < p + 0.06) { const r = 1 - (v - p) / 0.06; d[k] = 110; d[k + 1] = 60; d[k + 2] = 20; d[k + 3] = 150 * r; }   // scorched, browning ahead of it
          else d[k + 3] = 0;
        }
        bg.putImageData(img, 0, 0); g.globalAlpha = charA; g.imageSmoothingEnabled = true; g.drawImage(bc, 0, 0, W, H); g.globalAlpha = 1;
      }
      if (t < BOOM) {   // embers flicking off the burning edge, more as it speeds up
        for (let n = 0; n < 2 + p * 10; n++) { const side = Math.random() * 4 | 0, u = Math.random(), ix = p / 2 * W, iy = p / 2 * H;
          const x = side < 2 ? ix + u * (W - 2 * ix) : side === 2 ? ix : W - ix, y = side >= 2 ? iy + u * (H - 2 * iy) : side === 0 ? iy : H - iy;
          embers.push({ x, y, vx: (W / 2 - x) * 0.15 + (Math.random() - 0.5) * 120 * sc, vy: -60 * sc - Math.random() * 160 * sc, life: 0.6 + Math.random() * 0.6, age: 0, r: (1 + Math.random() * 2.5) * sc }); }
      }
      if (t >= BOOM && !ash.length) for (let i = 0; i < 220; i++) {   // the char breaks up and is blown outward as ash
        const x = Math.random() * W, y = Math.random() * H, dx = x - W / 2, dy = y - H / 2, dl = Math.hypot(dx, dy) || 1, sp = (500 + Math.random() * 1400) * sc;
        ash.push({ x, y, vx: dx / dl * sp, vy: dy / dl * sp, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, s: (4 + Math.random() * 14) * sc, hot: Math.random() < 0.3, age: 0 });
      }
      const dt = 1 / 60;
      for (let i = embers.length - 1; i >= 0; i--) { const e = embers[i]; e.age += dt; if (e.age > e.life) { embers.splice(i, 1); continue; } e.x += e.vx * dt; e.y += e.vy * dt; glow(g, e.x, e.y, e.r * 4, '255,150,40', 1 - e.age / e.life); }
      if (t >= BOOM) {
        const k = t - BOOM, R = ease(k / 0.4) * Math.hypot(W, H) * 0.8, a = 1 - ramp(k, 0.25, 1.3);
        const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(1, R));
        gr.addColorStop(0, `rgba(255,255,235,${a})`); gr.addColorStop(0.25, `rgba(255,220,110,${a * 0.95})`); gr.addColorStop(0.55, `rgba(255,120,20,${a * 0.8})`); gr.addColorStop(0.85, `rgba(170,30,10,${a * 0.5})`); gr.addColorStop(1, 'rgba(60,10,5,0)');
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const ring = ease(k / 0.55) * Math.hypot(W, H) * 0.75; g.strokeStyle = `rgba(255,235,190,${0.8 * (1 - ramp(k, 0, 0.6))})`; g.lineWidth = (18 - k * 20) * sc; if (g.lineWidth > 0) { g.beginPath(); g.arc(W / 2, H / 2, ring, 0, 6.283); g.stroke(); }
        for (const s of ash) {
          s.age += dt; s.vx *= 0.96; s.vy = s.vy * 0.96 + 40 * sc * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
          const al = 1 - ramp(s.age, 0.6, 1.45); if (al <= 0) continue;
          g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.fillStyle = s.hot ? `rgba(255,${120 + Math.random() * 60 | 0},30,${al})` : `rgba(28,22,18,${al})`; g.fillRect(-s.s / 2, -s.s / 3, s.s, s.s * 0.66); g.restore();
        }
      }
    });
    later(BOOM, () => {   // the blast in the world too: fire bursting up ahead
      screenFlash('#ffe0a0', 700, 0.75);
      for (const [s, d] of [[0, 7], [-4, 9], [4, 9]]) BURSTS['x-ember'](eye.clone().addScaledVector(f, d).addScaledVector(right, s).add(V(0, -0.8, 0)), { vel: V(), heading: f.clone(), now: performance.now() / 1000, world, big: true });
    });
  }

  // ----- Ink Dragon: one great dragon coils up a column of air, turns at the top, dives and crashes into the ground -----
  function dragon(world, eye, f, right) {
    const base = eye.clone().addScaledVector(f, 40); base.y = floorBelow(base, world);
    const hitP = eye.clone().addScaledVector(f, 9); hitP.y = floorBelow(hitP, world);
    const clock = () => performance.now() / 1000, CLIMB = 1.9, HIT = 3.05, a0 = Math.PI * 1.5, turns = 2.25, spin = Math.random() < 0.5 ? 1 : -1;
    const helix = t => { const u = clamp01(t / CLIMB), a = a0 + spin * u * turns * 6.283, r = 9 * (1 - 0.3 * u);   // the whole climb stays in view
      return base.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r).add(V(0, 1 + (u * 0.75 + u * u * 0.25) * 21, 0)); };
    // the dive: a curve from the top of the climb, out and over, straight down onto the ground just ahead of you
    const P0 = helix(CLIMB), tan = P0.clone().sub(helix(CLIMB - 0.02)).normalize(), P1 = P0.clone().addScaledVector(tan, 10).add(V(0, 4, 0)), P2 = hitP.clone().add(V(0, 9, 0)).addScaledVector(f, 12), P3 = hitP.clone();   // over the top, then down at you
    const bez = s => { const m = 1 - s; return P0.clone().multiplyScalar(m * m * m).addScaledVector(P1, 3 * m * m * s).addScaledVector(P2, 3 * m * s * s).addScaledVector(P3, s * s * s); };
    const at = t => (t <= CLIMB ? helix(t) : bez(Math.pow(clamp01((t - CLIMB) / (HIT - CLIMB)), 1.9)));
    const body = createRibbon(scene, camera, { life: 1.35, width: 4.8, map: TEX.scaleStrip(), color: 0xffffff, taper: 0.9, minStep: 0.15 });
    const spine = createRibbon(scene, camera, { life: 1.3, width: 0.9, map: TEX.spines(), color: 0xe0a91b, taper: 0.95, minStep: 0.15 });
    const mane = createRibbon(scene, camera, { life: 0.6, width: 2.6, color: 0xc8342a, color2: 0xe0a91b, opacity: 0.85, taper: 1, wobble: 1.2, minStep: 0.15 });
    const hd = sprite(TEX.head(), 0xffffff, { depthWrite: false }); hd.renderOrder = 4;
    for (const r of [body, spine, mane]) add(r.mesh, HIT + 1.2, () => r.update(clock()));
    let prev = null;
    scenelet(HIT, (g, dt, k, t) => {
      if (!g.children.length) g.add(hd);
      const p = at(t), n = clock(), grow = Math.min(1, t * 4);
      body.push(p, n, grow); spine.push(p.clone().add(V(0, 1.6, 0)), n, grow); mane.push(p.clone().add(V(0, 0.9, 0)), n, 1);
      hd.position.copy(p).add(V(0, 0.3, 0)); const hz = 7.5 * grow; hd.scale.set(hz, hz, 1); hd.material.opacity = 1;
      if (prev) { const sv = p.clone().project(camera), sp = prev.clone().project(camera); hd.material.rotation = Math.atan2(sv.y - sp.y, sv.x - sp.x) + (sv.x < sp.x ? Math.PI : 0); hd.scale.x = (sv.x < sp.x ? -1 : 1) * hz; }
      prev = p.clone();
      if (Math.random() < 0.7) {   // gold flecks shed from the body
        const pts = body.points, q = pts[Math.floor(Math.random() * pts.length)]?.p; if (!q) return;
        const e = additive(TEX.glow(), Math.random() < 0.7 ? 0xe0a91b : 0xc8342a); e.position.copy(q).add(V(rnd(1), rnd(1), rnd(1)));
        const v = V(rnd(0.6), -1 - Math.random(), rnd(0.6));
        add(e, 1.2, (dt2, k2) => { e.position.addScaledVector(v, dt2); const zz = 0.35 * k2; e.scale.set(zz, zz, 1); e.material.opacity = k2; });
      }
    });
    later(HIT, () => {
      screenFlash('#0b0a09', 260, 0.55, 'multiply');
      // the ink explosion: a black crater spreading on the ground, blots thrown up and out, gold flying
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.blot(), color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      pool.rotation.x = -Math.PI / 2; pool.rotation.z = Math.random() * 6; pool.position.copy(hitP).add(V(0, 0.03, 0));
      add(pool, 3, (dt, k, t) => { const z = 13 * ease(t / 0.3); pool.scale.set(z, z, 1); pool.material.opacity = Math.min(1, k * 3); });
      for (let i = 0; i < 70; i++) {
        const b = sprite(TEX.blot(), 0xffffff), v = V(rnd(1), 0.4 + Math.random(), rnd(1)).normalize().multiplyScalar(6 + Math.random() * 14), z0 = 0.6 + Math.random() * 1.8;
        b.position.copy(hitP).add(V(rnd(1.5), 0.5, rnd(1.5))); b.material.rotation = Math.random() * 6;
        add(b, 1.4 + Math.random() * 0.6, (dt, k) => { v.y -= 22 * dt; b.position.addScaledVector(v, dt); b.scale.set(z0, z0, 1); b.material.opacity = Math.min(1, k * 3); });
      }
      for (let i = 0; i < 50; i++) {
        const e = additive(TEX.glow(), Math.random() < 0.75 ? 0xffc94a : 0xc8342a), v = V(rnd(1), Math.random(), rnd(1)).normalize().multiplyScalar(8 + Math.random() * 12);
        e.position.copy(hitP).add(V(0, 0.6, 0)); add(e, 1.2, (dt, k) => { v.y -= 14 * dt; e.position.addScaledVector(v, dt); const z = 0.3 * k + 0.05; e.scale.set(z, z, 1); });
      }
      // and the ink hits the screen: splats all over, dripping down
      const splats = inkSplats().map((b, i) => ({ ...b, delay: (i % 8) * 0.012 + Math.random() * 0.05, w: Array.from({ length: 22 }, () => 0.84 + Math.random() * 0.3), flecks: Array.from({ length: 3 }, () => [(Math.random() - 0.5) * b.r * 1.4, (Math.random() - 0.5) * b.r * 1.4]) }));
      screenLayer(1.55, (g, W, H, t) => {
        const fade = 1 - ramp(t, 1.0, 1.55);
        for (const b of splats) {
          const k = ramp(t, b.delay, b.delay + 0.1); if (k <= 0) continue;
          const x = b.x * W, y = b.y * H, r = b.r * H * (k < 1 ? 0.5 + 0.6 * ease(k) : 1), dr = ease((t - b.delay - 0.15) / 1.1);
          g.fillStyle = `rgba(11,10,9,${0.96 * fade})`;
          // a round, wobbly edge: curves through the midpoints of the rim points
          const rim = b.w.map((m, i) => { const a = i / b.w.length * 6.283; return [x + Math.cos(a) * r * m, y + Math.sin(a) * r * m]; }), mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          g.beginPath(); g.moveTo(...mid(rim.at(-1), rim[0])); rim.forEach((p, i) => g.quadraticCurveTo(p[0], p[1], ...mid(p, rim[(i + 1) % rim.length]))); g.closePath(); g.fill();
          for (const d of b.drops) { g.beginPath(); g.arc(x + d.dx * H * ease(k), y + d.dy * H * ease(k), d.r * H, 0, 6.283); g.fill(); }
          for (const d of b.drips) { if (dr <= 0) continue; const len = d.len * H * dr, dx = x + d.dx * H, w2 = d.w * H; g.fillRect(dx - w2 / 2, y, w2, len); g.beginPath(); g.arc(dx, y + len, w2 * 0.75, 0, 6.283); g.fill(); }
          g.strokeStyle = `rgba(255,255,255,${0.14 * fade})`; g.lineWidth = r * 0.08; g.beginPath(); g.arc(x - r * 0.1, y - r * 0.1, r * 0.55, 3.6, 4.6); g.stroke();   // wet shine
          for (const [fx, fy] of b.flecks) glow(g, x + fx * H, y + fy * H, r * 0.12, '255,200,80', 0.9 * fade);   // gold caught in the ink
        }
      }, 5);
    });
  }

  // ----- Skysplitter: a tornado forms ahead, the lightning in it builds and builds, then a bolt cracks the screen -----
  function skysplitter(world, eye, f, right) {
    const base = eye.clone().addScaledVector(f, 26).addScaledVector(right, -2); base.y = floorBelow(base, world);
    const HGT = 24, BIG = 2.5, ctxAt = { vel: V(), heading: f.clone(), now: performance.now() / 1000, world };
    const parts = Array.from({ length: 320 }, () => { const u = Math.pow(Math.random(), 0.85); return { u, a: Math.random() * 6.283, sp: 4 + Math.random() * 3, s: 1.2 + Math.random() * 2.2, col: [0x2e3442, 0x434a5c, 0x5c6478, 0x1d222c][Math.random() * 4 | 0] }; });
    const debris = Array.from({ length: 60 }, () => ({ u: Math.random() * 0.3, a: Math.random() * 6.283, sp: 7 + Math.random() * 4, s: 0.15 + Math.random() * 0.3 }));
    scenelet(4.2, (g, dt, k, t) => {
      if (!g.children.length) { for (const p of parts) { p.m = sprite(TEX.glow(), p.col); g.add(p.m); } for (const d of debris) { d.m = sprite(TEX.glow(), 0x0d0c0b); g.add(d.m); } }
      const grow = ease(t / 0.9), fade = 1 - ramp(t, 3.4, 4.1), sway = Math.sin(t * 1.4) * 2;
      const place = (o, u, rr) => { const h = u * HGT * grow, r = (0.7 + u * u * 9 + u * 2) * (0.4 + 0.6 * grow) * rr;
        o.m.position.copy(base).addScaledVector(right, Math.cos(o.a) * r + sway * u * u).addScaledVector(f, Math.sin(o.a) * r).add(V(0, h, 0)); };
      for (const p of parts) { p.a += p.sp * dt * (1.3 - p.u * 0.6); place(p, p.u, 1); const z = p.s * (0.7 + p.u * 2.4) * grow; p.m.scale.set(z, z, 1); p.m.material.opacity = 0.55 * fade; }
      for (const d of debris) { d.a += d.sp * dt; place(d, d.u, 1.6); d.m.scale.set(d.s, d.s, 1); d.m.material.opacity = fade; }
    });
    // lightning inside the funnel and around its foot, coming faster and faster
    const inner = () => { const top = base.clone().add(V(rnd(3), HGT * 0.95, rnd(3))), end = base.clone().add(V(rnd(4), HGT * (0.1 + Math.random() * 0.5), rnd(4))), pts = jag(top, end, 8, 1.4);
      const g2 = new THREE.Group(); for (let i = 0; i < pts.length - 1; i++) g2.add(beam(pts[i], pts[i + 1], 0.9, 0x6fb8ff, 0.7), beam(pts[i], pts[i + 1], 0.25, 0xffffff, 1)); add(g2, 0.12, () => {}); };
    const flicks = [0.95, 1.35, 1.6, 1.82, 2.0, 2.13, 2.24, 2.33, 2.41];
    flicks.forEach((ts, i) => later(ts, () => { inner(); if (i % 2) BURSTS['x-storm'](base.clone().addScaledVector(right, rnd(9)).addScaledVector(f, rnd(5)).add(V(0, 0.5, 0)), ctxAt); }));
    later(BIG, () => { BURSTS['x-storm'](eye.clone().addScaledVector(f, 4.5).add(V(0, -0.5, 0)), { ...ctxAt, big: true }); screenFlash('#ffffff', 380, 0.95); });
    const cx = 0.5 + rnd(0.06), cy = 0.5 + rnd(0.05), cracks = glassCracks(cx, cy);
    screenLayer(4.0, (g, W, H, t) => {
      const sc = H / 720, dark = ramp(t, 0, 0.7) * (1 - ramp(t, 3.4, 4.0));
      g.fillStyle = `rgba(14,18,34,${0.5 * dark})`; g.fillRect(0, 0, W, H);
      for (const ts of flicks) { const k = (t - ts) / 0.09; if (k >= 0 && k < 1) { g.fillStyle = `rgba(215,232,255,${0.4 * (1 - k)})`; g.fillRect(0, 0, W, H); } }
      if (t < BIG) return;
      // the screen cracks: from the strike out to every edge, the web joining up behind
      const k = t - BIG, fade = 1 - ramp(t, 3.35, 4.0), P = q => [q[0] * W, q[1] * H];
      for (let i = 0; i < cracks.length; i += 2) {   // faint panes of glass catching the light between the rays
        const c = cracks[i]; if (c.kind !== 'ray') continue; const n = cracks.find((q, j) => j > i && q.kind === 'ray'); if (!n) continue;
        g.fillStyle = `rgba(200,225,255,${0.06 * fade})`; g.beginPath(); g.moveTo(cx * W, cy * H); for (const q of [c.pts[3], n.pts[3]]) g.lineTo(...P(q)); g.fill();
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const c of cracks) {
        const p = ease((k - c.at * 0.3) / 0.22); if (p <= 0) continue; const pts = c.pts.map(P);
        g.strokeStyle = `rgba(8,12,22,${0.6 * fade})`; g.lineWidth = (c.kind === 'ray' ? 3.2 : 2.2) * sc; partLine(g, pts, p);
        g.strokeStyle = `rgba(240,248,255,${0.95 * fade})`; g.lineWidth = (c.kind === 'ray' ? 1.4 : 0.9) * sc; g.save(); g.translate(-1 * sc, -1 * sc); partLine(g, pts, p); g.restore();
      }
      glow(g, cx * W, cy * H, 60 * sc, '225,240,255', 0.85 * fade); glint(g, cx * W, cy * H, 40 * sc * (1 - ramp(k, 0, 0.5)) + 10 * sc, fade);
    }, 5);
  }

  // ----- Event Horizon: a black hole opens, your cut splits it, the view warps, and it bursts into darkness -----
  function horizon(eye, f) {
    const hp = onScreen(eye.clone().addScaledVector(f, 10).add(V(0, 1.4, 0))), hx = clamp01(hp.x), hy = Math.min(0.6, Math.max(0.25, hp.y));
    const CUT = 1.15, BURST = 2.25, cutA = -0.55 + rnd(0.25), nx = -Math.sin(cutA), ny = Math.cos(cutA);
    const motes = Array.from({ length: 160 }, () => ({ a: Math.random() * 6.283, r0: 0.25 + Math.random() * 0.9, sp: 0.6 + Math.random() * 0.9, ph: Math.random() }));
    const hole = (g, R, t, sc) => {   // the hole at the origin: a tilted disc of glowing gas round a black centre, a thin ring of light at its edge
      glow(g, 0, 0, R * 3, '120,60,220', 0.45);
      const disc = (from, to) => { for (const [w, col] of [[0.5, '150,80,255,0.55'], [0.26, '255,190,240,0.85'], [0.08, '255,255,255,0.95']]) { g.strokeStyle = `rgba(${col})`; g.lineWidth = R * w; g.beginPath(); g.ellipse(0, 0, R * 2.1, R * 0.5, -0.25, from, to); g.stroke(); } };
      disc(Math.PI, Math.PI * 2);   // the far side of the disc, behind the hole
      g.fillStyle = '#020005'; g.beginPath(); g.arc(0, 0, R, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(255,240,255,0.9)'; g.lineWidth = Math.max(1.5 * sc, R * 0.035); g.beginPath(); g.arc(0, 0, R * 1.04, 0, 6.283); g.stroke();
      disc(0, Math.PI);   // the near side, across the front
      for (let i = 0; i < 6; i++) { const a = t * 3.2 + i * 1.047; glow(g, Math.cos(a) * R * 2.1 * Math.cos(-0.25) - Math.sin(a) * R * 0.5 * Math.sin(-0.25), Math.cos(a) * R * 2.1 * Math.sin(-0.25) + Math.sin(a) * R * 0.5 * Math.cos(-0.25), R * 0.35, '255,230,255', 0.5); }
    };
    const L = screenLayer(4.0, (g, W, H, t) => {
      const sc = H / 720, cx = hx * W, cy = hy * H, R = H * 0.15 * ease(t / 0.9), gc = gameCanvas(), D = Math.hypot(W, H);
      if (t < BURST + 0.2) {
        g.fillStyle = `rgba(12,4,26,${0.38 * ease(t / 0.9)})`; g.fillRect(0, 0, W, H);
        for (const m of motes) {   // light falling in, curling round as it goes
          const k = (t * m.sp + m.ph) % 1, r = m.r0 * H * (1 - k), a = m.a + k * 3.5, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
          g.strokeStyle = `rgba(230,210,255,${0.7 * k * ease(t / 0.6)})`; g.lineWidth = 1.6 * sc; g.beginPath(); g.moveTo(x, y); g.lineTo(cx + Math.cos(a - 0.25) * r * 1.08, cy + Math.sin(a - 0.25) * r * 1.08 * 0.7); g.stroke();
        }
        if (t < CUT) { g.save(); g.translate(cx, cy); hole(g, R, t, sc); g.restore(); }
        else {   // split along your cut: the halves drift apart, each still swirling
          const s = ease((t - CUT) / 1.0) * R * 1.1, tw = Math.sin((t - CUT) * 9) * 0.06 * ramp(t, CUT, CUT + 0.3);
          for (const side of [1, -1]) {
            g.save(); g.beginPath(); const ox = nx * side * D, oy = ny * side * D;
            g.moveTo(cx - Math.cos(cutA) * D + nx * side * s, cy - Math.sin(cutA) * D + ny * side * s); g.lineTo(cx + Math.cos(cutA) * D + nx * side * s, cy + Math.sin(cutA) * D + ny * side * s);
            g.lineTo(cx + Math.cos(cutA) * D + ox, cy + Math.sin(cutA) * D + oy); g.lineTo(cx - Math.cos(cutA) * D + ox, cy - Math.sin(cutA) * D + oy); g.closePath(); g.clip();
            g.translate(cx + nx * side * s, cy + ny * side * s); g.rotate(side * tw); g.scale(1 + 0.08 * Math.sin(t * 13 + side), 1 - 0.08 * Math.sin(t * 13 + side)); hole(g, R, t, sc); g.restore();
          }
          const ck = ramp(t, CUT, CUT + 0.35);   // your cut: a line of white light through it
          if (ck < 1) { const len = D * ease(ramp(t, CUT, CUT + 0.08)); g.lineCap = 'round';
            for (const [w, col] of [[22, '190,140,255'], [8, '240,225,255'], [3, '255,255,255']]) { g.strokeStyle = `rgba(${col},${1 - ck})`; g.lineWidth = w * sc * (1 - ck * 0.6); g.beginPath(); g.moveTo(cx - Math.cos(cutA) * len / 2, cy - Math.sin(cutA) * len / 2); g.lineTo(cx + Math.cos(cutA) * len / 2, cy + Math.sin(cutA) * len / 2); g.stroke(); } }
          const w = ramp(t, CUT, CUT + 0.3) * (1 - ramp(t, BURST - 0.1, BURST + 0.1));   // the world bends round the broken hole
          if (gc) { gc.style.transform = `scale(${1 + 0.05 * w}) rotate(${0.9 * w * Math.sin(t * 8)}deg) skewX(${2.4 * w * Math.sin(t * 6.3)}deg)`; gc.style.filter = w > 0.01 ? `hue-rotate(${w * 50}deg) saturate(${1 + w * 0.8}) contrast(${1 + w * 0.3})` : ''; }
        }
      } else if (gc && gc.style.transform) unwarp();
      if (t >= BURST) {   // it bursts: a ring of light, then darkness pours out over everything
        const k = t - BURST, dk = ease(k / 0.4) * D, fade = 1 - ramp(t, 3.35, 4.0);
        g.fillStyle = `rgba(2,0,6,${fade})`; g.beginPath(); g.arc(cx, cy, dk, 0, 6.283); g.fill();
        const ring = ease(k / 0.5) * D * 1.1; g.strokeStyle = `rgba(230,200,255,${0.9 * (1 - ramp(k, 0, 0.6))})`; g.lineWidth = (26 - k * 30) * sc; if (g.lineWidth > 0) { g.beginPath(); g.arc(cx, cy, ring, 0, 6.283); g.stroke(); }
        glow(g, cx, cy, H * 0.5 * (1 - ramp(k, 0, 0.3)), '255,240,255', 1 - ramp(k, 0, 0.3));
        for (const m of motes) { const r = (m.r0 * 0.6 + k * m.sp * 0.25) * H, a = m.a + k * 0.4; glow(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 3 * sc, '170,130,255', 0.7 * fade * ramp(k, 0.3, 0.6)); }   // a few motes of light drifting in the dark
      }
    });
    L.end = unwarp;
    later(CUT, () => screenFlash('#f4eaff', 220, 0.5));
    later(BURST, () => screenFlash('#ffffff', 300, 0.8));
  }

  /** play set id's finisher around the eye; world: for the floor */
  function finisher(id, world) {
    stopFinisher();
    const f = camDir().setY(0).normalize(), right = V().crossVectors(f, UP).normalize(), eye = camera.position.clone();
    if (id === 'x-night') starfall();
    else if (id === 'x-ember') ashfall(world, eye, f, right);
    else if (id === 'x-dragon') dragon(world, eye, f, right);
    else if (id === 'x-storm') skysplitter(world, eye, f, right);
    else if (id === 'x-void') horizon(eye, f);
  }

  // ---------- hits: what each Mythic does to the enemy the moment the blade connects (kills add their burst on top) ----------
  /** a flat piece drawn over the world, so it reads on the enemy whatever is in front */
  const facing = (map, color, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 14; return m; };
  const HITS = {
    // two rows of fangs open over the enemy and snap shut on it, with a burst of gold
    'x-dragon'(at) {
      const W = 1.7, up = facing(TEX.fangs(), 0xffffff, W, W * 0.375), lo = facing(TEX.fangs(), 0xffffff, W, W * 0.375); lo.scale.y = -1;
      const tilt = rnd(0.25); let snapped = false;
      scenelet(0.34, (g, dt, k, t) => {
        if (!g.children.length) g.add(up, lo);
        const gap = t < 0.06 ? 0.35 + t * 2 : t < 0.1 ? 0.47 * (1 - (t - 0.06) / 0.04) : 0.02 * Math.sin((t - 0.1) * 60) * Math.max(0, 1 - (t - 0.1) * 8);
        g.position.copy(at); g.lookAt(camera.position); g.rotateZ(tilt);
        up.position.set(0, W * 0.17 + gap, 0); lo.position.set(0, -W * 0.17 - gap, 0);
        g.scale.setScalar(t < 0.1 ? 0.85 + t * 1.5 : 1);
        const op = t < 0.22 ? Math.min(1, t * 30) : Math.max(0, 1 - (t - 0.22) / 0.12); up.material.opacity = lo.material.opacity = op;
        if (!snapped && t > 0.1) {
          snapped = true; const f = lit(TEX.glow(), 0xffc94a); f.position.copy(at); f.renderOrder = 13;
          add(f, 0.25, (d2, k2) => { const z = 2.2 * (1.2 - k2); f.scale.set(z, z * 0.5, 1); f.material.opacity = k2; });
          for (let i = 0; i < 20; i++) { const sp = additive(TEX.glow(), Math.random() < 0.5 ? 0xffd24a : 0xfff4d0); sp.position.copy(at).add(V(rnd(0.6), rnd(0.1), rnd(0.6))); const v = V(rnd(4), rnd(3), rnd(4));
            add(sp, 0.4, (d2, k2) => { sp.position.addScaledVector(v, d2); const z = 0.12 * k2 + 0.02; sp.scale.set(z, z, 1); }); }
        }
      });
    },
    // a starburst on the enemy: a bright four-point star and stars scattering
    'x-night'(at) {
      const st = additive(TEX.glow(), 0xb8c8ff); st.position.copy(at);
      add(st, 0.35, (dt, k) => { const z = 2.4 * (1.2 - k); st.scale.set(z, z, 1); st.material.opacity = k; });
      for (const r of [0, Math.PI / 2]) { const b = sprite(TEX.beam(), 0xffffff, { rotation: r, depthTest: false }); b.position.copy(at); b.renderOrder = 13; add(b, 0.3, (dt, k) => { b.scale.set(3 * k + 0.4, 0.12, 1); b.material.opacity = k; }); }
      for (let i = 0; i < 16; i++) { const s = additive(TEX.glow(), Math.random() < 0.5 ? 0xffffff : 0x9b7bff); s.position.copy(at); const v = V(rnd(1), rnd(1), rnd(1)).normalize().multiplyScalar(2 + Math.random() * 3), ph = Math.random() * 6;
        add(s, 0.7, (dt, k, t) => { v.multiplyScalar(1 - dt * 3); s.position.addScaledVector(v, dt); const z = 0.12 * k * (0.5 + 0.5 * Math.sin(t * 30 + ph)) + 0.02; s.scale.set(z, z, 1); }); }
    },
    // a crack of lightning jumps onto the enemy from above, with sparks
    'x-storm'(at) {
      const from = at.clone().add(V(rnd(1.2), 2.6, rnd(1.2))), pts = jag(from, at, 6, 0.4);
      for (let i = 0; i < pts.length - 1; i++) { const b = beam(pts[i], pts[i + 1], 0.08, 0xffffff); b.renderOrder = 13; add(b, 0.1, () => {}); const gl = beam(pts[i], pts[i + 1], 0.4, 0x2f7fe6, 0.7); add(gl, 0.12, () => {}); }
      const f = additive(TEX.glow(), 0x9fdcff); f.position.copy(at); add(f, 0.2, (dt, k) => { const z = 2 * (1.2 - k); f.scale.set(z, z, 1); f.material.opacity = k; });
      for (let i = 0; i < 14; i++) { const s = additive(TEX.glow(), 0x3fa8ff); s.position.copy(at); const v = V(rnd(5), Math.random() * 4, rnd(5)); add(s, 0.3, (dt, k) => { v.y -= 12 * dt; s.position.addScaledVector(v, dt); const z = 0.08 * k + 0.02; s.scale.set(z, z, 1); }); }
    },
    // the enemy flares up: a gout of flame where the blade went in, and embers
    'x-ember'(at) {
      const c = additive(TEX.glow(), 0xff8a1e); c.position.copy(at); add(c, 0.3, (dt, k) => { const z = 1.8 * (1.2 - k); c.scale.set(z, z, 1); c.material.opacity = k * 0.8; });
      for (let i = 0; i < 7; i++) { const f = additive(TEX.flame(), 0xffffff); f.position.copy(at).add(V(rnd(0.4), rnd(0.3), rnd(0.4))); const h = 0.8 + Math.random() * 0.7;
        add(f, 0.45, (dt, k, t) => { f.position.y += dt * 2; const z = h * Math.sin(Math.min(1, t / 0.45) * Math.PI); f.scale.set(z * 0.55, z, 1); f.material.opacity = k; }); }
      for (let i = 0; i < 14; i++) { const e = additive(TEX.glow(), Math.random() < 0.5 ? 0xffa040 : 0xff5a10); e.position.copy(at); const v = V(rnd(2.5), 1 + Math.random() * 3, rnd(2.5));
        add(e, 0.8, (dt, k) => { v.y -= 2 * dt; e.position.addScaledVector(v, dt); const z = 0.08 * k + 0.02; e.scale.set(z, z, 1); }); }
    },
    // a pinprick of void opens on the enemy and swallows the light around it
    'x-void'(at) {
      const ring = sprite(TEX.ring(), 0x8a4fff, { depthTest: false }); ring.position.copy(at); ring.renderOrder = 13;
      add(ring, 0.35, (dt, k) => { const z = 0.3 + k * 2.2; ring.scale.set(z, z, 1); ring.material.opacity = 1 - k * 0.3; });
      const d = sprite(TEX.glow(), 0x05020c, { depthTest: false }); d.position.copy(at); d.renderOrder = 14;
      add(d, 0.35, (dt, k, t) => { const z = 0.9 * Math.sin(Math.min(1, t / 0.35) * Math.PI); d.scale.set(z, z, 1); });
      for (let i = 0; i < 14; i++) { const s = additive(TEX.glow(), Math.random() < 0.5 ? 0xe9d8ff : 0x7a3fe6), a0 = Math.random() * 6.28, r0 = 1 + Math.random() * 0.8;
        add(s, 0.35, (dt, k, t) => { const r = r0 * k, a = a0 + t * 9; s.position.copy(at).add(V(Math.cos(a) * r, Math.sin(a) * r * 0.6, Math.sin(a) * r * 0.3)); const z = 0.1 * k + 0.02; s.scale.set(z, z, 1); }); }
    },
  };
  const hit = (id, at) => HITS[id]?.(at);

  return { BURSTS, trail, finisher, stopFinisher, has: id => id in BURSTS, hit };
}
