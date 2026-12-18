// An original "epic storybook" score in D minor, synthesized live: taiko drums, driving low strings,
// brass, a wordless choir, a horn melody and celesta. 132 BPM, a 16-bar loop in four sections.
// Modes: 'menu' (quiet choir + celesta), 'play' (full), 'pause' (muffled). setIntensity(0..1) adds
// hats and extra drums as the player picks up speed.

const BPM = 132, STEP = 60 / BPM / 4, LOOKAHEAD = 0.18;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// chords: bass root + upper triad (MIDI)
const CH = {
  Dm: { root: 38, tri: [62, 65, 69] }, Bb: { root: 34, tri: [58, 62, 65] }, F: { root: 41, tri: [60, 65, 69] },
  C: { root: 36, tri: [60, 64, 67] }, Gm: { root: 43, tri: [62, 67, 70] }, A: { root: 45, tri: [61, 64, 69] },
};
const SECTIONS = [
  { name: 'A', chords: ['Dm', 'Bb', 'F', 'C'] },
  { name: 'B', chords: ['Dm', 'Bb', 'F', 'C'] },
  { name: 'A', chords: ['Dm', 'Bb', 'F', 'C'] },
  { name: 'C', chords: ['Gm', 'Bb', 'C', 'A'] },
];
// melody per bar: [step, midi, length in 16ths]
const MEL_AB = [
  [[0, 69, 4], [4, 74, 4], [8, 76, 2], [10, 77, 2], [12, 76, 4]],
  [[0, 74, 6], [6, 72, 2], [8, 70, 4], [12, 69, 4]],
  [[0, 72, 4], [4, 69, 4], [8, 72, 2], [10, 74, 2], [12, 77, 4]],
  [[0, 76, 8], [8, 72, 4], [12, 67, 4]],
];
const MEL_C = [
  [[0, 74, 4], [4, 70, 2], [6, 74, 2], [8, 79, 6], [14, 77, 2]],
  [[0, 77, 4], [4, 74, 4], [8, 72, 2], [10, 74, 2], [12, 77, 4]],
  [[0, 79, 6], [6, 77, 2], [8, 76, 4], [12, 72, 4]],
  [[0, 73, 8], [8, 76, 4], [12, 81, 4]],
];
const OSTINATO = [0, 12, 0, 7, 0, 12, 0, 7, 0, 12, 0, 7, 12, 10, 7, 12];
const TAIKO = { 0: 1, 3: 0.6, 8: 0.9, 10: 0.6 };

