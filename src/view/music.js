// An original fast "hybrid battle" track, synthesized live: 172 BPM drum & bass drums, a rolling reese
// bass with sidechain pump, a trance arp, a synth-lead hook, and orchestral-trailer braams, string
// stabs, risers and impacts. E minor. 32-bar loop: Build → Drop A → Break → Drop B.
// Modes: 'menu' (the build, filtered), 'play' (full song), 'pause' (muffled). setIntensity(0..1)
// opens the filters and adds 16th hats and ghost snares as the player speeds up.

const BPM = 172, STEP = 60 / BPM / 4, LOOKAHEAD = 0.15;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const CH = {
  Em: { root: 28, tri: [64, 67, 71] }, C: { root: 24, tri: [60, 64, 67] }, G: { root: 31, tri: [62, 67, 71] },
  D: { root: 26, tri: [62, 66, 69] }, Am: { root: 33, tri: [64, 69, 72] }, B: { root: 35, tri: [63, 66, 71] },
};
const SECTIONS = [
  { name: 'build', chords: ['Em', 'C', 'G', 'D'] },
  { name: 'dropA', chords: ['Em', 'C', 'G', 'D'] },
  { name: 'break', chords: ['Am', 'C', 'D', 'B'] },
  { name: 'dropB', chords: ['Em', 'C', 'G', 'D'] },
];
const BARS_PER_SECTION = 8, SONG_BARS = SECTIONS.length * BARS_PER_SECTION;
// the hook: [step, midi, length in 16ths], one bar per chord
const HOOK = [
  [[0, 76, 3], [3, 79, 3], [6, 83, 2], [8, 81, 2], [10, 79, 2], [12, 78, 2], [14, 79, 2]],
  [[0, 76, 6], [6, 72, 2], [8, 76, 2], [10, 79, 2], [12, 84, 4]],
  [[0, 83, 3], [3, 81, 3], [6, 79, 2], [8, 78, 2], [10, 79, 2], [12, 74, 4]],
  [[0, 78, 4], [4, 81, 4], [8, 86, 6], [14, 83, 2]],
];
const ARP = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 5, 4, 2, 1, 3];   // indexes into chord tones over two octaves
const BASS = [[0, 0, 3], [3, 0, 3], [6, 12, 2], [8, 0, 2], [10, 0, 2], [12, 12, 2], [14, 7, 2]]; // [step, +semitones, len]

