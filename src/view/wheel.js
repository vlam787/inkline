// A small colour wheel: hue round the rim, white in the middle, and a brightness slider beside it.
// Used for each hand's weapon colour. onPick(hex, done): done is true when the drag (or slider) is let go.
import { hsvToHex, hexToHsv, wheelPick } from '../accent.js';

export function createWheel(canvas, slider, startHex, onPick) {
  const g = canvas.getContext('2d'), R = canvas.width / 2;
  let [hue, sat, bri] = hexToHsv(startHex);
  function draw() {
    const img = g.createImageData(canvas.width, canvas.height), d = img.data;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy), i = (y * canvas.width + x) * 4;
      if (r > R) { d[i + 3] = 0; continue; }
      const [h, s] = wheelPick(dx, dy, R), n = parseInt(hsvToHex(h, s, bri).slice(1), 16);
      d[i] = n >> 16; d[i + 1] = n >> 8 & 255; d[i + 2] = n & 255; d[i + 3] = r > R - 1 ? 255 * (R - r) : 255;
    }
    g.putImageData(img, 0, 0);
    const a = hue * Math.PI / 180, mx = R + Math.cos(a) * sat * R, my = R + Math.sin(a) * sat * R;
    g.lineWidth = 3; g.strokeStyle = '#0d0c0b'; g.beginPath(); g.arc(mx, my, 6, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#f3f2ef'; g.beginPath(); g.arc(mx, my, 6, 0, Math.PI * 2); g.stroke();
  }
  const show = () => { slider.value = Math.round(bri * 100); draw(); };
  const emit = done => onPick(hsvToHex(hue, sat, bri), done);
  let dragging = false;
  const at = e => {
    const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
    [hue, sat] = wheelPick((e.clientX - r.left) * k - R, (e.clientY - r.top) * k - R, R);
    if (bri < 0.25) bri = 0.85;
    show(); emit(false);
  };
  canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); at(e); });
  canvas.addEventListener('pointermove', e => { if (dragging) at(e); });
  canvas.addEventListener('pointerup', () => { if (!dragging) return; dragging = false; emit(true); });
  slider.addEventListener('input', () => { bri = slider.value / 100; show(); emit(false); });
  slider.addEventListener('change', () => emit(true));
  show();
  return { set(hex) { [hue, sat, bri] = hexToHsv(hex); show(); } };
}
