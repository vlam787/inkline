import * as THREE from 'three';
import { accent, onAccent } from '../accent.js';
import { FINISH_ANIM } from '../finishmotion.js';

// Weapon finishes: what a weapon's metal (or the wood of a bat, the wraps of a fist) is made of. Each is a small
// pattern drawn once on a canvas and wrapped round the weapon by position (three planar projections blended by
// the surface's facing, so it needs no UVs and holds the same scale on every weapon), lit with a rim and a
// highlight. A few move: Newsprint's type scrolls, Stained Glass slides its light as you turn, Indigo runs at
// speed, Living Ink flows. The particles each finish leaves (dust, chalk, gold flakes, drips) are in fxFor().

const S = 256;
const rngOf = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function canvasTex(draw, seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), paint = () => { g.clearRect(0, 0, S, S); draw(g, rngOf(seed)); };
  paint();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  onAccent(() => { paint(); t.needsUpdate = true; });
  return t;
}

// ---------- the patterns ----------
const DRAW = {
  // Bold on purpose: you see these mid-run, at speed, against a white world. Big shapes and strong contrast,
  // nothing finer than a few pixels.
  graphite(g, r) {   // dark polished graphite with broad hatched bands and bright silver sheen
    g.fillStyle = '#26262a'; g.fillRect(0, 0, S, S);
    for (let b = 0; b < 5; b++) {   // bands of heavy hatching, alternating direction
      const y0 = b * 52 + r() * 8, a = b % 2 ? 0.75 : -0.75;
      for (let i = 0; i < 40; i++) {
        const x = r() * S, y = y0 + r() * 34;
        g.strokeStyle = `rgba(${r() < 0.5 ? '150,150,158' : '95,95,102'},${0.5 + r() * 0.4})`; g.lineWidth = 3 + r() * 4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); g.stroke();
      }
    }
    g.fillStyle = 'rgba(220,222,230,.55)'; for (let i = 0; i < 4; i++) g.fillRect(0, 20 + i * 64, S, 5);   // sheen lines
  },
  newsprint(g, r) {   // cream paper, a huge headline, big halftone dots and heavy rules
    g.fillStyle = '#f1ead6'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#141210'; g.font = '900 58px Impact, "Arial Black", sans-serif'; g.textBaseline = 'top';
    g.fillText('INK', 8, 4); g.fillText('RUN', 132, 4);
    g.fillRect(0, 70, S, 7); g.fillRect(0, 186, S, 7);
    for (let y = 92; y < 182; y += 13) for (let x = 6; x < S; x += 13) {   // a halftone photo, dark in the middle
      const d = Math.abs(x - 128) / 128, rad = Math.max(0.6, 6 * (1 - d) * (0.6 + 0.4 * Math.sin(y / 14)));
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    for (let x = 6; x < S; x += 26) g.fillRect(x, 204, 18, 9 + r() * 6), g.fillRect(x, 226, 18, 9 + r() * 6);   // chunky columns
  },
  chalk(g, r) {   // slate board with thick white chalk strokes: loops, arrows and crosses
    g.fillStyle = '#2c3833'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(230,236,230,${r() * 0.12})`; g.fillRect(r() * S, r() * S, 2, 2); }   // dust
    const chalk = (draw, w) => { for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(245,244,236,${0.35 + r() * 0.35})`; g.lineWidth = w - k * 2; g.lineCap = 'round'; g.beginPath(); draw(k); g.stroke(); } };
    chalk(k => { g.moveTo(10, 60 + k); g.bezierCurveTo(70, 10, 120, 110, 246, 50 + k); }, 9);
    chalk(k => { g.moveTo(20, 170); g.lineTo(220, 150 + k); g.moveTo(200, 132); g.lineTo(226, 151); g.lineTo(198, 172); }, 8);
    chalk(k => { g.moveTo(40 + k, 100); g.lineTo(80, 136); g.moveTo(80, 100); g.lineTo(40, 136 + k); }, 7);
    chalk(k => { g.arc(170, 112, 22 + k, 0, Math.PI * 2); }, 7);
    chalk(k => { g.moveTo(10, 228); g.lineTo(246, 222 + k); }, 6);
  },
  woodcut(g, r) {   // pale carved wood with deep dark grain and wide V-grooves
    g.fillStyle = '#d8a463'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 18; i++) {
      const y0 = i * 14.5 + r() * 3, amp = 3 + r() * 6, ph = r() * 6;
      g.strokeStyle = `rgba(70,36,12,${0.55 + r() * 0.35})`; g.lineWidth = 2.5 + r() * 3;
      g.beginPath(); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 + Math.sin(x / 38 + ph) * amp); g.stroke();
    }
    for (let i = 0; i < 4; i++) {   // carved grooves: dark cut with a light lip
      const x = i * 66 + 18;
      g.fillStyle = '#2a1405'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, 0); g.lineTo(x + 30, S); g.lineTo(x + 16, S); g.fill();
      g.fillStyle = 'rgba(255,226,180,.8)'; g.beginPath(); g.moveTo(x + 14, 0); g.lineTo(x + 18, 0); g.lineTo(x + 34, S); g.lineTo(x + 30, S); g.fill();
    }
    g.fillStyle = '#2a1405'; g.beginPath(); g.ellipse(120, 96, 16, 10, 0.2, 0, Math.PI * 2); g.fill();
  },
  blueprint(g) {   // strong drawing-office blue, a bold grid and big white construction lines
    g.fillStyle = '#1257cc'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
    for (let i = 0; i <= S; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
    g.strokeStyle = '#fff'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(8, 64); g.lineTo(248, 64); g.stroke();
    for (const x of [8, 248]) { g.beginPath(); g.moveTo(x, 48); g.lineTo(x, 80); g.stroke(); }
    g.beginPath(); g.moveTo(8, 64); g.lineTo(26, 54); g.moveTo(8, 64); g.lineTo(26, 74); g.moveTo(248, 64); g.lineTo(230, 54); g.moveTo(248, 64); g.lineTo(230, 74); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(70, 170, 40, 0, Math.PI * 2); g.moveTo(20, 170); g.lineTo(120, 170); g.moveTo(70, 120); g.lineTo(70, 220); g.stroke();
    g.fillStyle = '#fff'; g.font = '800 24px monospace'; g.fillText('780', 106, 44); g.fillText('INK-07', 138, 182);
    g.strokeRect(132, 156, 112, 36);
  },
  indigo(g, r) {   // white paper flooded with deep indigo blots that pool dark at their rims
    g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 12; i++) {
      const x = r() * S, y = r() * S, rad = 26 + r() * 54, gr = g.createRadialGradient(x, y, rad * 0.15, x, y, rad);
      gr.addColorStop(0, 'rgba(60,84,190,.55)'); gr.addColorStop(0.8, 'rgba(24,36,140,.9)'); gr.addColorStop(0.95, 'rgba(14,22,100,1)'); gr.addColorStop(1, 'rgba(14,22,100,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(14,22,100,.9)'; for (let i = 0; i < 10; i++) { const x = r() * S; g.fillRect(x, r() * S * 0.5, 5, 40 + r() * 80); }   // runs
  },
  goldleaf(g, r) {   // big bright hammered gold sheets with black cracks
    g.fillStyle = '#120f08'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) {
      const x = r() * S - 20, y = r() * S - 20, w = 60 + r() * 70, h = 60 + r() * 70;
      g.fillStyle = `hsl(${43 + r() * 6},${78 + r() * 15}%,${55 + r() * 14}%)`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + r() * 10); g.lineTo(x + w - r() * 10, y + h); g.lineTo(x + r() * 8, y + h - r() * 8); g.closePath(); g.fill();
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,248,215,${0.4 + r() * 0.5})`; g.beginPath(); g.arc(r() * S, r() * S, 2 + r() * 5, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#120f08'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  },
  stained(g, r) {
    // a few big panes of bright glass, with heavy lead between
    const pts = Array.from({ length: 9 }, () => [r() * S, r() * S]);
    const cols = ['#e8392c', '#2f7cf0', '#ffc22e', '#2fbf74', '#9a48e0', '#ff7a2a', '#22c0dc'];
    const img = g.createImageData(S, S), near = (x, y) => {
      let a = 1e9, b = 1e9, k = 0;
      for (let i = 0; i < pts.length; i++) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const d = Math.hypot(x - pts[i][0] - ox, y - pts[i][1] - oy);
        if (d < a) { b = a; a = d; k = i; } else if (d < b) b = d;
      }
      return [k, b - a];
    };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const [k, edge] = near(x, y), c = new THREE.Color(cols[k % cols.length]), o = (y * S + x) * 4;
      const lead = edge < 7, shade = 0.9 + 0.1 * Math.sin(x * 0.04 + k);
      img.data[o] = lead ? 14 : c.r * 255 * shade; img.data[o + 1] = lead ? 13 : c.g * 255 * shade; img.data[o + 2] = lead ? 12 : c.b * 255 * shade; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  },
  living(g, r) {   // black, with fat glossy runs of wet ink
    g.fillStyle = '#040404'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) {
      const y = r() * S, w = 6 + r() * 12;
      const gr = g.createLinearGradient(0, y, 0, y + w); gr.addColorStop(0, 'rgba(120,120,130,0)'); gr.addColorStop(0.5, `rgba(170,170,182,${0.35 + r() * 0.35})`); gr.addColorStop(1, 'rgba(120,120,130,0)');
      g.fillStyle = gr; g.fillRect(0, y, S, w);
    }
    g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(r() * S, r() * S, 10 + r() * 14, 3, 0, 0, Math.PI * 2); g.fill(); }
  },
  // ---------- mastery ----------
  'm-blade'(g, r) { DRAW.living(g, r); g.fillStyle = accent.hex; g.fillRect(0, 120, S, 10); g.globalAlpha = 0.5; g.fillRect(0, 112, S, 4); g.globalAlpha = 1; },
  'm-claws'(g, r) { g.fillStyle = '#141312'; g.fillRect(0, 0, S, S); g.strokeStyle = accent.hex; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 90 + i * 30); g.bezierCurveTo(90, 70 + i * 30, 170, 110 + i * 30, S, 90 + i * 30); g.stroke(); } for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.08})`; g.fillRect(r() * S, r() * S, 2, 1); } },
  'm-scythe'(g, r) { g.fillStyle = '#d9dde6'; g.fillRect(0, 0, S, S); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(150,158,176,${0.2 + r() * 0.3})`; g.beginPath(); g.arc(r() * S, r() * S, 3 + r() * 14, 0, Math.PI * 2); g.fill(); } },
  'm-karambit'(g) { g.fillStyle = '#121110'; g.fillRect(0, 0, S, S); g.strokeStyle = accent.hex; g.lineWidth = 3; g.beginPath(); for (let a = 0; a < 30; a += 0.1) g.lineTo(128 + Math.cos(a) * a * 4, 128 + Math.sin(a) * a * 4); g.stroke(); },
  'm-lightblade'(g) { const gr = g.createLinearGradient(0, 0, 0, S); for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `hsl(${i * 60},90%,62%)`); g.fillStyle = gr; g.fillRect(0, 0, S, S); },
  'm-kunai'(g, r) { g.fillStyle = '#efece4'; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(40,38,36,.55)'; g.lineWidth = 1.5; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(r() * S, 0); g.lineTo(r() * S, S); g.stroke(); } },
  'm-fists'(g, r) { g.fillStyle = '#1c1d21'; g.fillRect(0, 0, S, S); for (let y = 0; y < S; y += 32) { g.fillStyle = '#3b3e46'; g.fillRect(0, y, S, 4); g.fillStyle = '#08080a'; g.fillRect(0, y + 28, S, 3); for (let x = 12; x < S; x += 48) { g.fillStyle = '#5a5e68'; g.beginPath(); g.arc(x + (y / 32 % 2) * 24, y + 16, 3, 0, Math.PI * 2); g.fill(); } } for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.fillRect(r() * S, r() * S, 3, 1); } },
  'm-mace'(g, r) { g.fillStyle = '#b08a3e'; g.fillRect(0, 0, S, S); for (let i = 0; i < 12; i++) { g.strokeStyle = `rgba(255,236,180,${0.2 + r() * 0.25})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, i * 22); g.lineTo(S, i * 22 + 4); g.stroke(); } },
  // ---- Mythic bases: the shader does most of the work on these ----
  'x-dragon'(g) {   // black lacquer under rows of overlapping gold-edged scales
    g.fillStyle = '#0b0a09'; g.fillRect(0, 0, S, S);
    for (let row = 0; row < 9; row++) for (let i = -1; i < 9; i++) {
      const x = i * 32 + (row % 2) * 16, y = row * 30;
      g.fillStyle = '#16130f'; g.beginPath(); g.arc(x + 16, y, 17, 0, Math.PI); g.fill();
      g.strokeStyle = '#c99a2e'; g.lineWidth = 2.5; g.beginPath(); g.arc(x + 16, y, 16, 0.15, Math.PI - 0.15); g.stroke();
    }
  },
  'x-night'(g) { g.fillStyle = '#05060f'; g.fillRect(0, 0, S, S); },
  'x-storm'(g, r) { g.fillStyle = '#2a2e36'; g.fillRect(0, 0, S, S); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '10,12,16' : '70,76,88'},${0.2 + r() * 0.3})`; g.fillRect(r() * S, r() * S, 2 + r() * 6, 1 + r() * 2); } },
  'x-ember'(g, r) { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, S, S); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(150,130,100,${0.1 + r() * 0.2})`; g.lineWidth = 1; g.beginPath(); const x = r() * S, y = r() * S; g.moveTo(x, y); g.lineTo(x + r() * 30 - 15, y + r() * 8 - 4); g.stroke(); } },
  'x-void'(g) { g.fillStyle = '#030206'; g.fillRect(0, 0, S, S); },
  'm-bat'(g) { g.fillStyle = '#f2efe8'; g.fillRect(0, 0, S, S); g.strokeStyle = '#c8342a'; g.lineWidth = 2.5; for (let x = 0; x < S; x += 14) { g.beginPath(); g.moveTo(x, 110); g.lineTo(x + 8, 102); g.moveTo(x, 146); g.lineTo(x + 8, 154); g.stroke(); } g.strokeStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.moveTo(0, 128); g.lineTo(S, 128); g.stroke(); },
};