export function createMusic(audio) {
  let ctx = null, drums = null, synth = null, pump = null, verbIn = null, muffle = null, out = null, noise = null;
  let mode = 'off', intensity = 0, step = 0, nextT = 0, timer = 0, errors = 0;

  audio.onReady((c, bus) => {
    ctx = c;
    out = ctx.createGain(); out.gain.value = 0; out.connect(bus);
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.connect(out);
    drums = ctx.createGain(); drums.gain.value = 1; drums.connect(muffle);
    pump = ctx.createGain(); pump.connect(muffle);           // sidechained: ducks on every kick
    synth = ctx.createGain(); synth.connect(pump);
    const len = ctx.sampleRate * 1.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    verbIn = ctx.createGain(); verbIn.gain.value = 0.22; verbIn.connect(verb).connect(muffle);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyMode();
    timer = setInterval(tick, 25);
  });

  function applyMode() {
    if (!ctx) return;
    const t = ctx.currentTime;
    out.gain.setTargetAtTime(mode === 'off' ? 0 : mode === 'pause' ? 0.45 : mode === 'menu' ? 0.7 : 1, t, 0.25);
    muffle.frequency.setTargetAtTime(mode === 'pause' ? 600 : mode === 'menu' ? 5000 : 20000, t, 0.15);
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
    const o = osc('sine', 150, t, t + 0.35); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(env(t, 0.002, 0.9 * v, 0.03, 0.22)).connect(drums);
    noiseSrc(t, t + 0.02).connect(filt('highpass', 3000)).connect(env(t, 0.001, 0.25 * v, 0, 0.015)).connect(drums);
    // sidechain: duck the synths
    pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.3, t); pump.gain.linearRampToValueAtTime(1, t + 0.2);
  }
  function snare(t, v = 1) {
    const g = env(t, 0.001, 0.5 * v, 0.01, 0.16);
    noiseSrc(t, t + 0.25).connect(filt('bandpass', 1900, 0.7)).connect(g); g.connect(drums); g.connect(verbIn);
    const b = osc('triangle', 230, t, t + 0.12); b.frequency.exponentialRampToValueAtTime(170, t + 0.08);
    b.connect(env(t, 0.001, 0.35 * v, 0, 0.08)).connect(drums);
  }
  function hat(t, v, open = false) {
    noiseSrc(t, t + (open ? 0.2 : 0.05)).connect(filt('highpass', 8000)).connect(env(t, 0.001, v, 0, open ? 0.16 : 0.03)).connect(drums);
  }
  function tom(t, f, v) {
    const o = osc('sine', f, t, t + 0.4); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.25);
    const g = env(t, 0.002, v, 0, 0.3); o.connect(g); g.connect(drums); g.connect(verbIn);
  }
  function crash(t, v) {
    const g = env(t, 0.002, v, 0, 1.4); noiseSrc(t, t + 1.6, true).connect(filt('highpass', 5000)).connect(g); g.connect(drums); g.connect(verbIn);
  }
  function impact(t) { // trailer boom
    const o = osc('sine', 70, t, t + 1.4); o.frequency.exponentialRampToValueAtTime(28, t + 1.2);
    o.connect(env(t, 0.005, 0.9, 0.05, 1.1)).connect(drums);
    noiseSrc(t, t + 0.8).connect(filt('lowpass', 900)).connect(env(t, 0.002, 0.5, 0, 0.6)).connect(drums);
  }
  function riser(t, dur, v) {
    const f = filt('bandpass', 400, 2); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
    noiseSrc(t, t + dur + 0.02, true).connect(f).connect(g).connect(drums);
    const s = osc('sawtooth', 200, t, t + dur); s.frequency.exponentialRampToValueAtTime(1600, t + dur);
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(v * 0.25, t + dur); sg.gain.linearRampToValueAtTime(0, t + dur + 0.01);
    s.connect(filt('lowpass', 3000)).connect(sg).connect(synth);
  }

  // ---------- synths ----------
  function reese(m, t, dur, cutoff, wobble) {
    const f = filt('lowpass', cutoff, 4);
    if (wobble) { // eighth-note filter wobble
      const l = osc('sine', BPM / 60 * 2, t, t + dur + 0.1), lg = ctx.createGain(); lg.gain.value = cutoff * 0.6; l.connect(lg).connect(f.frequency);
    }
    const g = env(t, 0.005, 0.22, Math.max(0, dur - 0.04), 0.05);
    for (const d of [-14, 14]) osc('sawtooth', mtof(m), t, t + dur + 0.1, d).connect(f);
    f.connect(g).connect(synth);
    osc('sine', mtof(m - 12), t, t + dur + 0.1).connect(env(t, 0.005, 0.32, Math.max(0, dur - 0.04), 0.05)).connect(pump); // sub
  }
  function arp(m, t, cutoff, v) {
    const f = filt('lowpass', cutoff, 3), g = env(t, 0.003, v, 0.02, 0.07);
    for (const d of [-10, 0, 10]) osc('sawtooth', mtof(m), t, t + 0.14, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function lead(m, t, dur, v) {
    const f = filt('lowpass', 3200, 1.2), g = env(t, 0.008, v, Math.max(0, dur - 0.05), 0.08);
    const a = osc('sawtooth', mtof(m), t, t + dur + 0.12), b = osc('square', mtof(m + 12), t, t + dur + 0.12, 6);
    a.frequency.setValueAtTime(mtof(m) * 0.97, t); a.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.03); // small scoop
    const vib = osc('sine', 6, t + 0.12, t + dur + 0.12), vg = ctx.createGain(); vg.gain.value = 5; vib.connect(vg); vg.connect(a.frequency);
    const bg = ctx.createGain(); bg.gain.value = 0.35; b.connect(bg).connect(f); a.connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function braam(root, t, v) { // low brass trailer hit
    const f = filt('lowpass', 200, 2); f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.35); f.frequency.exponentialRampToValueAtTime(300, t + 1.6);
    const g = env(t, 0.04, v, 0.9, 0.7);
    for (const [m, d] of [[root + 12, -12], [root + 12, 12], [root + 19, 0], [root + 24, -6]]) osc('sawtooth', mtof(m), t, t + 1.8, d).connect(f);
    osc('square', mtof(root), t, t + 1.8).connect(filt('lowpass', 300)).connect(f);
    f.connect(g); g.connect(drums); g.connect(verbIn);
  }
  function stab(notes, t, v) { // string staccato
    const f = filt('lowpass', 2200, 1), g = env(t, 0.004, v, 0.03, 0.06);
    for (const m of notes) for (const d of [-8, 8]) osc('sawtooth', mtof(m), t, t + 0.14, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function chordStab(notes, t, v) { // supersaw chord on the drop offbeats
    const f = filt('lowpass', 4000, 1), g = env(t, 0.003, v, 0.05, 0.12);
    for (const m of notes) for (const d of [-18, -6, 6, 18]) osc('sawtooth', mtof(m), t, t + 0.25, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }

  // ---------- sequencer ----------
  function schedule(s, t) {
    const menu = mode !== 'play';
    const bar = menu ? Math.floor(s / 16) % BARS_PER_SECTION : Math.floor(s / 16) % SONG_BARS;
    const i = s % 16, secI = Math.floor(bar / BARS_PER_SECTION), sec = SECTIONS[secI], b8 = bar % BARS_PER_SECTION, b4 = b8 % 4;
    const ch = CH[sec.chords[b4]], tones = [...ch.tri, ...ch.tri.map(m => m + 12)];
    const k = intensity;

    if (sec.name === 'build') {
      if (i === 0 || (b8 >= 4 && i === 10)) kick(t, 0.8);
      if (i === 4 || i === 12) snare(t, 0.6);
      if (i % 2 === 0) hat(t, 0.05 + 0.04 * k);
      arp(tones[ARP[i]], t, 500 + 3500 * (b8 / 8) * (menu ? 0.6 : 1) + 1500 * k, 0.04);
      if (i === 0) reese(ch.root + 12, t, STEP * 15, 260, false);
      if (!menu && b8 === 6 && i === 0) riser(t, STEP * 32, 0.12);
      if (!menu && b8 === 7 && i >= 8 && i % 2 === 0) snare(t, 0.3 + (i - 8) * 0.06);
      return;
    }
    if (sec.name === 'break') {
      if (i === 0) kick(t); if (i === 8) snare(t, 0.9);
      if (i === 6 || i === 14) tom(t, i === 6 ? 140 : 100, 0.4);
      if (k > 0.4 && i % 4 === 2) hat(t, 0.05);
      stab([tones[ARP[i] % 3] - 12, tones[(ARP[i] + 1) % 3] - 12], t, 0.05);
      if (i === 0 && b8 % 2 === 0) braam(ch.root, t, 0.16);
      if (b8 === 0 && i === 0) { impact(t); crash(t, 0.12); }
      if (b8 === 7 && i === 0) riser(t, STEP * 16, 0.12);
      if (b8 === 7 && i >= 12) snare(t, 0.5);
      return;
    }
    // drops
    const B = sec.name === 'dropB';
    if (b8 === 0 && i === 0) { impact(t); crash(t, 0.16); braam(ch.root, t, 0.14); }
    if (b8 === 4 && i === 0) crash(t, 0.1);
    if (i === 0 || i === 10 || (b4 === 3 && i === 11)) kick(t);
    if (i === 4 || i === 12) snare(t);
    if (i === 7 || i === 15) snare(t, 0.18 + 0.15 * k);                        // ghost notes
    if (i % 2 === 0) hat(t, 0.07); else if (k > 0.35) hat(t, 0.035 + 0.03 * k);
    if (i === 14) hat(t, 0.06, true);
    for (const [st, semi, l] of BASS) if (st === i) reese(ch.root + 12 + semi, t, STEP * l, 380 + 500 * k + (B ? 300 : 0), B);
    arp(tones[ARP[i]] + (B ? 12 : 0), t, 1800 + 2500 * k, 0.028);
    if (B && (i === 2 || i === 6 || i === 10 || i === 14)) chordStab(ch.tri, t, 0.035);
    for (const [st, m, l] of HOOK[b4]) if (st === i) lead(m + (B && b8 >= 4 ? 12 : 0), t, STEP * l, 0.06);
    if (b8 === 7 && i >= 12) snare(t, 0.4 + (i - 12) * 0.12);                  // fill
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