export function createMusic(audio) {
  let ctx = null, input = null, muffle = null, out = null, noise = null;
  let mode = 'off', intensity = 0, step = 0, nextT = 0, timer = 0, errors = 0;

  audio.onReady((c, bus) => {
    ctx = c;
    out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.connect(out);
    input = ctx.createGain(); input.connect(muffle);
    // a big hall: generated impulse response
    const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    input.connect(verb).connect(wet).connect(muffle);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyMode();
    timer = setInterval(tick, 25);
  });

  function applyMode() {
    if (!ctx) return;
    const t = ctx.currentTime;
    out.gain.setTargetAtTime(mode === 'off' ? 0 : mode === 'pause' ? 0.5 : mode === 'menu' ? 0.75 : 1, t, 0.3);
    muffle.frequency.setTargetAtTime(mode === 'pause' ? 700 : 18000, t, 0.15);
  }

  // ---------- instruments ----------
  function envGain(t, a, peak, hold, rel) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    return g;
  }
  function osc(type, f, t, end, detune = 0) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.start(t); o.stop(end); return o;
  }
  function strings(m, t, v) {
    const g = envGain(t, 0.005, v, 0.04, 0.08), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 2;
    for (const d of [-7, 7]) osc('sawtooth', mtof(m), t, t + 0.2, d).connect(f);
    f.connect(g).connect(input);
  }
  function taiko(t, v) {
    const g = envGain(t, 0.002, v, 0.02, 0.5), o = osc('sine', 95, t, t + 0.6);
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
    o.connect(g).connect(input);
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = envGain(t, 0.001, v * 0.5, 0, 0.12);
    n.buffer = noise; nf.type = 'lowpass'; nf.frequency.value = 600; n.connect(nf).connect(ng).connect(input); n.start(t); n.stop(t + 0.2);
  }
  function hit(t, v) { // ensemble snare-ish hit
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = envGain(t, 0.001, v, 0.01, 0.18);
    n.buffer = noise; nf.type = 'bandpass'; nf.frequency.value = 1900; nf.Q.value = 0.8; n.connect(nf).connect(ng).connect(input); n.start(t); n.stop(t + 0.25);
    const g = envGain(t, 0.002, v * 0.6, 0, 0.1); osc('triangle', 190, t, t + 0.15).connect(g).connect(input);
  }
  function hat(t, v) {
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = envGain(t, 0.001, v, 0, 0.04);
    n.buffer = noise; nf.type = 'highpass'; nf.frequency.value = 7000; n.connect(nf).connect(ng).connect(input); n.start(t); n.stop(t + 0.06);
  }
  function swell(t, dur, v) { // cymbal swell into the next section
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; n.loop = true; nf.type = 'highpass'; nf.frequency.setValueAtTime(3000, t); nf.frequency.exponentialRampToValueAtTime(9000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    n.connect(nf).connect(g).connect(input); n.start(t); n.stop(t + dur + 0.05);
  }
  function crash(t, v) {
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), g = envGain(t, 0.002, v, 0, 1.6);
    n.buffer = noise; n.loop = true; nf.type = 'highpass'; nf.frequency.value = 4500; n.connect(nf).connect(g).connect(input); n.start(t); n.stop(t + 1.8);
  }
  function brass(notes, t, dur, v, bright = 2600) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(bright, t + 0.08); f.frequency.exponentialRampToValueAtTime(bright * 0.4, t + dur);
    const g = envGain(t, 0.03, v, Math.max(0, dur - 0.12), 0.2);
    for (const m of notes) for (const d of [-5, 5]) osc('sawtooth', mtof(m), t, t + dur + 0.3, d).connect(f);
    f.connect(g).connect(input);
  }
  function choir(notes, t, dur, v) { // "aah": saws through two vowel formants
    const g = envGain(t, 0.45, v, Math.max(0, dur - 0.6), 0.6), sum = ctx.createGain();
    for (const [fq, q, a] of [[720, 6, 1], [1150, 8, 0.6], [2600, 10, 0.25]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
      const bg = ctx.createGain(); bg.gain.value = a; sum.connect(bp).connect(bg).connect(g);
    }
    for (const m of notes) for (const d of [-9, 0, 9]) {
      const o = osc('sawtooth', mtof(m), t, t + dur + 0.7, d);
      const vib = osc('sine', 5 + Math.random(), t, t + dur + 0.7), vg = ctx.createGain(); vg.gain.value = 3; vib.connect(vg).connect(o.frequency);
      o.connect(sum);
    }
    g.connect(input);
  }
  function horn(m, t, dur, v) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1700;
    const g = envGain(t, 0.04, v, Math.max(0, dur - 0.08), 0.15);
    const o1 = osc('sawtooth', mtof(m), t, t + dur + 0.25), o2 = osc('triangle', mtof(m - 12), t, t + dur + 0.25);
    const vib = osc('sine', 5.5, t + 0.15, t + dur + 0.25), vg = ctx.createGain(); vg.gain.value = 4; vib.connect(vg); vg.connect(o1.frequency);
    o1.connect(f); o2.connect(f); f.connect(g).connect(input);
  }
  function celesta(m, t, v) {
    const g = envGain(t, 0.002, v, 0, 0.6), g2 = envGain(t, 0.001, v * 0.3, 0, 0.12);
    osc('sine', mtof(m), t, t + 0.7).connect(g).connect(input);
    osc('sine', mtof(m) * 4, t, t + 0.2).connect(g2).connect(input);
  }

  // ---------- sequencer ----------
  function schedule(s, t) {
    const bar = Math.floor(s / 16) % 16, i = s % 16, sec = SECTIONS[Math.floor(bar / 4)], b4 = bar % 4;
    const ch = CH[sec.chords[b4]], barLen = STEP * 16;
    const play = mode === 'play', full = sec.name !== 'A';
    // choir pad every bar
    if (i === 0) choir(ch.tri.map(m => m - 12), t, barLen, play ? (sec.name === 'C' ? 0.11 : 0.07) : 0.06);
    if (!play) { // menu: celesta arpeggio and a heartbeat drum
      if (i % 2 === 0) celesta(ch.tri[(i / 2) % 3] + 12 * (i % 8 < 4 ? 1 : 0), t, 0.05);
      if (i === 0) taiko(t, 0.25);
      return;
    }
    // low strings ostinato
    strings(ch.root + 12 + OSTINATO[i], t, 0.07);
    if (full) strings(ch.root + 24 + OSTINATO[i], t, 0.035);
    // drums
    if (TAIKO[i]) taiko(t, 0.55 * TAIKO[i]);
    if (full && (i === 4 || i === 12)) hit(t, 0.18);
    if (intensity > 0.25 && i % 2 === 1) hat(t, 0.04 + 0.05 * intensity);
    if (intensity > 0.6 && (i === 6 || i === 14)) taiko(t, 0.35);
    if (b4 === 3 && i >= 12) taiko(t, 0.3 + (i - 12) * 0.08);          // fill into the next section
    if (b4 === 3 && i === 8) swell(t, STEP * 8, 0.08);
    if (b4 === 0 && i === 0 && bar !== 0) crash(t, 0.12);
    // brass
    if (sec.name === 'B' && (i === 0 || i === 6 || i === 10)) brass(ch.tri.map(m => m - 12), t, STEP * 3, 0.06);
    if (sec.name === 'C' && i === 0) brass(ch.tri.map(m => m - 12), t, barLen * 0.95, 0.055, 1800);
    if (sec.name === 'A' && i % 4 === 2) celesta(ch.tri[(i >> 2) % 3] + 12, t, 0.03);
    // melody
    if (full) {
      const mel = (sec.name === 'C' ? MEL_C : MEL_AB)[b4];
      for (const [st, m, l] of mel) if (st === i) {
        horn(m, t, STEP * l, 0.07);
        if (sec.name === 'C') choir([m], t, STEP * l, 0.05);
      }
    }
  }

  function tick() {
    if (!ctx || ctx.state !== 'running' || mode === 'off') return;
    const now = ctx.currentTime;
    if (nextT < now) nextT = now + 0.05;
    while (nextT < now + LOOKAHEAD) {
      try { schedule(step, nextT); } catch (e) { errors++; if (errors < 3) console.warn('music:', e); }
      step++; nextT += STEP;
    }
  }

  return {
    setMode(m) {
      if (m === mode) return;
      // starting a level restarts the score from the top, on the next beat
      if (m === 'play' && mode !== 'pause') step = 0;
      if (m === 'menu' && mode !== 'menu') step = 0;
      mode = m; applyMode();
    },
    setIntensity(k) { intensity = Math.max(0, Math.min(1, k)); },
    stop() { clearInterval(timer); },
    /** for checking in the console: is the score running? */
    debug: () => ({ state: ctx?.state ?? 'none', mode, step, errors }),
  };
}
