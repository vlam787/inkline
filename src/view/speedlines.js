import { accent } from '../accent.js';
// Animated speed lines: sharp ink wedges rushing in from the screen edges toward where you are heading,
// redrawn 30 times a second so they flicker like hand-drawn frames. A dash floods them in close.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createSpeedLines(canvas) {
  const g = canvas.getContext('2d');
  let w = 0, h = 0, acc = 0, shown = false;
  function size() { w = canvas.width = Math.max(2, Math.round(innerWidth * 0.5)); h = canvas.height = Math.max(2, Math.round(innerHeight * 0.5)); }
  size(); addEventListener('resize', size);

  return {
    /** amt 0..1 from speedLook().lines; center: screen uv (y up) */
    update(dt, amt, center) {
      acc += dt;
      if (acc < 1 / 30) return;
      acc = 0;
      if (reduced || amt < 0.03) { if (shown) { g.clearRect(0, 0, w, h); shown = false; } return; }
      shown = true;
      g.clearRect(0, 0, w, h);
      const cx = center.x * w, cy = (1 - center.y) * h, R = Math.hypot(w, h) * 0.62;
      const n = Math.round(18 + 120 * amt);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, reach = amt * (0.35 + Math.random() * 0.65);
        const r0 = R * (0.98 - 0.48 * reach), r1 = R * 1.15;
        const half = (0.6 + Math.random() * (1.5 + 5 * amt)) * (r1 - r0) / R * 0.9;
        const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
        const red = Math.random() < 0.1;
        g.fillStyle = red ? `rgba(${accent.rgb},${(0.35 + 0.5 * amt).toFixed(2)})` : `rgba(13,12,11,${(0.12 + 0.5 * amt * Math.random()).toFixed(2)})`;
        g.beginPath();
        g.moveTo(cx + ca * r0, cy + sa * r0);
        g.lineTo(cx + ca * r1 + px * half * 6, cy + sa * r1 + py * half * 6);
        g.lineTo(cx + ca * r1 - px * half * 6, cy + sa * r1 - py * half * 6);
        g.closePath(); g.fill();
      }
    },
    clear() { g.clearRect(0, 0, w, h); shown = false; },
  };
}
