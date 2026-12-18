// Old-film treatment over the whole screen: grain, light flicker, the odd scratch, and iris wipes.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createFilm() {
  const $ = id => document.getElementById(id);
  const grain = $('grain'), flicker = $('flicker'), iris = $('iris');
  const scratches = [...document.querySelectorAll('.scratch')];
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const g = c.getContext('2d'), img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.random() * 135; img.data[i] = v; img.data[i + 1] = v * 0.96; img.data[i + 2] = v * 0.88; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    frames.push(`url(${c.toDataURL()})`);
  }
  let acc = 0, frame = 0, irisAnim = null, strength = 0.6;
  const vignette = $('vignette');
  const scratchLife = scratches.map(() => 0);

  let cur = 150;   // the iris's current radius: 150 is wide open, 0 is black
  function setIris(r) { cur = r; iris.style.setProperty('--r', `${r}vmax`); }
  setIris(150);

  return {
    /** wipe: 'in' opens from black, 'out' closes to black; then() runs when done */
    iris(dir, dur = 0.55, then) {
      irisAnim = { dir, t: 0, dur, then };
      if (reduced) { irisAnim.t = dur; }
    },
    /** make sure the picture is showing: open the iris from wherever it is (cancelling a close); else do nothing */
    open(dur = 0.35) {
      if (cur >= 150 && !(irisAnim && irisAnim.dir === 'out')) return;
      const from = cur;
      irisAnim = { dir: 'in', t: 0, dur, from };
      if (reduced) irisAnim.t = dur;
    },
    setStrength(k) { strength = k; grain.style.opacity = String(0.22 * k); vignette.style.opacity = String(0.35 + 0.65 * k); if (!k) flicker.style.opacity = '0'; },
    update(dt) {
      if (irisAnim) {
        irisAnim.t += dt;
        const k = Math.min(1, irisAnim.t / irisAnim.dur), e = k * k * (3 - 2 * k);
        const from = irisAnim.from ?? 0;
        setIris(irisAnim.dir === 'in' ? from + (150 - from) * e : 150 * (1 - e));
        if (k >= 1) { const cb = irisAnim.then; irisAnim = null; cb && cb(); }
      }
      acc += dt;
      if (acc < 1 / 24) return;     // film runs at 24 frames a second
      acc = 0; frame = (frame + 1) % frames.length;
      grain.style.backgroundImage = frames[frame];
      grain.style.transform = `translate(${(Math.random() * 40) | 0}px,${(Math.random() * 40) | 0}px)`;
      if (reduced || !strength) return;
      flicker.style.opacity = (Math.random() * 0.03 * strength).toFixed(3);
      scratches.forEach((s, i) => {
        if (scratchLife[i] > 0) { scratchLife[i]--; if (!scratchLife[i]) s.style.display = 'none'; }
        else if (Math.random() < 0.03 * strength) { scratchLife[i] = 2 + (Math.random() * 4 | 0); s.style.left = `${(Math.random() * 100).toFixed(1)}%`; s.style.display = 'block'; }
      });
    },
  };
}
