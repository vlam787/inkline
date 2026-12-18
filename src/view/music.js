// An original dark, punchy track synthesized live: 150 BPM darksynth / dark techno. A hard distorted
// four-on-the-floor kick, a layered clap, a galloping distorted bass ducked by the kick, a menacing
// minor lead motif, low brass hits and a halftime break. F minor. 32-bar loop: Intro → Drop A → Break → Drop B.
// Modes: 'menu' (the intro, filtered), 'play' (full song), 'pause' (muffled). setIntensity(0..1) opens
// the bass filter, adds 16th hats and pushes the drive harder as the player speeds up.

const BPM = 150, STEP = 60 / BPM / 4, LOOKAHEAD = 0.15;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const CH = {
  Fm: { root: 29, tri: [65, 68, 72] }, Db: { root: 25, tri: [65, 68, 73] },
  C: { root: 24, tri: [64, 67, 72] }, Gb: { root: 30, tri: [66, 70, 73] }, Bbm: { root: 34, tri: [65, 70, 73] },
};
const SECTIONS = [
  { name: 'intro', chords: ['Fm', 'Fm', 'Db', 'C'] },
  { name: 'dropA', chords: ['Fm', 'Fm', 'Db', 'C'] },
  { name: 'break', chords: ['Fm', 'Gb', 'Bbm', 'C'] },
  { name: 'dropB', chords: ['Fm', 'Fm', 'Db', 'C'] },
];
const BARS_PER_SECTION = 8, SONG_BARS = SECTIONS.length * BARS_PER_SECTION;
// the motif: [step, midi, length in 16ths], one bar per chord
const MOTIF = [
  [[0, 65, 3], [3, 68, 3], [6, 67, 2], [8, 65, 4], [12, 63, 2], [14, 60, 2]],
  [[0, 65, 3], [3, 68, 3], [6, 70, 2], [8, 68, 4], [12, 67, 4]],
  [[0, 65, 3], [3, 61, 3], [6, 65, 2], [8, 68, 6], [14, 65, 2]],
  [[0, 67, 4], [4, 64, 4], [8, 60, 4], [12, 67, 2], [14, 66, 2]],
];
// galloping bass: every 16th the kick doesn't land on; +12 on a few for movement
const GALLOP = [[1, 0], [2, 0], [3, 12], [5, 0], [6, 0], [7, 0], [9, 0], [10, 0], [11, 12], [13, 0], [14, 0], [15, 7]];

function curve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
  return c;
}

