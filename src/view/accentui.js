// The accent colour picker on the main screen: a swatch that opens a colour wheel (hue round the rim,
// white in the middle), a brightness slider, a few ready-made colours and a reset to the original red.
// Dragging repaints the game live; the choice is saved when you let go.
import { accent, setAccent, saveAccent, hsvToHex, hexToHsv, wheelPick, ACCENT_DEFAULT } from '../accent.js';

const PRESETS = ['#e0301e', '#ff7a1a', '#e6b422', '#5fd35f', '#18c7b8', '#1e90ff', '#8a5cff', '#ff3d9a'];

export function createAccentUI(storage) {
  const $ = id => document.getElementById(id);
  const btn = $('accentBtn'), pop = $('accentPop'), wheel = $('accentWheel'), val = $('accentVal'), presets = $('accentPresets');
  const g = wheel.getContext('2d'), R = wheel.width / 2;
  let [hue, sat, bri] = hexToHsv(accent.hex);

  function drawWheel() {
    const img = g.createImageData(wheel.width, wheel.height), d = img.data;
    for (let y = 0; y < wheel.height; y++) for (let x = 0; x < wheel.width; x++) {
      const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy), i = (y * wheel.width + x) * 4;
      if (r > R) { d[i + 3] = 0; continue; }
      const [h, s] = wheelPick(dx, dy, R), hex = hsvToHex(h, s, bri), n = parseInt(hex.slice(1), 16);
      d[i] = n >> 16; d[i + 1] = n >> 8 & 255; d[i + 2] = n & 255; d[i + 3] = r > R - 1 ? 255 * (R - r) : 255;
    }
    g.putImageData(img, 0, 0);
    // where the current colour sits
    const a = hue * Math.PI / 180, mx = R + Math.cos(a) * sat * R, my = R + Math.sin(a) * sat * R;
    g.lineWidth = 3; g.strokeStyle = '#0d0c0b'; g.beginPath(); g.arc(mx, my, 7, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#f3f2ef'; g.beginPath(); g.arc(mx, my, 7, 0, Math.PI * 2); g.stroke();
  }
  const show = () => { btn.style.setProperty('--swatch', accent.hex); btn.title = `Accent colour ${accent.hex}`; val.value = Math.round(bri * 100); drawWheel(); };
  let saveT = 0;
  const pick = (hex, save) => { setAccent(hex); show(); if (save) { clearTimeout(saveT); saveT = setTimeout(() => saveAccent(accent.hex, storage), 150); } };

  for (const hex of PRESETS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'preset'; b.style.background = hex; b.title = hex;
    b.addEventListener('click', () => { [hue, sat, bri] = hexToHsv(hex); pick(hex, true); });
    presets.append(b);
  }
  $('accentReset').addEventListener('click', () => { [hue, sat, bri] = hexToHsv(ACCENT_DEFAULT); pick(ACCENT_DEFAULT, true); });

  let dragging = false;
  const at = e => {
    const r = wheel.getBoundingClientRect(), k = wheel.width / r.width;
    [hue, sat] = wheelPick((e.clientX - r.left) * k - R, (e.clientY - r.top) * k - R, R);
    if (bri < 0.25) bri = 0.85;   // picking a hue from a nearly black wheel: bring it back to where it can be seen
    pick(hsvToHex(hue, sat, bri), false);
  };
  wheel.addEventListener('pointerdown', e => { dragging = true; wheel.setPointerCapture(e.pointerId); at(e); });
  wheel.addEventListener('pointermove', e => { if (dragging) at(e); });
  wheel.addEventListener('pointerup', () => { dragging = false; pick(accent.hex, true); });
  val.addEventListener('input', () => { bri = val.value / 100; pick(hsvToHex(hue, sat, bri), false); });
  val.addEventListener('change', () => pick(accent.hex, true));

  btn.addEventListener('click', () => { pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); if (!pop.hidden) show(); });
  // a click anywhere else closes it
  addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
  show();
}
