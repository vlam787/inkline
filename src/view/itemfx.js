import { trailLag } from '../trailstart.js';
import * as THREE from 'three';
import { accent } from '../accent.js';
import { LOOK } from '../theme.js';
import { createMythicFx, floorBelow } from './mythicfx.js';
import { createRibbon } from './ribbons.js';

// The world side of the cosmetic items: what an enemy bursts into (kill bursts), what you leave behind at speed
// (speed trails), and what some finishes do out in the world (Woodcut's stamp, Living Ink's arcs on the walls, the
// mastery flourishes). Looks only: nothing here is read back by the sim.
// The usual ink (fx.js) still plays underneath, except under Ink Dots, which replaces the splash (fx.cleanKill).

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const UP = V(0, 1, 0);
const inkHex = () => `#${new THREE.Color(LOOK.col.ink).getHexString()}`;
const paperHex = () => `#${new THREE.Color(LOOK.col.white).getHexString()}`;

function texOf(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const memo = f => { let v = null; return () => v || (v = f()); };

// ---------- textures ----------
const TEX = {
  // an ink figure on a scrap of paper, split down a torn line: [left half, right half]
  torn: memo(() => [0, 1].map(side => texOf(128, 256, (g, w, h) => {
    g.beginPath();
    const tear = []; for (let y = 0; y <= h; y += 16) tear.push([side ? 6 + Math.random() * 14 : w - 6 - Math.random() * 14, y]);
    if (side) { g.moveTo(w, 0); tear.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(w, h); }
    else { g.moveTo(0, 0); tear.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(0, h); }
    g.closePath(); g.fillStyle = paperHex(); g.fill(); g.save(); g.clip();
    g.fillStyle = inkHex();   // the enemy, drawn in ink across both halves
    const cx = side ? 0 : w; g.beginPath(); g.ellipse(cx, 120, 58, 90, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = accent.hex; g.beginPath(); g.arc(cx + (side ? 18 : -18), 92, 9, 0, Math.PI * 2); g.fill();
    g.restore(); g.strokeStyle = inkHex(); g.lineWidth = 3; g.stroke();
  }))),
  dot: memo(() => texOf(64, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill(); })),
  // a hole punched clean through the air: black, with a thin torn-paper rim
  hole: memo(() => texOf(128, 128, (g, w) => { g.fillStyle = '#f4f1ea'; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 58 + (i % 2 ? 3 : -1); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill();
    const r = g.createRadialGradient(64, 60, 4, 64, 64, 52); r.addColorStop(0, '#000'); r.addColorStop(0.8, '#0b0b0e'); r.addColorStop(1, '#2a2a30'); g.fillStyle = r; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill(); })),
  // a punched-out paper circle seen face on: a disc with a darker printed rim
  chad: memo(() => texOf(64, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 29, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke(); })),
  petal: memo(() => texOf(64, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 14, 28, 0.3, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(31, 8, 2, 48); })),
  star: memo(() => texOf(64, 64, (g) => {
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 11 : 28; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  })),
  // a single long brush stroke: thick at the start, dry and split at the end
  stroke: memo(() => texOf(1024, 256, (g, w, h) => {
    for (let k = 0; k < 70; k++) {
      const y = h / 2 + rnd(48) * (1 - k / 140), wid = 2 + Math.random() * 9;
      g.strokeStyle = `rgba(0,0,0,${0.5 + Math.random() * 0.5})`; g.lineWidth = wid; g.lineCap = 'round';
      const end = w * (0.6 + Math.random() * 0.36);
      g.beginPath(); g.moveTo(40 + Math.random() * 40, y); g.quadraticCurveTo(w * 0.5, y - 40 + rnd(20), end, y + 30 + rnd(20)); g.stroke();
    }
    g.fillStyle = '#000'; g.beginPath(); g.ellipse(70, h / 2, 50, 62, 0, 0, Math.PI * 2); g.fill();
  })),
  wood: memo(() => texOf(128, 128, (g, w) => {
    g.fillStyle = '#5a3416'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(201,151,91,${0.4 + Math.random() * 0.4})`; g.lineWidth = 2 + Math.random() * 2; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, i * 7 + Math.sin(x / 18 + i) * 3); g.stroke(); }
    g.strokeStyle = '#2b1606'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, w - 6);
  })),
  arc: memo(() => texOf(512, 128, (g, w, h) => {
    g.strokeStyle = '#000'; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) { g.lineWidth = 3 + Math.random() * 7; g.beginPath(); g.arc(w / 2, h * 2.6, h * 2.3 + rnd(6), Math.PI * 1.25 + rnd(0.04), Math.PI * 1.75 + rnd(0.04)); g.stroke(); }
    for (let i = 0; i < 14; i++) { g.fillStyle = '#000'; g.beginPath(); g.arc(Math.random() * w, h * 0.5 + rnd(40), 2 + Math.random() * 4, 0, Math.PI * 2); g.fill(); }
  })),
  spiral: memo(() => texOf(256, 256, (g, w) => { g.strokeStyle = '#000'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < 18; a += 0.08) g.lineTo(w / 2 + Math.cos(a) * a * 6.5, w / 2 + Math.sin(a) * a * 6.5); g.stroke(); })),
  ring: memo(() => texOf(256, 256, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 12, 0, Math.PI * 2); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 34, 0, Math.PI * 2); g.stroke(); })),
  line: memo(() => texOf(512, 32, (g, w, h) => { g.fillStyle = '#000'; g.beginPath(); g.moveTo(0, h / 2); g.quadraticCurveTo(w / 2, 2, w, h / 2); g.quadraticCurveTo(w / 2, h - 8, 0, h / 2); g.fill(); })),
  streak: memo(() => texOf(512, 32, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, h / 2 - 5, w, 10); })),
  // the print a carved block leaves: rings of cut grooves, the gouge marks, a ragged inked edge
  woodprint: memo(() => texOf(256, 256, (g, w) => {
    g.fillStyle = '#fff'; g.beginPath(); for (let a = 0; a < 6.3; a += 0.1) { const r = 112 + rnd(6); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round';
    for (let r = 18; r < 104; r += 11) { g.lineWidth = 3 + Math.random() * 2; g.beginPath(); g.arc(128, 128, r + rnd(2), Math.random(), Math.random() + 5.6); g.stroke(); }
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r0 = 20 + Math.random() * 60; g.lineWidth = 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a + 0.15) * (r0 + 18), 128 + Math.sin(a + 0.15) * (r0 + 18)); g.stroke(); }
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * w, 1.5, 1.5);   // where the ink didn't take
  })),
  curl: memo(() => { const pts = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 1.6, r = 0.08 * (1 - i / 22); pts.push(Math.cos(a) * r, Math.sin(a) * r, i * 0.004, Math.cos(a) * r, Math.sin(a) * r, i * 0.004 + 0.03); }
    const geo = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < 16; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setIndex(idx); return geo; }),
  // Shatter: a web of cracks racing over dark glass
  cracks: memo(() => texOf(256, 256, (g, w) => {
    const c = w / 2, spokes = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + rnd(0.2), pts = [[c, c]]; let x = c, y = c; for (let k = 0; k < 5; k++) { const r = (k + 1) * 22 + rnd(6); x = c + Math.cos(a + rnd(0.12)) * r; y = c + Math.sin(a + rnd(0.12)) * r; pts.push([x, y]); } spokes.push(pts); }
    const line = (pts, wd, col) => { g.strokeStyle = col; g.lineWidth = wd; g.lineJoin = 'miter'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    const rings = []; for (let k = 1; k < 5; k++) for (let i = 0; i < spokes.length; i++) if (Math.random() < 0.7) rings.push([spokes[i][k], spokes[(i + 1) % spokes.length][k]]);
    for (const [wd, col] of [[6, 'rgba(10,14,22,.9)'], [2.4, '#ffffff']]) { spokes.forEach(p => line(p, wd, col)); rings.forEach(p => line(p, wd * 0.8, col)); }
  })),
  glassball: memo(() => texOf(128, 128, (g, w) => {
    const r = g.createRadialGradient(w * 0.38, w * 0.35, 4, w / 2, w / 2, w / 2); r.addColorStop(0, '#cfe8ff'); r.addColorStop(0.25, '#3a5070'); r.addColorStop(0.9, '#0d1420'); r.addColorStop(1, 'rgba(13,20,32,0)');
    g.fillStyle = r; g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 6.283); g.fill();
  })),
  // Final Stroke: one enormous dry-brush calligraphy stroke — a pressed-in start, a heavy body, a flicked dry tail
  bigstroke: memo(() => texOf(1024, 256, (g, w, h) => {
    const path = x => h * 0.52 + Math.sin(x / w * 3.1) * h * 0.08 - (x / w) * h * 0.06;
    const width = x => { const u = x / w; return h * 0.13 * (u < 0.08 ? 0.55 + u / 0.08 * 0.45 : u < 0.7 ? 1 - (u - 0.08) * 0.25 : Math.max(0.05, 0.85 * (1 - (u - 0.7) / 0.3))); };
    for (let k = 0; k < 60; k++) {   // bristles, each its own line through the stroke; the outer ones break up toward the tail
      const off = rnd(1), dry = Math.abs(off) * 0.9, wd = 0.8 + Math.random() * 1.6;
      g.strokeStyle = `rgba(0,0,0,${0.55 + Math.random() * 0.45})`; g.lineWidth = wd; g.lineCap = 'round';
      g.beginPath(); let on = false;
      for (let x = 6 + Math.random() * 30; x < w - 10; x += 6) {
        const skip = x / w > 0.55 && Math.random() < dry * (x / w - 0.5) * 3;
        const y = path(x) + off * width(x) * 0.5;
        if (skip) { if (on) g.stroke(); g.beginPath(); on = false; continue; }
        if (!on) { g.moveTo(x, y); on = true; } else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#000';   // the heavy press at the start, and spatter
    g.beginPath(); g.ellipse(28, path(28), 22, width(28) * 0.6, -0.2, 0, 6.283); g.fill();
    for (let i = 0; i < 60; i++) { const x = Math.random() < 0.5 ? Math.random() * 140 : w * (0.75 + Math.random() * 0.25), y = path(x) + rnd(h * 0.2); g.beginPath(); g.arc(x, y, 0.8 + Math.random() * 2, 0, 6.283); g.fill(); }
  })),
  blot: memo(() => texOf(256, 256, (g, w) => {
    g.fillStyle = '#000'; g.beginPath();
    for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, r = w * (0.3 + Math.random() * 0.1); g.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); }
    g.fill();
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, d = w * (0.3 + Math.random() * 0.18), r = 3 + Math.random() * 10; g.beginPath(); g.arc(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, r, 0, 6.283); g.fill(); }
  })),
  drop: memo(() => texOf(32, 64, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(30, 30, 28, 60, 16, 62); g.bezierCurveTo(4, 60, 2, 30, 16, 2); g.fill(); })),
  sparkle: memo(() => texOf(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.fillRect(31, 0, 2, 64); g.fillRect(0, 31, 64, 2); })),
  brush: memo(() => texOf(256, 32, (g, w, h) => { for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 3) if (Math.random() < 0.75 - Math.abs(y - h / 2) / h) { g.fillStyle = `rgba(0,0,0,${(0.3 + Math.random() * 0.6) * (x / w)})`; g.fillRect(x, y, 4, 2); } })),
};

// strips for the trails: tile along their length (u), across their width (v)
const stripOf = (w, h, draw) => { const t = texOf(w, h, draw); t.wrapS = THREE.RepeatWrapping; return t; };
const STRIP = {
  // dry brush: dense in the middle, broken and streaky at the edges
  brush: memo(() => stripOf(256, 64, (g, w, h) => {
    for (let k = 0; k < 900; k++) { const y = h / 2 + rnd(h * 0.45) * Math.pow(Math.random(), 0.6), x = Math.random() * w, l = 10 + Math.random() * 50;
      g.fillStyle = `rgba(255,255,255,${(0.35 + Math.random() * 0.65) * (1 - Math.abs(y - h / 2) / (h / 2)) ** 0.5})`; g.fillRect(x, y, l, 1 + Math.random() * 2); g.fillRect(x - w, y, l, 2); }
  })),
  // wet ink: solid body, ragged drippy edge, a few dry gaps
  ink: memo(() => stripOf(256, 64, (g, w, h) => {
    g.fillStyle = '#fff';
    for (let x = 0; x < w; x += 2) { const top = 10 + Math.sin(x * 0.07) * 4 + Math.random() * 6, bot = h - 10 - Math.sin(x * 0.05 + 2) * 4 - Math.random() * 6; g.fillRect(x, top, 2, bot - top); }
    for (let i = 0; i < 14; i++) { const x = Math.random() * w, l = 6 + Math.random() * 12; g.beginPath(); g.ellipse(x, h - 8 + l / 2, 2.5, l / 2, 0, 0, 6.28); g.fill(); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * w, 14 + Math.random() * (h - 28), 8 + Math.random() * 30, 1);
  })),
  scales: memo(() => stripOf(256, 64, (g, w, h) => {
    g.fillStyle = '#0c0a08'; g.fillRect(0, 4, w, h - 8);
    for (let row = 0; row < 3; row++) for (let i = -1; i < 17; i++) { const x = i * 16 + (row % 2) * 8, y = 10 + row * 18; g.strokeStyle = '#e0a91b'; g.lineWidth = 2; g.beginPath(); g.arc(x + 8, y, 8, 0.2, Math.PI - 0.2); g.stroke(); }
    g.fillStyle = '#ffd24a'; g.fillRect(0, 4, w, 2); g.fillRect(0, h - 6, w, 2);
  })),
  night: memo(() => stripOf(512, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(10,12,40,0)'); gr.addColorStop(0.3, 'rgba(10,12,40,.95)'); gr.addColorStop(0.5, 'rgba(40,20,90,1)'); gr.addColorStop(0.7, 'rgba(10,12,40,.95)'); gr.addColorStop(1, 'rgba(10,12,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; const r = Math.random() < 0.1 ? 1.6 : 0.8; g.beginPath(); g.arc(Math.random() * w, 14 + Math.random() * (h - 28), r, 0, 6.28); g.fill(); }
  })),
  galaxy: memo(() => stripOf(512, 64, (g, w, h) => {   // a band of deep space: dark, with violet-pink nebula, a bright core lane and stars
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(6,3,20,0)'); gr.addColorStop(0.25, 'rgba(6,3,20,.95)'); gr.addColorStop(0.5, 'rgba(18,8,48,1)'); gr.addColorStop(0.75, 'rgba(6,3,20,.95)'); gr.addColorStop(1, 'rgba(6,3,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = h / 2 + rnd(h * 0.22), r = 8 + Math.random() * 22, n = g.createRadialGradient(x, y, 0, x, y, r); const col = Math.random() < 0.5 ? '150,70,255' : Math.random() < 0.5 ? '255,90,190' : '70,120,255'; n.addColorStop(0, `rgba(${col},.45)`); n.addColorStop(1, `rgba(${col},0)`); g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const lane = g.createLinearGradient(0, h * 0.44, 0, h * 0.56); lane.addColorStop(0, 'rgba(255,230,255,0)'); lane.addColorStop(0.5, 'rgba(255,230,255,.35)'); lane.addColorStop(1, 'rgba(255,230,255,0)'); g.fillStyle = lane; g.fillRect(0, h * 0.44, w, h * 0.12);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; const r = Math.random() < 0.08 ? 1.8 : 0.7; g.beginPath(); g.arc(Math.random() * w, 12 + Math.random() * (h - 24), r, 0, 6.28); g.fill(); }
  })),
  fire: memo(() => stripOf(256, 64, (g, w, h) => {
    for (let x = 0; x < w; x += 3) { const top = h * (0.1 + 0.25 * Math.random()), gr = g.createLinearGradient(0, top, 0, h - 6);
      gr.addColorStop(0, 'rgba(255,240,180,0)'); gr.addColorStop(0.3, 'rgba(255,190,60,.9)'); gr.addColorStop(0.7, 'rgba(230,80,15,.95)'); gr.addColorStop(1, 'rgba(120,20,5,.6)');
      g.fillStyle = gr; g.fillRect(x, top, 3, h - 6 - top); }
  })),
};

// ---------- small folded shapes ----------
export function craneMesh(mat) {
  const g = new THREE.Group();
  const tri = pts => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); geo.computeVertexNormals(); return new THREE.Mesh(geo, mat); };
  g.add(tri([[0, 0, -0.35], [0, 0.08, 0.25], [0.04, -0.04, 0.05]]), tri([[0, 0, -0.35], [0, 0.08, 0.25], [-0.04, -0.04, 0.05]]));   // body
  g.add(tri([[0, 0.02, -0.3], [0, 0.22, -0.48], [0, 0.04, -0.18]]));   // neck and head
  g.add(tri([[0, 0.02, 0.2], [0, 0.2, 0.42], [0, 0.04, 0.1]]));        // tail
  const wing = sx => { const w = new THREE.Group(); w.add(tri([[0, 0, -0.12], [0, 0, 0.14], [sx * 0.42, 0.02, 0.05]])); g.add(w); return w; };
  g.userData.wings = [wing(1), wing(-1)];
  return g;
}
function dartMesh(mat) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0.18, 0, 0.2, 0, 0.05, 0.12, 0, 0, -0.3, -0.18, 0, 0.2, 0, 0.05, 0.12, 0, 0, -0.3, 0, 0.05, 0.12, 0, -0.08, 0.15], 3));
  geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
}

export function createItemFx(scene, camera) {
  const live = [];   // every moving piece: { obj, life, max, step(dt, k, p) }
  const add = (obj, life, step) => { scene.add(obj); live.push({ obj, life, max: life, step }); return obj; };
  const sprite = (map, color, opts = {}) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, ...opts }));
  const plane = (map, color, w = 1, h = 1) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  const fade = (o, a) => { if (o.material) o.material.opacity = a; else o.traverse(m => { if (m.material) m.material.opacity = a; }); };
  const camDir = () => camera.getWorldDirection(V());
  let lastStroke = null, curWorld = null;

  // ---------- kill bursts ----------
  const BURSTS = {
    tornpaper(at, ctx) {
      const [lt, rt] = TEX.torn(), right = V().crossVectors(camDir(), UP).normalize();
      [[lt, -1], [rt, 1]].forEach(([map, s]) => {
        const m = plane(map, 0xffffff, 0.9, 1.8); m.position.copy(at).addScaledVector(right, s * 0.45);
        m.lookAt(camera.position); m.material.transparent = true;
        const v = right.clone().multiplyScalar(s * 1.6).add(V(0, 1.2, 0)), ph = Math.random() * 6, base = m.quaternion.clone();
        add(m, 1.8, (dt, k, p) => {
          v.y -= 3.2 * dt; v.multiplyScalar(1 - dt * 1.2); m.position.addScaledVector(v, dt);
          m.quaternion.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.sin(p * 9 + ph) * 0.6 + s * p * 0.8));   // see-saws as it falls
          fade(m, Math.min(1, k * 3));
        });
      });
      return ctx;
    },
    inkdots(at) {
      const n = 18, map = TEX.dot(), right = V().crossVectors(camDir(), UP).normalize();
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a));
        const s = sprite(map, LOOK.col.ink); s.position.copy(at); const v = dir.multiplyScalar(6);
        add(s, 0.7, (dt, k) => { v.multiplyScalar(1 - dt * 3.5); s.position.addScaledVector(v, dt); const z = 0.32 * Math.min(1, k * 2.5); s.scale.set(z, z, 1); });
      }
    },
    cranes(at, ctx) {
      const n = 3 + Math.floor(Math.random() * 3), mat = new THREE.MeshBasicMaterial({ color: LOOK.col.white, side: THREE.DoubleSide, transparent: true });
      const edge = new THREE.MeshBasicMaterial({ color: LOOK.col.ink, side: THREE.BackSide, transparent: true });
      const head = ctx.heading.lengthSq() > 0.1 ? ctx.heading.clone().normalize() : camDir().setY(0).normalize();
      for (let i = 0; i < n; i++) {
        const c = craneMesh(mat), ms = []; c.traverse(m => { if (m.isMesh) ms.push(m); }); for (const m of ms) { const o = new THREE.Mesh(m.geometry, edge); o.scale.setScalar(1.08); m.add(o); }   // ink edges
        c.scale.setScalar(1.3); c.position.copy(at).add(V(rnd(0.6), rnd(0.5), rnd(0.6)));
        const v = head.clone().multiplyScalar(5 + Math.random() * 3).add(V(rnd(2), 2 + Math.random() * 2, rnd(2))), ph = Math.random() * 6;
        add(c, 2.2, (dt, k, p) => {
          c.position.addScaledVector(v, dt); v.y += dt * 0.6;
          c.lookAt(c.position.clone().sub(v));
          const f = Math.sin(p * 18 + ph) * 0.9; c.userData.wings[0].rotation.z = f; c.userData.wings[1].rotation.z = -f;   // flapping
          fade(c, Math.min(1, k * 3));
        });
      }
    },
    // Hole Punch: sharp and mechanical, unlike Petal Storm's drift. A hole is punched clean through the air,
    // a ring of punched-out circles snaps flat outward and stops dead, then they drop like coins, flipping,
    // and clatter on the floor; the big centre circle is shot away through the hole
    punch(at, ctx) {
      const world = ctx?.world || curWorld, fy = floorBelow(at, world), c = at.clone().add(V(0, 0.4, 0));
      const look = camDir(), right = V().crossVectors(look, UP).normalize(), up = V().crossVectors(right, look).normalize();
      const hole = sprite(TEX.hole(), 0xffffff); hole.position.copy(c);
      add(hole, 0.75, (dt, k, t) => { const z = t < 0.06 ? 1.7 * t / 0.06 : t > 0.5 ? 1.7 * Math.max(0, (0.75 - t) / 0.25) : 1.7; hole.scale.set(z, z, 1); });
      const ring = sprite(TEX.ring(), accent.num); ring.position.copy(c);
      add(ring, 0.3, (dt, k, t) => { const z = 1.7 + t * 7; ring.scale.set(z, z, 1); ring.material.opacity = k; });
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        const m = plane(TEX.chad(), accent.num, 0.3, 0.3); m.position.copy(c); m.lookAt(camera.position);
        const v = dir.multiplyScalar(14), axis = V(rnd(1), rnd(1), rnd(1)).normalize();
        let bounces = 0, spin = 9 + Math.random() * 8;
        add(m, 2.4, (dt, k, t) => {
          if (t < 0.22) { v.multiplyScalar(Math.pow(0.0006, dt)); m.position.addScaledVector(v, dt); return; }   // snaps out and stops dead: a perforated ring
          if (t < 0.36) return;                                                                                  // hangs a beat
          v.y -= 22 * dt; m.position.addScaledVector(v, dt); m.rotateOnAxis(axis, spin * dt);
          if (m.position.y < fy + 0.02 && v.y < 0) { m.position.y = fy + 0.02; v.y *= -0.3; v.x = rnd(0.6); v.z = rnd(0.6); spin *= 0.4; bounces++; }
          if (bounces >= 2) { v.set(0, 0, 0); m.rotation.set(-Math.PI / 2, 0, m.rotation.z); }   // lies flat where it landed
          fade(m, Math.min(1, k * 4));
        });
      }
      const big = plane(TEX.chad(), accent.num, 0.9, 0.9); big.position.copy(c); big.lookAt(camera.position);
      const bv = look.clone().multiplyScalar(9).add(V(0, 2, 0)), bax = V(1, rnd(0.4), 0).normalize();
      add(big, 1.6, (dt, k, t) => { if (t < 0.05) return; bv.y -= 16 * dt; big.position.addScaledVector(bv, dt); big.rotateOnAxis(bax, 14 * dt); fade(big, Math.min(1, k * 3)); });
    },
    petals(at, ctx) {
      const map = TEX.petal(), sweep = ctx.vel.clone().multiplyScalar(0.85);
      for (let i = 0; i < 30; i++) {
        const m = plane(map, new THREE.Color(accent.hex).offsetHSL(rnd(0.03), 0, rnd(0.12)).getHex(), 0.22, 0.22); m.position.copy(at).add(V(rnd(0.5), rnd(0.6), rnd(0.5)));
        const v = sweep.clone().add(V(rnd(3), 1 + Math.random() * 2.5, rnd(3))), sp = V(rnd(6), rnd(6), rnd(6)), ph = Math.random() * 6;
        add(m, 2.8, (dt, k, p) => {
          v.y -= 2.2 * dt; v.x *= 1 - dt * 0.6; v.z *= 1 - dt * 0.6; if (v.y < -0.9) v.y = -0.9;
          m.position.addScaledVector(v, dt); m.position.y += Math.sin(p * 4 + ph) * dt * 0.4;
          m.rotation.x += sp.x * dt; m.rotation.z += sp.z * dt; fade(m, Math.min(1, k * 2.5));
        });
      }
    },
    // Shatter: the enemy freezes into dark glass, a web of cracks races over it, then it bursts into sharp
    // prismatic shards that fly out fast, flash colours as they turn, and bounce and skitter on the floor
    shatter(at, ctx) {
      const world = ctx?.world || curWorld, fy = floorBelow(at, world), c = at.clone().add(V(0, 0.5, 0));
      const ball = sprite(TEX.glassball(), 0xffffff); ball.position.copy(c);
      add(ball, 0.2, (dt, k, t) => { const z = 1.9 + t * 0.6; ball.scale.set(z, z, 1); });
      const web = sprite(TEX.cracks(), 0xffffff, { depthTest: false }); web.position.copy(c); web.renderOrder = 11;
      add(web, 0.22, (dt, k, t) => { const z = 2.3 * Math.min(1, t / 0.13); web.scale.set(z, z, 1); });
      const flash = sprite(TEX.star(), 0xbfe6ff); flash.position.copy(c);
      add(flash, 0.42, (dt, k, t) => { const on = t > 0.2; flash.visible = on; const z = 4.5 * (1.3 - k); flash.scale.set(z, z, 1); flash.material.opacity = on ? k * 1.6 : 0; });
      for (let i = 0; i < 38; i++) {
        const geo = new THREE.BufferGeometry(), s = 0.12 + Math.random() * 0.38, thin = 0.25 + Math.random() * 0.5;
        geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s, rnd(0.06), 0, s * thin, s * (0.6 + Math.random() * 0.8), 0], 3));
        const mat = new THREE.MeshBasicMaterial({ color: 0x18202c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
        const m = new THREE.Mesh(geo, mat); m.position.copy(c).add(V(rnd(0.4), rnd(0.5), rnd(0.4)));
        const dir = V(rnd(1), 0.2 + Math.random() * 0.9, rnd(1)).normalize(), v = dir.multiplyScalar(7 + Math.random() * 7), sp = V(rnd(14), rnd(14), rnd(14));
        const hue = Math.random(), n = V(); let bounces = 0;
        add(m, 1.9, (dt, k, t) => {
          if (t < 0.2) return;   // holds while the cracks race over it
          v.y -= 18 * dt; m.position.addScaledVector(v, dt); m.rotation.x += sp.x * dt; m.rotation.y += sp.y * dt; m.rotation.z += sp.z * dt;
          if (m.position.y < fy + 0.03 && v.y < 0) { m.position.y = fy + 0.03; v.y *= -0.35; v.x *= 0.55; v.z *= 0.55; sp.multiplyScalar(0.5); if (++bounces === 1 && Math.random() < 0.5) tinkle(m.position, hue); }
          // dark glass that flashes a colour of the spectrum whenever a face turns to you
          n.set(0, 0, 1).applyQuaternion(m.quaternion); const glint = Math.pow(Math.abs(n.dot(camDir())), 5);
          mat.color.setHSL((hue + t * 0.3) % 1, 0.85 * glint, 0.1 + glint * 0.6); mat.opacity = (0.75 + glint * 0.25) * Math.min(1, k * 3);
        });
      }
      for (let i = 0; i < 24; i++) {   // glittering glass dust
        const d = sprite(TEX.star(), new THREE.Color().setHSL(Math.random(), 0.8, 0.7).getHex()); d.position.copy(c);
        const v = V(rnd(1), rnd(1), rnd(1)).normalize().multiplyScalar(3 + Math.random() * 4), ph = Math.random() * 6;
        add(d, 0.9, (dt, k, t) => { d.visible = t > 0.2; v.multiplyScalar(1 - dt * 3); v.y -= 2 * dt; d.position.addScaledVector(v, dt); const z = 0.18 * k * (0.5 + 0.5 * Math.sin(t * 40 + ph)); d.scale.set(z, z, 1); });
      }
    },
    // Final Stroke: the enemy is blotted out with ink and one enormous brush stroke whips across the sky through it,
    // a second fast stroke crossing it like a character being written; ink flies off the tail and drips from the
    // body. Kills within a second chain on, so a run of them writes a whole line.
    stroke(at, ctx) {
      const now = ctx.now, chain = lastStroke && now - lastStroke.t < 1.2, n = chain ? Math.min(lastStroke.n + 1, 5) : 0;
      const ang = chain ? lastStroke.ang + Math.PI * (0.45 + Math.random() * 0.25) : rnd(0.35);
      const c = at.clone().add(V(0, 1.6, 0)), cd = camDir(), right = V().crossVectors(cd, UP).normalize(), up = V().crossVectors(right, cd).normalize();
      const blot = sprite(TEX.blot(), LOOK.col.ink); blot.position.copy(at).add(V(0, 0.5, 0)); blot.renderOrder = 10;
      add(blot, 1.0, (dt, k, t) => { const z = 1.1 * ease(t / 0.1) * (1 + t * 0.3); blot.scale.set(z, z, 1); blot.material.rotation = t * 0.3; fade(blot, Math.min(1, k * 2)); });
      const draw = (a, L, delay, dur, w) => {
        const mat = new THREE.ShaderMaterial({
          uniforms: { map: { value: TEX.bigstroke() }, reveal: { value: 0 }, op: { value: 1 }, col: { value: new THREE.Color(LOOK.col.ink) } },
          transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform sampler2D map; uniform float reveal, op; uniform vec3 col; varying vec2 vUv;
            void main(){ float a = texture2D(map, vUv).a; float edge = reveal * 1.08 - vUv.x; if (edge < 0.0) discard;
              gl_FragColor = vec4(col, a * op * smoothstep(0.0, 0.04, edge)); }`,
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(L, L / 5), mat); m.renderOrder = 12;
        const dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        m.position.copy(c); m.lookAt(camera.position); m.rotateZ(a);
        add(m, delay + 1.7, (dt, k, t) => {
          const tt = t - delay; m.visible = tt > 0;
          mat.uniforms.reveal.value = ease(tt / dur);
          m.scale.setScalar(1 + Math.max(0, tt) * 0.05);
          mat.uniforms.op.value = Math.min(1, (1.7 + delay - t) / 0.6);
          if (tt > dur * 0.6 && !m.userData.flung) {   // the tail flings ink on along the stroke
            m.userData.flung = true; const tail = c.clone().addScaledVector(dir, L * 0.45);
            for (let i = 0; i < 16; i++) {
              const d = sprite(TEX.drop(), LOOK.col.ink); d.position.copy(tail).addScaledVector(up, rnd(L * 0.06)); d.renderOrder = 12;
              const v = dir.clone().multiplyScalar(5 + Math.random() * 9).add(V(rnd(2), rnd(2) + 1, rnd(2))), z0 = 0.04 + Math.random() * 0.08;
              add(d, 1.1, (dt2, k2) => { v.y -= 12 * dt2; d.position.addScaledVector(v, dt2); const sp = v.length(); d.scale.set(z0, z0 * (1 + sp * 0.15), 1); d.material.rotation = Math.atan2(v.dot(up), v.dot(right)) - Math.PI / 2; fade(d, Math.min(1, k2 * 2)); });
            }
            for (let i = 0; i < 9; i++) {   // drips running down from the body of the stroke
              const p0 = c.clone().addScaledVector(dir, rnd(L * 0.35)).addScaledVector(up, -L / 5 * 0.15), d = sprite(TEX.drop(), LOOK.col.ink); d.renderOrder = 12; d.position.copy(p0);
              const sp = 0.4 + Math.random() * 0.8, z0 = 0.07 + Math.random() * 0.08;
              add(d, 1.4, (dt2, k2, t2) => { d.position.copy(p0).addScaledVector(up, -sp * t2 * t2 * 1.5); d.scale.set(z0, z0 * (2 + t2 * 6), 1); fade(d, Math.min(1, k2 * 2)); });
            }
          }
        });
      };
      const L = 13 + n * 1.5;
      draw(ang, L, 0, 0.13, 1);                                                            // the main stroke, whipped across
      if (!chain) draw(ang + Math.PI * 0.62 + rnd(0.15), L * 0.55, 0.16, 0.09, 0.6);      // and a fast cross stroke
      lastStroke = { t: now, ang, n };
    },
  };

  /** a glint where a falling shard hits the floor */
  function tinkle(p, hue) {
    const s = sprite(TEX.star(), new THREE.Color().setHSL(hue, 0.9, 0.7).getHex()); s.position.copy(p).add(V(0, 0.05, 0));
    add(s, 0.25, (dt, k) => { const z = 0.5 * k; s.scale.set(z, z, 1); });
  }

  const MY = createMythicFx({ scene, camera, add, sprite, fade, camDir });
  const burstFn = id => BURSTS[id] || MY.BURSTS[id];

  // ---------- finish effects out in the world ----------
  /** Woodcut: a print of a carved block pressed into the floor where the enemy fell, with shavings curling out */
  function stamp(at, world) {
    const fy = floorBelow(at, world), m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: TEX.woodprint(), color: LOOK.col.ink, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6.28; m.position.set(at.x, fy + 0.02, at.z);
    add(m, 3.2, (dt, k, t) => { const z = 1.25 - 0.25 * Math.min(1, t * 9); m.scale.set(z, z, 1); m.material.opacity = Math.min(1, t * 12) * Math.min(1, k * 2.5); });
    for (let i = 0; i < 14; i++) {   // curls of wood, spinning off the cut
      const c = new THREE.Mesh(TEX.curl(), new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xc9975b : 0xa8733f, side: THREE.DoubleSide, transparent: true }));
      c.position.set(at.x + rnd(0.3), fy + 0.4 + Math.random() * 0.6, at.z + rnd(0.3)); c.scale.setScalar(0.6 + Math.random() * 0.6);
      const v = V(rnd(3), 2 + Math.random() * 3, rnd(3)), sp = V(rnd(12), rnd(12), rnd(12));
      add(c, 1.4, (dt, k) => { v.y -= 9 * dt; c.position.addScaledVector(v, dt); if (c.position.y < fy + 0.03) { c.position.y = fy + 0.03; v.set(v.x * 0.4, 0, v.z * 0.4); sp.multiplyScalar(0.8); } c.rotation.x += sp.x * dt; c.rotation.y += sp.y * dt; c.rotation.z += sp.z * dt; fade(c, Math.min(1, k * 3)); });
    }
  }
  /** Living Ink: march ahead of the eye to the first wall and leave an arc of ink on it for a few seconds */
  function inkArc(world, accentInk = false) {
    const from = camera.position.clone(), dir = camDir(), p = V(), B = world.blocks;
    let hit = null, prev = from.clone();
    for (let d = 0.5; d < 8 && !hit; d += 0.25) {
      p.copy(from).addScaledVector(dir, d);
      for (const b of B) if (!b.broken && b.kind !== 'barrier' && b.kind !== 'kill' && p.x > b.min[0] && p.x < b.max[0] && p.y > b.min[1] && p.y < b.max[1] && p.z > b.min[2] && p.z < b.max[2]) { hit = b; break; }
      if (!hit) prev.copy(p);
    }
    const m = plane(TEX.arc(), accentInk ? accent.num : LOOK.col.ink, 2.4, 0.6);
    if (hit) {
      // which face did we come in through: the axis where the last point outside was beyond the box
      const n = V(); for (const [i, ax] of [[0, 'x'], [1, 'y'], [2, 'z']]) { if (prev[ax] <= hit.min[i]) n.setComponent(i, -1); else if (prev[ax] >= hit.max[i]) n.setComponent(i, 1); }
      if (n.lengthSq() === 0) n.copy(dir).negate();
      n.normalize(); m.position.copy(prev).addScaledVector(n, 0.02); m.lookAt(m.position.clone().add(n)); m.rotateZ(rnd(0.6));
      m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2;
      add(m, 3.5, (dt, k, t) => { const z = Math.min(1, t * 10); m.scale.set(z, z, 1); fade(m, Math.min(1, k * 2)); });
    } else {
      m.position.copy(from).addScaledVector(dir, 3); m.lookAt(camera.position); m.rotateZ(rnd(0.6));
      add(m, 0.35, (dt, k) => fade(m, k));
    }
  }
  function flourish(at) {
    const s = sprite(TEX.stroke(), accent.num, { rotation: rnd(1) }); s.position.copy(at).add(V(0, 1.6, 0));
    add(s, 0.5, (dt, k, p) => { s.scale.set(2 * Math.min(1, p * 8), 0.55, 1); fade(s, Math.min(1, k * 2) * 0.75); });
  }
  function clawLines() {
    const f = camDir(), right = V().crossVectors(f, UP).normalize(), up = V().crossVectors(right, f), a = -0.5 + rnd(0.3);
    for (let i = -1; i <= 1; i++) {
      const s = sprite(TEX.line(), LOOK.col.ink, { rotation: a, depthTest: false }); s.renderOrder = 12;
      s.position.copy(camera.position).addScaledVector(f, 3).addScaledVector(right, i * 0.2 * Math.sin(a + Math.PI / 2)).addScaledVector(up, i * 0.2 * Math.cos(a));
      add(s, 0.3, (dt, k) => { s.scale.set(1.7, 0.07, 1); fade(s, Math.min(1, k * 2) * 0.7); });
    }
  }
  function spiral(at) { const s = sprite(TEX.spiral(), LOOK.col.ink); s.position.copy(at).add(V(0, 1, 0)); add(s, 0.45, (dt, k, p) => { s.material.rotation += dt * 9; const z = 1 * Math.min(1, p * 6); s.scale.set(z, z, 1); fade(s, k); }); }
  function dart(at, heading) {
    const m = dartMesh(new THREE.MeshBasicMaterial({ color: LOOK.col.white, side: THREE.DoubleSide, transparent: true })); m.scale.setScalar(1); m.position.copy(at).add(V(0, 1, 0));
    const v = (heading.lengthSq() > 0.1 ? heading.clone().normalize() : camDir()).multiplyScalar(6).add(V(rnd(2), 3, rnd(2)));
    add(m, 0.9, (dt, k) => { v.y -= 4 * dt; m.position.addScaledVector(v, dt); m.lookAt(m.position.clone().sub(v)); m.rotateZ(k * 20); fade(m, Math.min(1, k * 3)); });
  }
  function ripple(at, colour = 0xffffff) {
    const s = sprite(TEX.ring(), colour); s.position.copy(at).add(V(0, 0.8, 0));
    add(s, 0.35, (dt, k, p) => { const z = 0.4 + p * 5; s.scale.set(z, z, 1); fade(s, k * 0.6); });
  }
  function homeRun() {
    const s = sprite(TEX.streak(), 0xffffff, { depthTest: false }); s.renderOrder = 12;
    const f = camDir(), v = f.clone().multiplyScalar(40).add(V(0, 14, 0));
    s.position.copy(camera.position).addScaledVector(f, 2); s.material.rotation = -0.35;
    add(s, 0.6, (dt, k) => { s.position.addScaledVector(v, dt); v.y -= 10 * dt; s.scale.set(2.2, 0.12, 1); fade(s, k * 0.8); });
  }

  // ---------- speed trails ----------
  let hatch = null;
  function hatchLayer() {
    if (hatch) return hatch;
    const c = document.createElement('canvas'); c.className = 'hatchfx';
    Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 3, opacity: 0, transition: 'opacity .6s ease-out' });
    document.body.appendChild(c);
    const draw = () => {
      c.width = innerWidth; c.height = innerHeight; const g = c.getContext('2d'), w = c.width, h = c.height, ink = inkHex();
      g.strokeStyle = ink; g.lineCap = 'round';
      for (let i = 0; i < 900; i++) {   // fine pencil hatching, kept to the outer edges and lightest toward the middle
        const x = Math.random() * w, y = Math.random() * h, e = Math.max(Math.abs(x / w - 0.5), Math.abs(y / h - 0.5)) * 2;
        if (Math.random() > Math.pow(Math.max(0, e - 0.72) / 0.28, 1.6)) continue;
        const a = Math.random() < 0.5 ? 0.8 : -0.8, l = 10 + Math.random() * 16;
        g.globalAlpha = 0.1 + Math.random() * 0.22; g.lineWidth = 0.6 + Math.random() * 0.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    };
    draw(); addEventListener('resize', draw);
    return (hatch = c);
  }
  // a trail follows a source (you, or your ghost): its own points and counters
  const srcs = new Map();
  const srcOf = key => { if (!srcs.has(key)) srcs.set(key, { pts: [], wakeAcc: 0, prevDash: false, rib: null, ribId: null }); return srcs.get(key); };
  const dropSrc = key => { const S0 = srcs.get(key); if (S0?.rib) for (const r of S0.rib) r.dispose(); srcs.delete(key); };

  // the strips each trail lays down (see ribbons.js); offset: [side, up] from your line, spin: turns round it
  const RIBBONS = {
    wake: () => [
      { life: 0.7, width: 0.42, map: STRIP.brush(), color: LOOK.col.ink, opacity: 0.9, taper: 1, headWidth: 1.8, offset: [0.38, -0.55] },
      { life: 0.7, width: 0.42, map: STRIP.brush(), color: LOOK.col.ink, opacity: 0.9, taper: 1, headWidth: 1.8, offset: [-0.38, -0.55] },
      { life: 0.45, width: 0.18, map: STRIP.brush(), color: accent.num, opacity: 0.8, taper: 1, offset: [0, -0.3] },
    ],
    comet: () => [
      { life: 1.1, width: 0.7, map: STRIP.ink(), color: LOOK.col.ink, taper: 0.95, headWidth: 1.7, scroll: 0.15 },
      { life: 0.6, width: 0.22, map: STRIP.ink(), color: accent.num, opacity: 0.85, taper: 1, offset: [0, 0.12] },
    ],
    ribbon: () => [
      { life: 3, width: 0.22, color: 0xe8b84a, color2: 0xfff4d0, glow: 0.6, taper: 0.6, wobble: 0.6 },
      { life: 2.2, width: 0.08, color: 0xffffff, color2: 0xffe8a0, glow: 0.4, taper: 0.8, spin: 0.5, offset: [0.32, 0] },
      { life: 2.2, width: 0.08, color: 0xffffff, color2: 0xffe8a0, glow: 0.4, taper: 0.8, spin: 0.5, offset: [-0.32, 0] },
    ],
    'x-dragon': () => [
      { life: 1.6, width: 1.05, map: STRIP.scales(), color: 0xffffff, taper: 0.85, headWidth: 1.6, scroll: 0.3, wobble: 0.25 },
      { life: 2.0, width: 0.14, color: 0xffd24a, color2: 0xfff4c0, glow: 1, taper: 0.5, spin: 0.35, offset: [0.6, 0] },
      { life: 2.0, width: 0.14, color: 0xffd24a, color2: 0xfff4c0, glow: 1, taper: 0.5, spin: 0.35, offset: [-0.6, 0] },
      { life: 1.2, width: 0.3, color: 0xd9361e, color2: 0x8a1a10, opacity: 0.8, taper: 0.9, wobble: 1.2, offset: [0, 0.55] },
    ],
    'x-night': () => [
      { life: 2.6, width: 1.7, map: STRIP.night(), color: 0xffffff, color2: 0x8fa8ff, taper: 0.45, headWidth: 1.4, scroll: 0.05, wobble: 0.3 },
      { life: 3.0, width: 0.06, color: 0xffffff, glow: 1, taper: 0.4, spin: 0.25, offset: [0.85, 0.1] },
      { life: 3.0, width: 0.06, color: 0xc9b8ff, glow: 1, taper: 0.4, spin: 0.2, offset: [-0.85, -0.1] },
    ],
    'x-storm': () => [
      { life: 0.7, width: 0.95, color: 0x2f7fe6, color2: 0x9fdcff, opacity: 0.6, taper: 1, wobble: 1, headWidth: 1.6 },
      { life: 0.45, width: 0.16, color: 0xffffff, color2: 0x9fdcff, wobble: 1.8, taper: 1 },
      { life: 0.35, width: 0.08, color: 0xffffff, color2: 0x5fc8ff, wobble: 2.4, taper: 1, offset: [0.45, 0.2] },
      { life: 0.35, width: 0.08, color: 0xffffff, color2: 0x5fc8ff, wobble: 2.4, taper: 1, offset: [-0.45, -0.2] },
    ],
    'x-ember': () => [
      { life: 1.1, width: 1.35, map: STRIP.fire(), color: 0xffffff, color2: 0x5a1a08, taper: 0.85, headWidth: 1.5, scroll: -0.9, wobble: 0.9 },
      { life: 0.7, width: 0.7, map: STRIP.fire(), color: 0xfff0c0, taper: 1, scroll: -1.4, wobble: 1.3, offset: [0, 0.2] },
      { life: 2.0, width: 0.6, color: 0x3a3632, color2: 0x8a847c, opacity: 0.35, taper: 0.2, wobble: 0.6, offset: [0, 0.7] },
    ],
    'x-void': () => [
      { life: 2.0, width: 1.6, map: STRIP.galaxy(), color: 0xffffff, color2: 0xb48cff, taper: 0.55, headWidth: 1.3, scroll: 0.04, wobble: 0.25 },
      { life: 1.8, width: 0.05, color: 0xf0e0ff, glow: 1, taper: 0.5, spin: 0.45, offset: [0.8, 0] },
      { life: 1.8, width: 0.05, color: 0xb48cff, glow: 1, taper: 0.5, spin: 0.45, offset: [-0.8, 0] },
    ],
  };

  /** src: { pos, vel, dash, on }; key: 'you' or 'ghost' */
  function trailStep(id, key, src, dt, now) {
    const lag = trailLag(id, key);   // wide trails start behind your own eyes
    const hs = Math.hypot(src.vel.x, src.vel.z), fast = Math.max(0, Math.min(1, (hs - 12) / 14)), S0 = srcOf(key);
    if (key === 'you') {
      if (hatch) hatch.style.opacity = id === 'hatching' && src.on ? String((Math.round(fast * 4) / 4) * 0.55) : '0';
      if (id === 'hatching' && fast > 0 && src.on) hatchLayer();
    }
    // the strips: built for this trail, fed while you move fast, and left to fade out when you stop
    if (S0.ribId !== id) { if (S0.rib) for (const r of S0.rib) r.dispose(); S0.rib = RIBBONS[id] ? RIBBONS[id]().map(o => Object.assign(createRibbon(scene, camera, o), { o })) : null; S0.ribId = id; S0.dist = 0; }
    const dash = !!src.dash, moving = src.on && (fast > 0 || dash);
    if (S0.rib) {
      const fwd = V(src.vel.x, 0, src.vel.z); if (fwd.lengthSq() < 0.01) fwd.set(0, 0, 1); fwd.normalize();
      const at0 = V(src.pos.x, src.pos.y - 0.2, src.pos.z).addScaledVector(fwd, -lag);
      const side = V(fwd.z, 0, -fwd.x);
      S0.dist = (S0.dist || 0) + hs * dt;
      for (const r of S0.rib) {
        if (moving) {
          const [sx, uy] = r.o.offset || [0, 0], sp = r.o.spin ? S0.dist * r.o.spin * Math.PI : 0;
          const ox = sx * Math.cos(sp) - uy * Math.sin(sp), oy = sx * Math.sin(sp) + uy * Math.cos(sp);
          r.push(at0.clone().addScaledVector(side, ox).add(V(0, oy, 0)), now, (0.5 + 0.5 * fast) * (dash ? 1.5 : 1));
        }
        r.update(now);
      }
    }
    if (id === 'hatching' || !src.on) { S0.prevDash = false; return; }
    const at = V(src.pos.x, src.pos.y - 0.2, src.pos.z);
    if (lag) { const b = V(src.vel.x, 0, src.vel.z); if (b.lengthSq() > 0.01) at.addScaledVector(b.normalize(), -lag); }   // the embers too
    if (MY.has(id)) { MY.trail(id, S0, src, at, fast, dash, dt, now, curWorld); S0.prevDash = dash; return; }
    const back = V(-src.vel.x, 0, -src.vel.z); if (back.lengthSq() > 0.01) back.normalize();
    const sideV = V(back.z, 0, -back.x);
    S0.wakeAcc += dt * (moving ? (dash ? 50 : 22 * fast) : 0);
    while (S0.wakeAcc >= 1) {
      S0.wakeAcc--;
      if (id === 'wake') {   // dry flecks flicked off the brush to either side
        const m = plane(TEX.brush(), LOOK.col.ink, 0.9 + Math.random() * 0.8, 0.07 + Math.random() * 0.06), s = Math.random() < 0.5 ? -1 : 1;
        m.position.copy(at).addScaledVector(sideV, s * (0.4 + Math.random() * 0.3)).add(V(0, -0.5 + rnd(0.3), 0));
        m.quaternion.setFromUnitVectors(V(1, 0, 0), back); m.rotateX(Math.random() * Math.PI); m.rotateY(s * 0.4);
        const v = sideV.clone().multiplyScalar(s * (1.5 + Math.random() * 2)).addScaledVector(back, 1.5).add(V(0, 0.4, 0));
        add(m, 0.5, (dt2, k) => { m.position.addScaledVector(v, dt2); v.multiplyScalar(1 - dt2 * 3); fade(m, k * 0.85); });
      } else if (id === 'comet') {   // drops run off the tail and fall, stretching as they go
        const d = sprite(TEX.drop(), LOOK.col.ink); d.position.copy(at).add(V(rnd(0.25), rnd(0.2) - 0.1, rnd(0.25))).addScaledVector(back, 0.3 + Math.random() * 0.6);
        const v = V(rnd(0.5), -0.5, rnd(0.5)), z0 = 0.06 + Math.random() * 0.08;
        add(d, 0.9, (dt2, k, t) => { v.y -= 9 * dt2; d.position.addScaledVector(v, dt2); d.scale.set(z0, z0 * (1 + Math.min(2.5, -v.y * 0.35)), 1); fade(d, Math.min(1, k * 3)); });
      } else if (id === 'ribbon') {   // stars sparkling along the line, some with a cross of light
        const big = Math.random() < 0.2, st = sprite(big ? TEX.sparkle() : TEX.star(), Math.random() < 0.6 ? 0xe8b84a : 0xfff1c0); st.position.copy(at).add(V(rnd(0.4), rnd(0.4), rnd(0.4)));
        const ph = Math.random() * 6, z0 = big ? 0.5 : 0.12 + Math.random() * 0.12;
        add(st, 2.6, (dt2, k, t) => { const z = z0 * (0.5 + 0.5 * Math.sin(t * 12 + ph)) * Math.min(1, k * 3); st.scale.set(z, z, 1); st.material.rotation += dt2 * (big ? 1.5 : 0); });
      }
    }
    if (id === 'comet' && dash && !S0.prevDash) {   // a Dash bursts the whole tail into a spray of ink
      const pts = S0.rib?.[0]?.points || [];
      for (const q of pts.slice(-40)) for (let i = 0; i < 2; i++) {
        const sp = sprite(TEX.drop(), LOOK.col.ink); sp.position.copy(q.p); const v = V(rnd(5), 2 + Math.random() * 3, rnd(5)), z0 = 0.08 + Math.random() * 0.1;
        add(sp, 0.7, (dt2, k) => { v.y -= 16 * dt2; sp.position.addScaledVector(v, dt2); sp.scale.set(z0, z0 * (1 + Math.min(2, v.length() * 0.15)), 1); sp.material.rotation = Math.atan2(v.x, -v.y) * 0; fade(sp, Math.min(1, k * 2)); });
      }
    }
    S0.prevDash = dash;
  }

  let L = { burst: null, trail: null };
  return {
    /** the equipped items: { burst, trail } (ids or null) */
    setItems(items) { L = { ...L, ...items }; if (L.trail !== 'hatching' && hatch) hatch.style.opacity = '0'; },
    /** true when a kill burst is equipped: it replaces the usual cut marks, spray and screen splash */
    get cleanKill() { return !!L.burst; },   // any kill burst replaces the usual cut marks and splash
    /** finish: the active finish id of the hand that swung (for Woodcut, Living Ink and the mastery looks) */
    onEvent(e, world, finish = null, now = performance.now() / 1000) {
      const b = world.player.body, vel = V(b.vel.x, b.vel.y, b.vel.z), heading = V(b.vel.x, 0, b.vel.z);
      if (e.type === 'kill' && e.enemy) {
        const at = V(e.enemy.pos.x, e.enemy.pos.y + 0.6, e.enemy.pos.z);
        if (finish === 'woodcut') stamp(at, world);
        const fire = () => burstFn(L.burst)?.(at, { vel, heading, now, world });
        fire();
        if (finish === 'm-blade') flourish(at);
        if (finish === 'm-karambit') spiral(at);
        if (finish === 'm-kunai') dart(at, heading);
        if (finish === 'm-fists') ripple(at, 0x9fb0ff);
        if (finish === 'm-mace') ripple(at, 0xffe8b0);
      }
      // a Mythic's hit lands on the enemy the blade connects with
      if (e.type === 'strike' && e.enemy && finish?.startsWith('x-')) MY.hit(finish, V(e.enemy.pos.x, e.enemy.pos.y + 0.6, e.enemy.pos.z));
      if ((e.type === 'strike' || e.type === 'kill' || e.type === 'whiff') && finish === 'living') inkArc(world);
      if ((e.type === 'strike' || e.type === 'kill') && finish === 'm-claws') clawLines();   // on hits only: Legendary Living Ink reacts to every swing
      if (e.type === 'parry' && finish === 'm-bat') homeRun();
    },
    update(dt, world, now = performance.now() / 1000) {
      const p = world.player, st = world.state; curWorld = world;
      trailStep(L.trail, 'you', { pos: p.body.pos, vel: p.body.vel, dash: p.dash, on: st === 'running' || st === 'finished' || st === 'replay' }, dt, now);
      for (let i = live.length - 1; i >= 0; i--) {
        const q = live[i]; q.life -= dt;
        if (q.life <= 0) { scene.remove(q.obj); q.obj.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); live.splice(i, 1); continue; }
        q.step(dt, q.life / q.max, q.max - q.life);
      }
    },
    clear() {
      for (const q of live) scene.remove(q.obj); live.length = 0; for (const k of [...srcs.keys()]) dropSrc(k); lastStroke = null;
      if (hatch) hatch.style.opacity = '0';
    },
    /** your ghost leaves your trail too: g from the ghost view ({ pos, vel, dash, on }), or null when there is none */
    /** trail: the ghost's own (its runner's), or yours when not given */
    ghostTrail(g, dt, trail = L.trail, now = performance.now() / 1000) { if (g && trail) trailStep(trail, 'ghost', g, dt, now); else dropSrc('ghost'); },
    /** a Mythic set's finisher, as you cross the line */
    finisher(id, world) { if (MY.has(id)) MY.finisher(id, world || curWorld); },
    /** clear a finisher's screen layers at once (skipped, or a new run) */
    stopFinisher() { MY.stopFinisher(); },
    /** for the preview page: play a burst at a point */
    burstAt(id, at, ctx = {}) { burstFn(id)?.(at, { vel: V(), heading: V(), now: performance.now() / 1000, world: curWorld, ...ctx }); },
  };
}
