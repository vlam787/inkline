import { accent } from '../accent.js';
// Animated speed lines: sharp ink wedges rushing in from the screen edges toward where you are heading,
// redrawn 30 times a second so they flicker like hand-drawn frames. A dash floods them in close.
// The equipped speed trail restyles them (setStyle), so you see your trail while running, not only on your ghost:
// dry brush, wet ink with drops, gold and stars, and each Mythic's own.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

export function createSpeedLines(canvas) {
  const g = canvas.getContext('2d');
  let w = 0, h = 0, acc = 0, shown = false, style = null, t = 0;
  function size() { w = canvas.width = Math.max(2, Math.round(innerWidth * 0.5)); h = canvas.height = Math.max(2, Math.round(innerHeight * 0.5)); }
  size(); addEventListener('resize', size);

  const wedge = (cx, cy, ca, sa, r0, r1, half, fill) => {
    const px = -sa, py = ca; g.fillStyle = fill; g.beginPath();
    g.moveTo(cx + ca * r0, cy + sa * r0); g.lineTo(cx + ca * r1 + px * half, cy + sa * r1 + py * half); g.lineTo(cx + ca * r1 - px * half, cy + sa * r1 - py * half); g.closePath(); g.fill();
  };
  const dot = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); };
  const star = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, rr = i % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };

  // one line of each style, from radius r0 (inner tip) out past the edge at r1; k: 0..1 how strong
  const LINE = {
    default(cx, cy, ca, sa, r0, r1, half, amt) {
      const red = Math.random() < 0.1;
      wedge(cx, cy, ca, sa, r0, r1, half * 6, red ? `rgba(${accent.rgb},${(0.35 + 0.5 * amt).toFixed(2)})` : `rgba(13,12,11,${(0.12 + 0.5 * amt * Math.random()).toFixed(2)})`);
    },
    // dry brush: a bundle of thin broken bristle lines
    wake(cx, cy, ca, sa, r0, r1, half, amt) {
      const px = -sa, py = ca, n = 4 + Math.floor(Math.random() * 4);
      g.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const off = rnd(half * 5), a0 = r0 + Math.random() * (r1 - r0) * 0.3;
        g.strokeStyle = `rgba(13,12,11,${(0.15 + 0.55 * amt * Math.random()).toFixed(2)})`; g.lineWidth = 0.6 + Math.random() * 1.6;
        g.beginPath(); g.moveTo(cx + ca * a0 + px * off, cy + sa * a0 + py * off); g.lineTo(cx + ca * r1 + px * off * 1.6, cy + sa * r1 + py * off * 1.6); g.stroke();
      }
    },
    // wet ink: a fat wedge with a round drop at its tip, and a few flung drops
    comet(cx, cy, ca, sa, r0, r1, half, amt) {
      const a = (0.25 + 0.55 * amt).toFixed(2);
      wedge(cx, cy, ca, sa, r0, r1, half * 7, `rgba(13,12,11,${a})`);
      dot(cx + ca * r0, cy + sa * r0, 1.5 + half * 1.2, `rgba(13,12,11,${a})`);
      if (Math.random() < 0.35) { const r = r0 - 6 - Math.random() * 20; dot(cx + ca * r + rnd(4), cy + sa * r + rnd(4), 1 + Math.random() * 2, `rgba(13,12,11,${a})`); }
      if (Math.random() < 0.08) wedge(cx, cy, ca, sa, r0 + 10, r1, half * 3, `rgba(${accent.rgb},${a})`);
    },
    // gold lines with stars twinkling at their tips
    ribbon(cx, cy, ca, sa, r0, r1, half, amt) {
      wedge(cx, cy, ca, sa, r0, r1, half * 2.5, `rgba(201,150,40,${(0.25 + 0.5 * amt).toFixed(2)})`);
      if (Math.random() < 0.5) star(cx + ca * r0, cy + sa * r0, 2 + Math.random() * 4, Math.random() < 0.5 ? 'rgba(232,184,74,.95)' : 'rgba(255,250,230,.95)');
    },
    'x-dragon'(cx, cy, ca, sa, r0, r1, half, amt) {
      wedge(cx, cy, ca, sa, r0, r1, half * 5, `rgba(12,10,8,${(0.2 + 0.5 * amt).toFixed(2)})`);
      wedge(cx, cy, ca, sa, r0 + 4, r1, half * 1.6, `rgba(224,169,27,${(0.4 + 0.5 * amt).toFixed(2)})`);
      if (Math.random() < 0.3) { const r = r0 - Math.random() * 30; dot(cx + ca * r + rnd(6), cy + sa * r + rnd(6), 1 + Math.random() * 1.6, 'rgba(255,190,60,.9)'); }
    },
    'x-night'(cx, cy, ca, sa, r0, r1, half, amt) {
      wedge(cx, cy, ca, sa, r0, r1, half * 7, `rgba(10,12,42,${(0.25 + 0.5 * amt).toFixed(2)})`);
      wedge(cx, cy, ca, sa, r0 + 6, r1, half * 2, `rgba(90,60,200,${(0.25 + 0.4 * amt).toFixed(2)})`);
      for (let i = 0; i < 2; i++) if (Math.random() < 0.6) { const r = r0 + Math.random() * (r1 - r0); star(cx + ca * r + rnd(half * 3), cy + sa * r + rnd(half * 3), 1 + Math.random() * 2.2, 'rgba(255,255,255,.95)'); }
    },
    'x-storm'(cx, cy, ca, sa, r0, r1, half, amt) {
      if (Math.random() < 0.75) { wedge(cx, cy, ca, sa, r0, r1, half * 3, `rgba(47,111,214,${(0.2 + 0.4 * amt).toFixed(2)})`); return; }
      // a jagged bolt along the line
      const px = -sa, py = ca; g.lineJoin = 'miter';
      for (const [wd, col] of [[4, 'rgba(47,127,230,.55)'], [1.4, 'rgba(255,255,255,.95)']]) {
        g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); let r = r0;
        g.moveTo(cx + ca * r, cy + sa * r);
        while (r < r1) { r += 8 + Math.random() * 14; const o = rnd(6); g.lineTo(cx + ca * r + px * o, cy + sa * r + py * o); }
        g.stroke();
      }
    },
    'x-ember'(cx, cy, ca, sa, r0, r1, half, amt) {
      wedge(cx, cy, ca, sa, r0, r1, half * 5, `rgba(214,60,12,${(0.2 + 0.45 * amt).toFixed(2)})`);
      wedge(cx, cy, ca, sa, r0 + 5, r1, half * 2, `rgba(255,170,50,${(0.3 + 0.5 * amt).toFixed(2)})`);
      if (Math.random() < 0.5) { const r = r0 - Math.random() * 24; dot(cx + ca * r + rnd(5), cy + sa * r + rnd(5) - Math.random() * 6, 0.8 + Math.random() * 1.6, Math.random() < 0.5 ? 'rgba(255,160,40,.95)' : 'rgba(255,90,16,.9)'); }
    },
    'x-void'(cx, cy, ca, sa, r0, r1, half, amt) {
      // starlight stretched into fine streaks all the way out past the screen edge, as if space were being pulled
      // in toward where you're heading: thin, never solid
      const k = Math.min(amt, 0.7), rr0 = r0 * 0.85, px = -sa, py = ca;
      g.strokeStyle = Math.random() < 0.6 ? `rgba(20,8,50,${(0.18 + 0.35 * k).toFixed(2)})` : `rgba(140,90,255,${(0.2 + 0.4 * k).toFixed(2)})`;
      g.lineWidth = 0.6 + Math.random() * 1.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + ca * rr0, cy + sa * rr0); g.lineTo(cx + ca * r1, cy + sa * r1); g.stroke();
      if (Math.random() < 0.3) { const r = rr0 + Math.random() * (r1 - rr0); star(cx + ca * r + px * rnd(4), cy + sa * r + py * rnd(4), 0.8 + Math.random() * 1.8, Math.random() < 0.5 ? 'rgba(255,255,255,.9)' : 'rgba(200,170,255,.9)'); }
    },
  };

  return {
    /** the equipped speed trail id (or null for the usual ink) */
    setStyle(id) { style = LINE[id] ? id : null; },
    /** amt 0..1 from speedLook().lines; center: screen uv (y up) */
    update(dt, amt, center) {
      acc += dt; t += dt;
      if (acc < 1 / 30) return;
      acc = 0;
      if (reduced || amt < 0.03) { if (shown) { g.clearRect(0, 0, w, h); shown = false; } return; }
      shown = true;
      g.clearRect(0, 0, w, h);
      const cx = center.x * w, cy = (1 - center.y) * h, R = Math.hypot(w, h) * 0.62;
      const n = Math.round((style === 'x-void' ? 30 + 110 * Math.min(amt, 0.7) : 18 + 120 * amt)), draw = LINE[style || 'default'];
      if (style === 'x-void') {   // deep space gathering softly at the edges: a nebula haze with a slow swirl of thin arcs
        const k = Math.min(amt, 0.7), gr = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.05);
        gr.addColorStop(0, 'rgba(12,5,32,0)'); gr.addColorStop(0.6, `rgba(40,16,90,${(0.12 * k).toFixed(2)})`); gr.addColorStop(1, `rgba(12,5,32,${(0.3 * k).toFixed(2)})`);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.lineWidth = 1; for (let i = 0; i < 6; i++) { const a0 = t * 0.8 + i * 1.047, rr = R * (0.7 + 0.05 * i); g.strokeStyle = `rgba(150,100,255,${(0.12 + 0.18 * k).toFixed(2)})`; g.beginPath(); g.arc(cx, cy, rr, a0, a0 + 0.6); g.stroke(); }
      }
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, reach = amt * (0.35 + Math.random() * 0.65);
        const r0 = R * (0.98 - 0.48 * reach), r1 = R * 1.15;
        const half = (0.6 + Math.random() * (1.5 + 5 * amt)) * (r1 - r0) / R * 0.9;
        draw(cx, cy, Math.cos(a), Math.sin(a), r0, r1, half, amt);
      }
    },
    clear() { g.clearRect(0, 0, w, h); shown = false; },
  };
}