// look: tiles per metre, the rim/highlight, and anything that moves
const LOOKS = {
  graphite: { scale: 3, rim: 0.7, rimColor: 0xd8dae2, spec: 0.5 },
  newsprint: { scale: 2.2, rim: 0.5, rimColor: 0x141210, spec: 0.03, scroll: [0.08, 0] },
  chalk: { scale: 2.6, rim: 0.6, rimColor: 0xf4f2ea, spec: 0 },
  woodcut: { scale: 2.4, rim: 0.5, rimColor: 0x3a1c08, spec: 0.1 },
  blueprint: { scale: 2.4, rim: 0.7, rimColor: 0xffffff, spec: 0.15 },
  indigo: { scale: 2.4, rim: 0.55, rimColor: 0x1a2a9a, spec: 0.15, edgeDark: 1 },
  goldleaf: { scale: 2.2, rim: 0.8, rimColor: 0xfff2c4, spec: 1.2, shine: 1 },
  stained: { scale: 2, rim: 0.6, rimColor: 0xffffff, spec: 0.4, slide: 1, glow: 0.5 },
  living: { scale: 2.6, rim: 0.9, rimColor: 0xc8c8d4, spec: 1.2, flow: 1 },
  'm-blade': { scale: 3, rim: 0.45, rimColor: 0xa0a0aa, spec: 0.6, flow: 0.45 },   // mastery sits below Legendary: Living Ink flows faster and drips
  'm-claws': { scale: 3, rim: 0.5, rimColor: 0xffffff, spec: 0.4 },
  'm-scythe': { scale: 3, rim: 0.7, rimColor: 0xffffff, spec: 0.4, glow: 0.35 },
  'm-karambit': { scale: 4, rim: 0.5, rimColor: 0xffffff, spec: 0.5 },
  'm-lightblade': { scale: 3, rim: 0.3, rimColor: 0xffffff, spec: 0.2, slide: 0.5, glow: 0.55 },
  'm-kunai': { scale: 4, rim: 0.2, rimColor: 0xffffff, spec: 0.05 },
  'm-fists': { scale: 4, rim: 0.4, rimColor: 0x9fb0ff, spec: 0.9, shine: 1 },
  'm-mace': { scale: 3, rim: 0.5, rimColor: 0xfff0c0, spec: 0.9, shine: 1 },
  'm-bat': { scale: 2, rim: 0.2, rimColor: 0xffffff, spec: 0.05 },
  // Mythic: each runs its own effect in the shader (myth 1-5)
  'x-dragon': { scale: 3, rim: 0.5, rimColor: 0xffd27a, spec: 1, shine: 1, myth: 1 },
  'x-night': { scale: 3, rim: 0.2, rimColor: 0x8fa8ff, spec: 0.3, myth: 2 },
  'x-storm': { scale: 3, rim: 0.35, rimColor: 0x9fe8ff, spec: 0.6, myth: 3 },
  'x-ember': { scale: 3, rim: 0.2, rimColor: 0xffd0a0, spec: 0.05, myth: 4 },
  'x-void': { scale: 3, rim: 0, rimColor: 0x000000, spec: 0, myth: 5 },
};
export const hasFinish = id => !!LOOKS[id];