export function createMusic(audio) {
  let ctx = null, drums = null, synth = null, pump = null, verbIn = null, muffle = null, out = null, noise = null, drive = null, bassF = null;
  let mode = 'off', intensity = 0, step = 0, nextT = 0, timer = 0, errors = 0;

  audio.onReady((c, bus) => {
    ctx = c;
    out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.connect(out);
    // drums through a gentle saturator for punch
    const dsat = ctx.createWaveShaper(); dsat.curve = curve(1.8); dsat.oversample = '2x';
    drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(dsat).connect(muffle);
    pump = ctx.createGain(); pump.connect(muffle);           // sidechained: ducks on every kick
    synth = ctx.createGain(); synth.connect(pump);
    // the bass bus: hard drive then a resonant low-pass that intensity opens up
    drive = ctx.createWaveShaper(); drive.curve = curve(5); drive.oversample = '2x';
    bassF = ctx.createBiquadFilter(); bassF.type = 'lowpass'; bassF.frequency.value = 500; bassF.Q.value = 6;
    const bassG = ctx.createGain(); bassG.gain.value = 0.32;
    drive.connect(bassF).connect(bassG).connect(pump);
    const len = ctx.sampleRate * 1.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    verbIn = ctx.createGain(); verbIn.gain.value = 0.14; verbIn.connect(verb).connect(muffle);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyMode();
    timer = setInterval(tick, 25);
  });

  function applyMode() {
    if (!ctx) return;
    const t = ctx.currentTime;
    out.gain.setTargetAtTime(mode === 'off' ? 0 : mode === 'pause' ? 0.45 : mode === 'menu' ? 0.7 : 1, t, 0.25);
    muffle.frequency.setTargetAtTime(mode === 'pause' ? 600 : mode === 'menu' ? 3500 : 20000, t, 0.15);
  }

  // ---------- building blocks ----------
  function env(t, a, peak, hold, rel) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    return g;
  }
  function osc(type, f, t, end, detune = 0) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.start(t); o.stop(end); return o;
  }
  function noiseSrc(t, end, loop = false) { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = loop; n.start(t); n.stop(end); return n; }
  function filt(type, f, q = 1) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  // ---------- drums ----------
  function kick(t, v = 1) {
    // fast pitch drop for the punch, long low tail for the weight
    const o = osc('sine', 230, t, t + 0.45); o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.055); o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    o.connect(env(t, 0.001, 1.0 * v, 0.06, 0.3)).connect(drums);
    noiseSrc(t, t + 0.015).connect(filt('bandpass', 4500, 0.8)).connect(env(t, 0.0005, 0.5 * v, 0, 0.01)).connect(drums);
    pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.15, t); pump.gain.linearRampToValueAtTime(1, t + STEP * 3);
  }
  function clap(t, v = 1) {
    // three quick bursts then a tail: a layered clap with a snare body underneath
    for (const [dt, a] of [[0, 0.55], [0.011, 0.45], [0.022, 0.6]]) {
      const g = env(t + dt, 0.0005, a * v, 0, dt === 0.022 ? 0.17 : 0.01);
      noiseSrc(t + dt, t + dt + 0.25).connect(filt('bandpass', 1300, 0.9)).connect(g); g.connect(drums); if (dt) g.connect(verbIn);
    }
    const b = osc('triangle', 210, t, t + 0.1); b.frequency.exponentialRampToValueAtTime(150, t + 0.07);
    b.connect(env(t, 0.001, 0.4 * v, 0, 0.07)).connect(drums);
  }
  function hat(t, v, open = false) {
    noiseSrc(t, t + (open ? 0.22 : 0.04)).connect(filt('highpass', 9000)).connect(env(t, 0.0005, v, 0, open ? 0.18 : 0.025)).connect(drums);
  }
  function tom(t, f, v) {
    const o = osc('sine', f, t, t + 0.4); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.25);
    const g = env(t, 0.001, v, 0, 0.28); o.connect(g); g.connect(drums);
  }
  function crash(t, v) {
    const g = env(t, 0.002, v, 0, 1.2); noiseSrc(t, t + 1.4, true).connect(filt('highpass', 6000)).connect(g); g.connect(drums); g.connect(verbIn);
  }
  function impact(t) { // sub drop
    const o = osc('sine', 90, t, t + 1.6); o.frequency.exponentialRampToValueAtTime(26, t + 1.4);
    o.connect(env(t, 0.003, 1.0, 0.05, 1.3)).connect(drums);
    noiseSrc(t, t + 0.6).connect(filt('lowpass', 700)).connect(env(t, 0.001, 0.5, 0, 0.5)).connect(drums);
  }
  function riser(t, dur, v) {
    const f = filt('bandpass', 300, 3); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
    noiseSrc(t, t + dur + 0.02, true).connect(f).connect(g).connect(drums);
  }
  function reverseCrash(t, dur, v) {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.005);
    noiseSrc(t, t + dur + 0.01, true).connect(filt('highpass', 4000)).connect(g).connect(drums);
  }

  // ---------- synths ----------
  function bass(m, t, dur) {
    for (const d of [-9, 9]) osc('sawtooth', mtof(m), t, t + dur + 0.02, d).connect(env(t, 0.002, 0.5, Math.max(0, dur - 0.03), 0.02)).connect(drive);
    osc('sine', mtof(m - 12), t, t + dur + 0.02).connect(env(t, 0.002, 0.42, Math.max(0, dur - 0.03), 0.02)).connect(pump); // clean sub
  }
  function drone(m, t, dur, v) { // long dark pad under the break
    const f = filt('lowpass', 700, 1), g = env(t, 0.4, v, Math.max(0, dur - 0.8), 0.4);
    for (const d of [-12, 0, 12]) osc('sawtooth', mtof(m), t, t + dur + 0.1, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function lead(m, t, dur, v, oct) {
    // a gritty detuned square/saw: menacing rather than bright
    const top = 1800 + 1400 * intensity, f = filt('lowpass', top, 2.5), g = env(t, 0.004, v, Math.max(0, dur - 0.04), 0.06);
    f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(top, t + 0.05);
    for (const [type, d] of [['square', -7], ['sawtooth', 7]]) osc(type, mtof(m), t, t + dur + 0.1, d).connect(f);
    if (oct) osc('sawtooth', mtof(m - 12), t, t + dur + 0.1, 3).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function pulse(m, t, v) { // short dark pluck on the offbeats
    const f = filt('lowpass', 2500, 4), g = env(t, 0.002, v, 0.01, 0.06);
    f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.08);
    osc('sawtooth', mtof(m), t, t + 0.1).connect(f); f.connect(g).connect(synth);
  }
  function braam(root, t, v) { // low brass hit
    const f = filt('lowpass', 150, 2); f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(1100, t + 0.25); f.frequency.exponentialRampToValueAtTime(220, t + 1.4);
    const g = env(t, 0.02, v, 0.7, 0.6);
    for (const [m, d] of [[root + 12, -10], [root + 12, 10], [root + 19, 0], [root + 24, -5]]) osc('sawtooth', mtof(m), t, t + 1.6, d).connect(f);
    f.connect(g); g.connect(drums); g.connect(verbIn);
  }

  // ---------- sequencer ----------
  function schedule(s, t) {
    const menu = mode !== 'play';
    const bar = menu ? Math.floor(s / 16) % BARS_PER_SECTION : Math.floor(s / 16) % SONG_BARS;
    const i = s % 16, sec = SECTIONS[Math.floor(bar / BARS_PER_SECTION)], b8 = bar % BARS_PER_SECTION, b4 = b8 % 4;
    const ch = CH[sec.chords[b4]], k = intensity;
    if (i === 0) bassF.frequency.setTargetAtTime(menu ? 350 : 380 + 1400 * k + (sec.name === 'dropB' ? 400 : 0), t, 0.05);

    if (sec.name === 'intro') {
      // kick on the beat, bass pulsing in, hats building, a pluck on the offbeats
      if (i % 4 === 0 && (b8 >= 2 || i === 0)) kick(t, 0.85);
      if (b8 >= 4 && (i === 4 || i === 12)) clap(t, 0.55);
      if (i % 4 === 2) hat(t, 0.06 + 0.03 * k);
      if (b8 >= 2) for (const [st, semi] of GALLOP) if (st === i && (st % 2 || b8 >= 4)) bass(ch.root + 12 + semi, t, STEP * 0.9);
      if (b8 < 2 && i === 0 && b8 === 0) drone(ch.root + 24, t, STEP * 32, 0.05);
      if (i % 2 === 1) pulse(ch.tri[(i >> 1) % 3] - 12, t, 0.03);
      if (!menu && b8 === 6 && i === 0) riser(t, STEP * 32, 0.12);
      if (!menu && b8 === 7 && i >= 8 && i % 2 === 0) clap(t, 0.25 + (i - 8) * 0.07);
      if (!menu && b8 === 7 && i === 12) reverseCrash(t, STEP * 4, 0.12);
      return;
    }
    if (sec.name === 'break') {
      // halftime: kick on 1, big clap on 3, a drone and brass, toms building back up
      if (i === 0 || (b8 % 2 === 1 && i === 10)) kick(t, 0.95);
      if (i === 8) clap(t, 1);
      if (i % 4 === 2) hat(t, 0.04 + 0.03 * k);
      if (i === 0) drone(ch.root + 24, t, STEP * 16, 0.06);
      if (i === 0 && b8 % 2 === 0) braam(ch.root, t, 0.2);
      if (b8 === 0 && i === 0) impact(t);
      if (b8 >= 4 && (i === 6 || i === 14)) tom(t, i === 6 ? 120 : 85, 0.45);
      if (b8 >= 4) for (const [st, m, l] of MOTIF[b4]) if (st === i) lead(m - 12, t, STEP * l, 0.035, false);
      if (b8 === 7 && i === 0) riser(t, STEP * 16, 0.14);
      if (b8 === 7 && i >= 8) clap(t, 0.3 + (i - 8) * 0.08);
      return;
    }
    // drops
    const B = sec.name === 'dropB';
    if (b8 === 0 && i === 0) { impact(t); crash(t, 0.16); braam(ch.root, t, 0.16); }
    if (b8 === 4 && i === 0) crash(t, 0.1);
    if (i % 4 === 0) kick(t);
    if (b4 === 3 && i === 14) kick(t, 0.7);
    if (i === 4 || i === 12) clap(t);
    if (i % 4 === 2) hat(t, 0.11, i === 14 && b4 === 3); else if (i % 2 === 1 && k > 0.3) hat(t, 0.03 + 0.04 * k);
    for (const [st, semi] of GALLOP) if (st === i) bass(ch.root + 12 + semi, t, STEP * 0.9);
    if (i % 2 === 1 && (B || b8 >= 4)) pulse(ch.tri[(i >> 1) % 3], t, 0.025);
    if (B || b8 >= 4) for (const [st, m, l] of MOTIF[b4]) if (st === i) lead(m + (B && b8 >= 4 ? 12 : 0), t, STEP * l, 0.05, B);
    if (b8 === 7 && i >= 12) clap(t, 0.4 + (i - 12) * 0.12);                  // fill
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
      // starting a level restarts the track from the top; leaving pause carries on
      if (m === 'play' && mode !== 'pause') step = 0;
      if (m === 'menu' && mode !== 'menu') step = 0;
      mode = m; applyMode();
    },
    setIntensity(k) { intensity = Math.max(0, Math.min(1, k)); },
    stop() { clearInterval(timer); },
    /** for checking in the console: is the track running? */
    debug: () => ({ state: ctx?.state ?? 'none', mode, step, errors }),
  };
}
