import * as THREE from 'three';
import { createRibbon } from './ribbons.js';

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
  // a scrap of page with the enemy drawn on it, for Burning Page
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

  // ---------- finishers: each set's own moment as you cross the finish line ----------
  /** the screen's edges catch fire and burn in like a page held to a flame, then the burn fades */
  function pageBurn(dur = 1.9) {
    const c = document.createElement('canvas'); c.className = 'mythburn'; const W = 480, H = 272; c.width = W; c.height = H;
    Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 4, imageRendering: 'auto' });
    document.body.appendChild(c); const g = c.getContext('2d'), img = g.createImageData(W, H), field = new Float32Array(W * H);
    const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const nz = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return (hsh(ix, iy) * (1 - ux) + hsh(ix + 1, iy) * ux) * (1 - uy) + (hsh(ix, iy + 1) * (1 - ux) + hsh(ix + 1, iy + 1) * ux) * uy; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const e = Math.min(x / W, 1 - x / W, (y / H) * 0.6, (1 - y / H) * 0.6) * 2; field[y * W + x] = e * 0.75 + (nz(x / 28, y / 28) * 0.6 + nz(x / 9, y / 9) * 0.3 + nz(x / 3, y / 3) * 0.1) * 0.25; }
    const t0 = performance.now();
    const step = () => {
      const t = (performance.now() - t0) / 1000; if (t > dur) { c.remove(); return; }
      const prog = 0.33 * ease(t / 0.8), fadeOut = t > dur - 0.5 ? (dur - t) / 0.5 : 1, d = img.data;
      for (let i = 0; i < W * H; i++) {
        const f = field[i], k = i * 4;
        if (f < prog - 0.06) { d[k] = 20; d[k + 1] = 12; d[k + 2] = 8; d[k + 3] = 235 * fadeOut; }                       // burnt through
        else if (f < prog) { const r = (f - (prog - 0.06)) / 0.06; d[k] = 255; d[k + 1] = 90 + 140 * r; d[k + 2] = 20 + 60 * r; d[k + 3] = 255 * fadeOut; }   // the glowing edge
        else if (f < prog + 0.05) { const r = 1 - (f - prog) / 0.05; d[k] = 70; d[k + 1] = 45; d[k + 2] = 25; d[k + 3] = 120 * r * fadeOut; }   // scorched
        else d[k + 3] = 0;
      }
      g.putImageData(img, 0, 0); requestAnimationFrame(step);
    };
    step();
  }
  function shootingStar(delay) {
    setTimeout(() => {
      const s = lit(TEX.glow(), 0xffffff), f = camDir(), right = V().crossVectors(f, UP).normalize(), dir = right.clone().multiplyScalar(Math.random() < 0.5 ? -1 : 1).add(V(0, -0.35, 0)).normalize();
      const p = camera.position.clone().addScaledVector(f, 30).add(V(0, 9 + Math.random() * 6, 0)).addScaledVector(right, rnd(14));
      const tail = createRibbon(scene, camera, { life: 0.35, width: 0.5, color: 0xffffff, color2: 0x8fa8ff, glow: 1, taper: 1, blending: THREE.AdditiveBlending });
      add(tail.mesh, 1.0, () => tail.update(performance.now() / 1000));
      add(s, 0.8, (dt, k) => { p.addScaledVector(dir, dt * 40); s.position.copy(p); s.scale.set(1.2, 1.2, 1); s.material.opacity = k; tail.push(p, performance.now() / 1000); });
    }, delay * 1000);
  }
  /** play set id's finisher around the eye; world: for the floor */
  function finisher(id, world) {
    const f = camDir().setY(0).normalize(), right = V().crossVectors(f, UP).normalize(), eye = camera.position.clone();
    const ahead = (d, s = 0, up = -1) => eye.clone().addScaledVector(f, d).addScaledVector(right, s).add(V(0, up, 0));
    const later = (sec, fn) => setTimeout(fn, sec * 1000);
    const ctxAt = { vel: V(), heading: f.clone(), now: performance.now() / 1000, world, big: true };
    // each finisher is built big: several of the set's bursts, close, around you, over about two and a half seconds
    if (id === 'x-dragon') {          // five dragons coil up around you, and gold pours down
      [[-5, 5, 0], [5, 5, 0.15], [-2.5, 8, 0.32], [2.5, 8, 0.48], [0, 4.5, 0.7]].forEach(([s, d, t]) => later(t, () => BURSTS['x-dragon'](ahead(d, s, -1.2), { ...ctxAt, heading: f.clone().addScaledVector(right, s * -0.1) })));
      for (let i = 0; i < 220; i++) later(0.3 + Math.random() * 2.2, () => {
        const e = additive(TEX.glow(), Math.random() < 0.8 ? 0xe0a91b : 0xc8342a); e.position.copy(ahead(2 + Math.random() * 9, rnd(7), 4 + Math.random() * 3)); const v = V(rnd(0.3), -2 - Math.random() * 2, rnd(0.3)), ph = Math.random() * 6;
        add(e, 2.2, (dt, k, t) => { e.position.addScaledVector(v, dt); e.position.x += Math.sin(t * 5 + ph) * dt * 0.6; const z = 0.16 * Math.min(1, k * 3); e.scale.set(z, z, 1); });
      });
      later(0.7, () => screenFlash('#e0a91b', 500, 0.35));
    } else if (id === 'x-night') {    // night falls: the sky goes dark, constellations open all around and stars shoot over
      screenFlash('#0b1030', 2600, 0.8, 'multiply');
      [[-7, 0, 2.6, 8], [-3.5, 0.15, 3.6, 10], [0, 0.3, 2.4, 7], [3.5, 0.45, 3.6, 10], [7, 0.6, 2.6, 8]].forEach(([s, d, up, dist]) => later(d, () => BURSTS['x-night'](ahead(dist, s, up - 1.6), ctxAt)));
      for (let i = 0; i < 14; i++) shootingStar(0.15 + i * 0.16);
      later(1.0, () => screenFlash('#dfe8ff', 400, 0.25));
    } else if (id === 'x-storm') {    // a storm rolls over the line: bolts walk in around you, then three strike right ahead at once
      [[-7, 12, 0], [6, 14, 0.18], [-4, 9, 0.36], [7, 9, 0.5], [-6, 7, 0.66], [4, 6, 0.8], [-2, 11, 0.94]].forEach(([s, d, t]) => later(t, () => BURSTS['x-storm'](ahead(d, s, 0), ctxAt)));
      later(1.2, () => { for (const s of [-1.6, 0, 1.6]) BURSTS['x-storm'](ahead(6, s, 0), ctxAt); screenFlash('#ffffff', 350, 0.7); });
    } else if (id === 'x-ember') {    // the page catches fire at the edges, and a ring of fire pillars bursts up around you
      pageBurn(2.6);
      [[-5, 4, 0.05], [5, 4, 0.2], [-3, 7, 0.4], [3, 7, 0.55], [0, 5.5, 0.8]].forEach(([s, d, t]) => later(t, () => BURSTS['x-ember'](ahead(d, s, -0.6), ctxAt)));
      later(0.8, () => screenFlash('#ff7a1a', 500, 0.35));
    } else if (id === 'x-void') {     // a vast black hole opens just ahead and swallows the light before it bursts
      screenFlash('#1a0d33', 2200, 0.6, 'multiply');
      later(0, () => BURSTS['x-void'](ahead(7, 0, 1.2), { ...ctxAt, scale: 4.2 }));
      later(1.4, () => screenFlash('#f0e0ff', 450, 0.6));
    }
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

  return { BURSTS, trail, finisher, has: id => id in BURSTS, hit };
}