const NOISE = `
  float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float nn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hh(i), hh(i + vec2(1, 0)), u.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), u.x), u.y); }`;
const clock = { value: 0 };
/** the game's accent, for the finishes that light up in it (Raptor Script's scratches) */
const accU = { value: new THREE.Color(accent.num) };
onAccent(() => accU.value.set(accent.num));
/** advance the finishes' time (Newsprint's type, Living Ink's flow) */
export const tickFinishes = t => { clock.value = t; };

const cache = new Map();
/** the material for finish id (shared by every weapon wearing it); null for no finish */
export function finishMaterial(id) {
  if (!LOOKS[id]) return null;
  if (cache.has(id)) return cache.get(id);
  const L = LOOKS[id];
  const m = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: canvasTex(DRAW[id], id.length * 97 + 13) }, scale: { value: L.scale }, time: clock,
      scroll: { value: new THREE.Vector2(...(L.scroll || [0, 0])) }, rim: { value: L.rim }, rimColor: { value: new THREE.Color(L.rimColor) },
      anim: { value: FINISH_ANIM[id] || 0 }, acc: accU, spec: { value: L.spec }, slide: { value: L.slide || 0 }, flow: { value: L.flow || 0 }, edgeDark: { value: L.edgeDark || 0 },
      glow: { value: L.glow || 0 }, shine: { value: L.shine || 0 }, speed: { value: 0 }, myth: { value: L.myth || 0 },
    },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vNl;
      void main(){ vP = position; vNl = normal; vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float scale, time, rim, spec, slide, flow, edgeDark, glow, shine, speed, myth, anim; uniform vec2 scroll; uniform vec3 rimColor, acc;
      varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vNl;
      ${NOISE}
      vec3 tri(vec3 p, vec3 n){
        vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
        vec2 off = scroll * time;
        return texture2D(map, p.zy * scale + off).rgb * w.x + texture2D(map, p.xz * scale + off).rgb * w.y + texture2D(map, p.xy * scale + off).rgb * w.z;
      }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV), p = vP;
        if (slide > 0.0) p += vec3(0.0, n.x * 0.12, n.y * 0.12);                       // the light slides as you turn
        if (flow > 0.0) p.z += time * 0.08 + nn(p.zy * 18.0 + time) * 0.01;             // ink running along the length
        if (anim > 4.5 && anim < 5.5) { float a = time * 0.9; p.zy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.zy; }   // Coil: the spiral turns
        if (anim > 6.5 && anim < 7.5) p.z += time * 0.08 + sin(time * 2.2 + p.z * 30.0) * 0.012;   // Paper Plane: the paper drifts and flutters
        if (edgeDark > 0.0) p.z += speed * 0.03 * nn(vec2(p.y * 40.0, time));           // the wash runs at speed
        vec3 c = tri(p, normalize(vNl));
        if (edgeDark > 0.0) c *= mix(1.0, 0.45, smoothstep(0.0, 0.06, vP.y));          // darker toward the edge
        float f = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        float d = max(dot(n, normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
        float s = pow(max(dot(reflect(-v, n), normalize(vec3(-0.3, 0.8, 0.5))), 0.0), shine > 0.0 ? 24.0 : 50.0);
        if (flow > 0.0) s += smoothstep(0.7, 0.95, nn(vec2(vP.y * 60.0, vP.z * 8.0 - time * 1.5))) * 0.35;   // wet streaks
        c = c * (0.62 + 0.45 * d + glow) + rimColor * (f * rim + s * spec);
        if (anim > 0.5 && anim < 1.5) {          // Gold Leaf: a glint sweeps down the gold, and flakes catch the light
          float g = fract(vP.z * 0.9 + time * 0.55);
          float band = smoothstep(0.1, 0.0, abs(g - 0.5)) * dot(c, vec3(0.5));
          c += vec3(1.0, 0.86, 0.5) * band * 1.6;
          if (hh(floor(vP.zy * 170.0) + floor(time * 6.0)) > 0.993) c += vec3(1.0, 0.95, 0.72) * 1.3;
        } else if (anim > 1.5 && anim < 2.5) {   // Stained Glass: a shaft of light passes through the panes
          float sh = smoothstep(0.22, 0.0, abs(fract(vP.z * 0.7 - vP.y * 2.0 - time * 0.3) - 0.5));
          c = c * (1.0 + sh * 1.4) + vec3(1.0, 0.96, 0.85) * sh * 0.12;
        } else if (anim > 2.5 && anim < 3.5) {   // Raptor Script: a pulse runs along the accent claw lines
          float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
          float pulse = smoothstep(0.18, 0.0, abs(fract(vP.z * 1.2 - time * 0.9) - 0.5));
          float scratch = smoothstep(0.09, 0.0, abs(fract(vP.y * 30.0 + vP.z * 4.0) - 0.5));
          c += c * smoothstep(0.15, 0.4, sat) * pulse * 2.2 + acc * pulse * (0.25 + scratch * 1.3);
        } else if (anim > 3.5 && anim < 4.5) {   // Crescent: moonlight drifts down it, motes twinkle
          c += vec3(0.85, 0.9, 1.0) * smoothstep(0.25, 0.0, abs(fract(vP.z * 0.8 + time * 0.25) - 0.5)) * 0.45;
          vec2 cell = floor(vP.zy * 120.0); float st = hh(cell);
          if (st > 0.985) c += vec3(0.9, 0.95, 1.0) * (0.5 + 0.5 * sin(time * (3.0 + st * 5.0) + st * 50.0)) * 1.2;
        } else if (anim > 5.5 && anim < 6.5) {   // Prism: a rainbow sweeps along the edge
          float h = fract(vP.z * 1.5 - time * 0.6);
          vec3 rb = clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
          c += rb * (0.35 + f * 1.4) * 0.6;
        } else if (anim > 7.5 && anim < 8.5) {   // Iron Ink: a blue-white sheen rolls up the bands
          c += vec3(0.62, 0.69, 1.0) * smoothstep(0.12, 0.0, abs(fract(vP.z * 2.5 - time * 0.8) - 0.5)) * 0.9;
        } else if (anim > 8.5 && anim < 9.5) {   // Bell: ring waves shimmer out through the bronze
          c += vec3(1.0, 0.88, 0.55) * pow(0.5 + 0.5 * sin(length(vP) * 55.0 - time * 7.0), 10.0) * 0.6;
        } else if (anim > 9.5) {                 // Home Run: the red seams pulse, the chalk glints
          float seam = smoothstep(0.03, 0.0, abs(fract(vP.y * 6.0 + 0.25) - 0.5) - 0.06) * step(0.45, fract(vP.z * 22.0 - time * 1.6));
          c = mix(c, vec3(0.8, 0.18, 0.14), seam);   // red stitches marching along
          float red = clamp(c.r - max(c.g, c.b), 0.0, 1.0);
          c += vec3(1.0, 0.3, 0.25) * red * (0.5 + 0.5 * sin(time * 5.0 - vP.z * 12.0)) * 1.6;
          if (hh(floor(vP.zy * 140.0) + floor(time * 5.0)) > 0.992) c += vec3(1.0) * 0.6;
        }
        if (myth > 0.5 && myth < 1.5) {          // Ink Dragon: a gold shimmer rolls down the scales, with glints
          float lum = dot(c, vec3(0.33));
          float band = pow(0.5 + 0.5 * sin(vP.z * 16.0 - time * 5.0 + nn(vP.zy * 20.0) * 2.0), 8.0);
          c += vec3(1.0, 0.74, 0.25) * band * (0.25 + lum * 2.5);
          if (hh(floor(vP.zy * 220.0) + floor(time * 9.0)) > 0.992) c += vec3(1.0, 0.9, 0.6) * 1.5;
        } else if (myth < 2.5 && myth > 1.5) {   // Starfall: a window onto space, the stars sliding as the weapon turns
          vec2 sp = gl_FragCoord.xy + n.xy * 160.0;
          float neb = nn(sp * 0.006 + time * 0.03) * 0.6 + nn(sp * 0.017 - time * 0.02) * 0.4;
          vec3 sky = mix(vec3(0.01, 0.015, 0.06), vec3(0.22, 0.08, 0.38), smoothstep(0.35, 0.85, neb));
          sky = mix(sky, vec3(0.05, 0.35, 0.5), smoothstep(0.7, 0.95, nn(sp * 0.01 + 7.0)) * 0.5);
          vec2 cell = floor(sp / 6.0); float st = hh(cell);
          float tw = 0.5 + 0.5 * sin(time * (2.0 + st * 6.0) + st * 40.0);
          if (st > 0.965) sky += vec3(0.9, 0.95, 1.0) * (1.0 - length(fract(sp / 6.0) - 0.5) * 2.2) * (0.5 + tw);
          float shoot = fract(time * 0.23); vec2 sd = sp * 0.004 - vec2(shoot * 4.0 - 1.0, 1.0 - shoot * 2.0);
          sky += vec3(1.0) * smoothstep(0.012, 0.0, abs(sd.x + sd.y)) * smoothstep(0.25, 0.0, abs(sd.x - sd.y)) * step(0.6, shoot);
          c = sky + vec3(0.55, 0.65, 1.0) * pow(f, 2.0) * 0.8;
        } else if (myth < 3.5 && myth > 2.5) {   // Skysplitter: lightning crawling through slate, flaring at random
          float r1 = abs(nn(vec2(vP.z * 28.0, vP.y * 28.0) + vec2(time * 0.9, -time * 0.4)) - 0.5);
          float r2 = abs(nn(vec2(vP.z * 55.0, vP.y * 55.0) - vec2(time * 1.3, 0.0)) - 0.5);
          float flare = step(0.72, nn(vec2(time * 9.0, 3.0)));
          float vein = smoothstep(0.035, 0.0, r1) + smoothstep(0.02, 0.0, r2) * 0.6;
          c += vec3(0.55, 0.88, 1.0) * vein * (0.7 + 2.2 * flare) + vec3(0.35, 0.6, 1.0) * flare * f * 0.8;
        } else if (myth < 4.5 && myth > 3.5) {   // Ashfall: a glowing front eats along the paper, char behind, fresh paper after
          float dd = fract(vP.z * 1.6 - time * 0.22) + (nn(vP.zy * 30.0) - 0.5) * 0.18;
          float edge = exp(-abs(dd - 0.1) * 55.0);
          c = mix(c, vec3(0.06, 0.04, 0.03), smoothstep(0.12, 0.02, dd) * smoothstep(-0.2, 0.02, dd));
          c += vec3(1.0, 0.42, 0.06) * edge * (1.6 + nn(vec2(vP.z * 80.0, time * 14.0)));
          if (hh(floor(vP.zy * 160.0) + floor(time * 12.0)) > 0.985 && dd < 0.2) c += vec3(1.0, 0.7, 0.2) * 1.2;
        } else if (myth > 4.5) {                 // Event Horizon: black, with a bright swirl racing round and a glowing edge
          float sw = sin(vP.z * 22.0 + vP.y * 40.0 + nn(vP.zy * 9.0 + time) * 5.0 - time * 7.0);
          float ring = smoothstep(0.86, 1.0, sw);
          c = vec3(0.008, 0.004, 0.015) + mix(vec3(0.55, 0.28, 1.0), vec3(1.0, 0.92, 0.85), ring) * ring * 1.3;
          c += vec3(0.65, 0.45, 1.0) * pow(f, 1.6) * 1.8;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  m.toneMapped = !L.glow && !L.myth;
  cache.set(id, m);
  return m;
}

/** which of a weapon's materials a finish repaints: the metal, and the wood of a bat or a fist's own ink */
export const finishParts = weapon => (weapon === 'bat' || weapon === 'fists' ? ['steel', 'ink'] : weapon === 'lightblade' ? ['steel', 'glow'] : ['steel']);

// ---------- what each finish leaves in the air (camera space, drawn with the arms) ----------
// emit: 'swing' while the blade moves fast, 'kill' on a kill, 'run' while running (drips)
export const FINISH_FX = {
  graphite: { swing: { n: 1, col: 0x4a4a4e, size: 0.012, life: 0.6, drift: 0.02, alpha: 0.35 } },
  chalk: { swing: { n: 2, col: 0xf4f1ea, size: 0.02, life: 0.5, drift: 0.05, alpha: 0.6 } },
  goldleaf: { kill: { n: 22, col: 0xe0b44a, size: 0.009, life: 0.9, fall: 0.5, spin: 1, alpha: 1 } },
  indigo: { run: { rate: 3, col: 0x2e4296, size: 0.008, life: 0.6, fall: 0.9, alpha: 0.9 } },
  living: { run: { rate: 7, col: 0x050505, size: 0.01, life: 0.7, fall: 1.1, alpha: 1 }, swing: { n: 1, col: 0x050505, size: 0.009, life: 0.3, drift: 0.08, alpha: 0.9 } },
  'm-scythe': { swing: { n: 1, col: 0xe8ecff, size: 0.01, life: 0.3, drift: 0.01, alpha: 0.5 } },
  // Mythic: more of everything, on every kind of moment
  'x-dragon': { swing: { n: 3, col: 0xffc94a, size: 0.008, life: 0.6, drift: 0.12, alpha: 1 }, kill: { n: 40, col: 0xe0a91b, size: 0.01, life: 1.2, fall: 0.35, spin: 1, alpha: 1 }, run: { rate: 6, col: 0xffb030, size: 0.006, life: 0.8, drift: 0.05, alpha: 1 } },
  'x-night': { swing: { n: 3, col: 0xe8eeff, size: 0.007, life: 0.9, drift: 0.04, alpha: 1 }, kill: { n: 30, col: 0xa8b8ff, size: 0.008, life: 1.4, drift: 0.2, alpha: 1 }, run: { rate: 5, col: 0xb090ff, size: 0.006, life: 1.0, drift: 0.03, alpha: 0.9 } },
  'x-storm': { swing: { n: 4, col: 0xbff4ff, size: 0.006, life: 0.25, drift: 0.3, alpha: 1 }, kill: { n: 36, col: 0x8fe8ff, size: 0.007, life: 0.5, drift: 0.5, alpha: 1 } },
  'x-ember': { swing: { n: 3, col: 0xff8a1e, size: 0.007, life: 0.7, fall: -0.4, alpha: 1 }, kill: { n: 34, col: 0xffa040, size: 0.008, life: 1.2, fall: -0.5, spin: 1, alpha: 1 }, run: { rate: 9, col: 0xff6a10, size: 0.006, life: 0.9, fall: -0.6, alpha: 1 } },
  'x-void': { swing: { n: 2, col: 0x9b5cff, size: 0.01, life: 0.5, drift: 0.02, alpha: 0.9 }, kill: { n: 30, col: 0xc9a8ff, size: 0.008, life: 0.8, drift: 0.25, alpha: 1 } },
};
/** the swing smear for a finish: colour (null keeps the game's) and how long it lingers */
export const SMEAR = {
  chalk: { col: [0.95, 0.94, 0.9], life: 0.2 },
  'x-dragon': { col: [1.0, 0.72, 0.18], life: 0.38 },
  'x-night': { col: [0.45, 0.35, 1.0], life: 0.45 },
  'x-storm': { col: [0.7, 0.95, 1.0], life: 0.3 },
  'x-ember': { col: [1.0, 0.45, 0.08], life: 0.36 },
  'x-void': { col: [0.35, 0.12, 0.7], life: 0.42 },
  graphite: { col: [0.3, 0.3, 0.32], life: 0.16 },
  goldleaf: { col: [0.88, 0.7, 0.3], life: 0.16 },
  'm-scythe': { col: [0.92, 0.94, 1.0], life: 0.22 },
  'm-claws': { col: [0.04, 0.04, 0.04], life: 0.3 },
  'm-karambit': { col: [0.04, 0.04, 0.04], life: 0.28 },
  'm-lightblade': { rainbow: true, life: 0.2 },
};

/** How each finish carries beyond the weapon, so it reads even at full speed:
 *  ink: the colour your kills splash; trail: the thin streak behind the swing (col at the tip, col2 fading);
 *  glove / grip: what your gloves and grips are tinted. Anything missing keeps the game's usual look. */
export const FINISH_STYLE = {
  graphite: { ink: 0x55565c, trail: { col: [0.55, 0.56, 0.6], col2: [0.2, 0.2, 0.22] }, glove: 0x3a3a3f, grip: 0x8a8b92 },
  newsprint: { ink: 0x141210, trail: { col: [0.08, 0.07, 0.06], col2: [0.94, 0.9, 0.82] }, glove: 0xe9e1cc, grip: 0x141210 },
  chalk: { ink: 0xf2f0e8, trail: { col: [0.97, 0.96, 0.92], col2: [0.6, 0.62, 0.6] }, glove: 0x2c3833, grip: 0xe6e3da },
  woodcut: { ink: 0x8a5524, trail: { col: [0.85, 0.6, 0.32], col2: [0.3, 0.15, 0.05] }, glove: 0x5a3414, grip: 0xd8a463 },
  blueprint: { ink: 0x1d6ae0, trail: { col: [1, 1, 1], col2: [0.1, 0.4, 0.85] }, glove: 0x0f3f96, grip: 0xffffff },
  indigo: { ink: 0x1e34b0, trail: { col: [0.15, 0.25, 0.75], col2: [0.6, 0.7, 0.95] }, glove: 0x18268a, grip: 0xdfe4f5 },
  goldleaf: { ink: 0xd9a930, trail: { col: [1, 0.82, 0.35], col2: [0.6, 0.42, 0.1] }, glove: 0x15110a, grip: 0xe0b44a },
  stained: { ink: 0xe8392c, trail: { rainbow: true }, glove: 0x161412, grip: 0x2f7cf0 },
  living: { ink: 0x050505, trail: { col: [0.04, 0.04, 0.05], col2: [0.4, 0.4, 0.45] }, glove: 0x0a0a0b, grip: 0x3a3a40 },
  'm-blade': { trail: { accent: true } }, 'm-claws': { trail: { accent: true } }, 'm-karambit': { trail: { accent: true } },
  'm-scythe': { ink: 0xc8d0e0, trail: { col: [0.92, 0.94, 1], col2: [0.5, 0.55, 0.65] } }, 'm-lightblade': { trail: { rainbow: true } },
  'm-kunai': { trail: { col: [0.95, 0.94, 0.9], col2: [0.3, 0.3, 0.3] } }, 'm-fists': { glove: 0x1c1d21, trail: { col: [0.5, 0.52, 0.58], col2: [0.1, 0.1, 0.12] } },
  'm-mace': { ink: 0xb08a3e, trail: { col: [0.95, 0.8, 0.45], col2: [0.5, 0.35, 0.1] } }, 'm-bat': { trail: { col: [1, 1, 1], col2: [0.8, 0.2, 0.16] } },
  'x-dragon': { ink: 0xd9a930, trail: { col: [1, 0.74, 0.2], col2: [0.75, 0.2, 0.15] }, glove: 0x0c0a08, grip: 0xe0a91b },
  'x-night': { ink: 0x1a1450, trail: { col: [0.75, 0.8, 1], col2: [0.3, 0.15, 0.6] }, glove: 0x05060f, grip: 0x6b3fd6 },
  'x-storm': { ink: 0x2f7fe6, trail: { col: [0.85, 0.97, 1], col2: [0.18, 0.45, 0.9] }, glove: 0x1e2229, grip: 0x7fe7ff },
  'x-ember': { ink: 0xe2551a, trail: { col: [1, 0.75, 0.25], col2: [0.85, 0.15, 0.05] }, glove: 0x2a160c, grip: 0xff8a1e },
  'x-void': { ink: 0x2a1450, trail: { col: [0.8, 0.65, 1], col2: [0.15, 0.05, 0.35] }, glove: 0x030206, grip: 0x9b5cff },
};
