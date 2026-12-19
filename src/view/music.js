// The live soundtrack engine. It plays one track from the library in ../tracks.js (tempo, chords, melodies,
// drum groove, bass patterns, lead sound) as a full arrangement of 8-bar sections: intro, builds, drops, a
// half-time break, grooves, a bridge, a final drop and a strip-down. After the first pass it loops back to
// the first drop (not the intro), and every pass re-rolls the fills, hats, bass patterns and melody
// ornaments so it never repeats exactly.
// Modes: 'menu' (the intro, filtered), 'play' (full song), 'pause' (muffled). setIntensity(0..1) opens
// the bass filter, adds 16th hats and pushes the lead brighter as the player speeds up. setTrack(id) switches.
import { TRACKS, chordsOf, trackById, kitOf as baseKit, voiceOf } from '../tracks.js';
import { LOOK } from '../theme.js';

// GRASSLINE plays every track on acoustic-sounding instruments instead: a soft round kick, brushes, a shaker,
// a plucked wooden bass, marimba and breathy flute for the tunes, a warm pad, strummed chords, no braam,
// wind instead of risers. Same songs, same tempo (so Cadence charts still fit), much less techno.
const ORG = LOOK.music === 'organic';
const kitOf = t => {
  const k = baseKit(t);
  // the forest swaps the electronic drums and bass for soft acoustic ones, but keeps what makes each song its own:
  // its pad (or none), its arpeggio pattern, its percussion, swing and echo, with gentler waves
  return ORG ? { ...k, kick: 'soft', bass: 'wood', pad: k.pad === 'drone' ? 'warm' : k.pad, snare: 'brush', hat: 'shaker',
    arpWave: k.arpWave === 'sawtooth' ? 'triangle' : k.arpWave === 'square' ? 'sine' : k.arpWave, perc: k.perc === 'none' ? 'none' : 'shaker',
    braam: false, space: Math.max(0.24, k.space), swing: Math.max(0.08, k.swing) } : k;
};

const LOOKAHEAD = 0.15, BARS = 8;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// bass patterns: [step, +semitones, length in 16ths (default 0.9)]
const BASS = {
  gallop: [[1, 0], [2, 0], [3, 12], [5, 0], [6, 0], [7, 0], [9, 0], [10, 0], [11, 12], [13, 0], [14, 0], [15, 7]],
  offbeat: [[2, 0], [6, 0], [10, 0], [14, 12]],
  rolling: [[1, 0], [3, 0], [5, 12], [7, 0], [9, 0], [11, 7], [13, 12], [15, 0]],
  stab: [[0, 0], [3, 0], [6, 12], [10, 0], [11, 0], [14, 7]],
  reese: [[0, 0, 5.5], [6, 0, 1.8], [8, 0, 5.5], [14, 7, 1.8]],   // long growling notes for drum & bass
};
const ARPS = {
  updown: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3],
  up: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 2, 3, 4, 5],
  octave: [0, 3, 0, 3, 1, 4, 1, 4, 2, 5, 2, 5, 1, 4, 0, 3],
};

function curve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
  return c;
}
// a small seeded random so each pass is different but each bar is stable within a pass
function hashRand(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export function createMusic(audio) {
  let lift = null, focus = 1;   // focus: how much louder than usual (Cadence, where the song is the game)
  let ctx = null, drums = null, synth = null, pump = null, verbIn = null, muffle = null, out = null, noise = null, drive = null, bassF = null, delayIn = null;
  let mode = 'off', intensity = 0, step = 0, nextT = 0, timer = 0, errors = 0, seed = Math.floor(Math.random() * 1e6);
  let T = TRACKS[0], K = kitOf(T), V = voiceOf(T, ORG), lastLeadF = 0, CHS = chordsOf(T), STEP = 60 / T.bpm / 4, echo = null, startAt = null;
  let ARP = ARPS.updown;

  audio.onReady((c, bus) => {
    ctx = c;
    out = ctx.createGain(); out.gain.value = 0;
    // the forest music's soft instruments come out about half as loud as the synths: lift them to match
    lift = ctx.createGain(); lift.gain.value = (ORG ? 2 : 1) * focus; out.connect(lift).connect(bus);
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.connect(out);
    const dsat = ctx.createWaveShaper(); dsat.curve = ORG ? null : curve(1.8); dsat.oversample = '2x';
    drums = ctx.createGain(); drums.gain.value = 0.9; drums.connect(dsat).connect(muffle);
    pump = ctx.createGain(); pump.connect(muffle);           // sidechained: ducks on every kick
    synth = ctx.createGain(); synth.connect(pump);
    drive = ctx.createWaveShaper(); drive.curve = ORG ? curve(1.1) : curve(5); drive.oversample = '2x';
    bassF = ctx.createBiquadFilter(); bassF.type = 'lowpass'; bassF.frequency.value = 500; bassF.Q.value = 6;
    const bassG = ctx.createGain(); bassG.gain.value = 0.32;
    drive.connect(bassF).connect(bassG).connect(pump);
    const len = ctx.sampleRate * 1.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    verbIn = ctx.createGain(); verbIn.gain.value = K.space; verbIn.connect(verb).connect(muffle);
    // a dotted-eighth echo for the leads
    const dl = ctx.createDelay(1); dl.delayTime.value = STEP * K.echo; echo = dl;
    const fb = ctx.createGain(); fb.gain.value = 0.32; const dlF = filt('lowpass', 2500);
    delayIn = ctx.createGain(); delayIn.gain.value = 0.22;
    delayIn.connect(dl); dl.connect(dlF).connect(fb).connect(dl); dlF.connect(pump);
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
    if (K.kick !== 'punch') { kickKit(t, v); return; }
    const o = osc('sine', 230, t, t + 0.45); o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.055); o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    o.connect(env(t, 0.001, 1.0 * v, 0.06, 0.3)).connect(drums);
    noiseSrc(t, t + 0.015).connect(filt('bandpass', 4500, 0.8)).connect(env(t, 0.0005, 0.5 * v, 0, 0.01)).connect(drums);
    pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.15, t); pump.gain.linearRampToValueAtTime(1, t + STEP * 3);
  }
  function duck(t) { pump.gain.cancelScheduledValues(t); pump.gain.setValueAtTime(0.15, t); pump.gain.linearRampToValueAtTime(1, t + STEP * 3); }
  function kickKit(t, v) {
    if (K.kick === 'soft') {        // a felt-beater kick drum: round, short, no click
      const o = osc('sine', 130, t, t + 0.3); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.08);
      o.connect(env(t, 0.003, 0.85 * v, 0.03, 0.2)).connect(drums);
      noiseSrc(t, t + 0.03).connect(filt('lowpass', 900)).connect(env(t, 0.001, 0.2 * v, 0, 0.025)).connect(drums);
    } else if (K.kick === 'boom') {        // a long, low 808: a slow pitch fall and a tail that rings under the bar
      const o = osc('sine', 150, t, t + 1.1); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); o.frequency.exponentialRampToValueAtTime(34, t + 0.9);
      const sat = ctx.createWaveShaper(); sat.curve = curve(2.5);
      o.connect(sat).connect(env(t, 0.002, 1.0 * v, 0.15, 0.8)).connect(drums);
      noiseSrc(t, t + 0.01).connect(filt('highpass', 2000)).connect(env(t, 0.0005, 0.35 * v, 0, 0.008)).connect(drums);
    } else if (K.kick === 'tight') { // short 909: quick pitch drop, little tail, a bright click
      const o = osc('sine', 300, t, t + 0.2); o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.03);
      o.connect(env(t, 0.001, 1.0 * v, 0.02, 0.13)).connect(drums);
      osc('triangle', 1800, t, t + 0.01).connect(env(t, 0.0005, 0.3 * v, 0, 0.006)).connect(drums);
    } else {                        // gabber: a pitched, overdriven kick that is half bass note
      const o = osc('sine', 400, t, t + 0.35); o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.06); o.frequency.exponentialRampToValueAtTime(52, t + 0.3);
      const sat = ctx.createWaveShaper(); sat.curve = curve(12);
      o.connect(sat).connect(filt('lowpass', 3200)).connect(env(t, 0.001, 0.75 * v, 0.1, 0.16)).connect(drums);
    }
    duck(t);
  }
  function backbeat(t, v) {
    if (K.snare === 'brush') {      // brushes on a snare: a soft swish with a woody knock under it
      const g = env(t, 0.012, 0.26 * v, 0.02, 0.16);
      noiseSrc(t, t + 0.25).connect(filt('bandpass', 2600, 0.7)).connect(g); g.connect(drums); g.connect(verbIn);
      const k = osc('triangle', 380, t, t + 0.08); k.frequency.exponentialRampToValueAtTime(300, t + 0.06); k.connect(env(t, 0.001, 0.22 * v, 0, 0.06)).connect(drums);
    } else if (K.snare === 'gated') {      // an 80s snare: noise into a big room, cut off hard
      const g = env(t, 0.001, 0.55 * v, 0.16, 0.02);
      noiseSrc(t, t + 0.25).connect(filt('bandpass', 1800, 0.6)).connect(g); g.connect(drums); g.connect(verbIn);
      const b = osc('triangle', 190, t, t + 0.12); b.frequency.exponentialRampToValueAtTime(140, t + 0.1); b.connect(env(t, 0.001, 0.45 * v, 0, 0.1)).connect(drums);
    } else {                        // metal: a struck sheet, two clangy partials and a short burst
      const g = env(t, 0.001, 0.3 * v, 0, 0.22);
      for (const f of [327, 541, 1123]) osc('square', f, t, t + 0.3).connect(filt('bandpass', f * 1.5, 6)).connect(g);
      g.connect(drums); g.connect(verbIn);
      noiseSrc(t, t + 0.12).connect(filt('highpass', 2500)).connect(env(t, 0.0005, 0.4 * v, 0, 0.08)).connect(drums);
    }
  }
  function clap(t, v = 1) {
    if (K.snare !== 'clap') { backbeat(t, v); return; }
    for (const [dt, a] of [[0, 0.55], [0.011, 0.45], [0.022, 0.6]]) {
      const g = env(t + dt, 0.0005, a * v, 0, dt === 0.022 ? 0.17 : 0.01);
      noiseSrc(t + dt, t + dt + 0.25).connect(filt('bandpass', 1300, 0.9)).connect(g); g.connect(drums); if (dt) g.connect(verbIn);
    }
    const b = osc('triangle', 210, t, t + 0.1); b.frequency.exponentialRampToValueAtTime(150, t + 0.07);
    b.connect(env(t, 0.001, 0.4 * v, 0, 0.07)).connect(drums);
  }
  function snare(t, v = 1) {   // a tighter snare for rolls and the broken beat
    if (ORG) { noiseSrc(t, t + 0.1).connect(filt('bandpass', 3000, 0.8)).connect(env(t, 0.006, 0.2 * v, 0, 0.07)).connect(drums); return; }
    noiseSrc(t, t + 0.15).connect(filt('bandpass', 2400, 0.8)).connect(env(t, 0.0005, 0.45 * v, 0, 0.1)).connect(drums);
    const b = osc('triangle', 240, t, t + 0.08); b.frequency.exponentialRampToValueAtTime(170, t + 0.05);
    b.connect(env(t, 0.001, 0.35 * v, 0, 0.05)).connect(drums);
  }
  function hat(t, v, open = false) {
    if (K.hat === 'shaker') {       // seeds in a gourd: a soft rounded hiss
      noiseSrc(t, t + (open ? 0.16 : 0.07)).connect(filt('bandpass', 5800, 1.2)).connect(env(t, 0.008, v * 0.7, 0, open ? 0.12 : 0.04)).connect(drums); return;
    }
    if (K.hat === 'metal') {        // ringing metal ticks instead of hiss
      const g = env(t, 0.0005, v * 0.8, 0, open ? 0.2 : 0.03);
      for (const f of [5200, 7350, 8900]) osc('square', f, t, t + (open ? 0.24 : 0.05)).connect(filt('highpass', 6500)).connect(g);
      g.connect(drums); return;
    }
    noiseSrc(t, t + (open ? 0.22 : 0.04)).connect(filt('highpass', 9000)).connect(env(t, 0.0005, v, 0, open ? 0.18 : 0.025)).connect(drums);
  }
  function ride(t, v) {
    if (ORG) v *= 0.45;
    const g = env(t, 0.001, v, 0, 0.3);
    for (const f of [3150, 4770, 6210]) osc('square', f, t, t + 0.32).connect(filt('highpass', 7000)).connect(g);
    g.connect(drums);
  }
  function perc(t, i) {
    if (K.perc === 'shaker') { if (i % 2 === 1) noiseSrc(t, t + 0.06).connect(filt('bandpass', 6500, 1.5)).connect(env(t, 0.01, i % 4 === 3 ? 0.05 : 0.025, 0, 0.04)).connect(drums); }
    else if (K.perc === 'cowbell') { if (i === 3 || i === 11 || i === 14) { const g = env(t, 0.001, 0.07, 0, 0.12); for (const f of [540, 800]) osc('square', f, t, t + 0.15).connect(filt('bandpass', f, 3)).connect(g); g.connect(drums); } }
  }
  function rim(t, v) { const o = osc('triangle', 1700, t, t + 0.03); o.connect(filt('bandpass', 1800, 4)).connect(env(t, 0.0005, v, 0, 0.02)).connect(drums); }
  function tom(t, f, v) {
    const o = osc('sine', f, t, t + 0.4); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.25);
    const g = env(t, 0.001, v, 0, 0.28); o.connect(g); g.connect(drums);
  }
  function crash(t, v) {
    if (ORG) { const g = env(t, 0.05, v * 0.4, 0, 1.0); noiseSrc(t, t + 1.2, true).connect(filt('bandpass', 4500, 0.6)).connect(g); g.connect(verbIn); g.connect(drums); return; }
    const g = env(t, 0.002, v, 0, 1.2); noiseSrc(t, t + 1.4, true).connect(filt('highpass', 6000)).connect(g); g.connect(drums); g.connect(verbIn);
  }
  function impact(t) {
    if (ORG) { tom(t, 90, 0.7); return; }   // a big low drum, not a sub drop
    const o = osc('sine', 90, t, t + 1.6); o.frequency.exponentialRampToValueAtTime(26, t + 1.4);
    o.connect(env(t, 0.003, 1.0, 0.05, 1.3)).connect(drums);
    noiseSrc(t, t + 0.6).connect(filt('lowpass', 700)).connect(env(t, 0.001, 0.5, 0, 0.5)).connect(drums);
  }
  function riser(t, dur, v) {
    if (ORG) {   // wind picking up through the trees
      const f = filt('lowpass', 400, 0.8); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2200, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.6, t + dur * 0.9); g.gain.linearRampToValueAtTime(0, t + dur + 0.2);
      noiseSrc(t, t + dur + 0.25, true).connect(f).connect(g).connect(verbIn); return;
    }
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
    if (K.bass !== 'saw') { bassKit(m, t, dur); return; }
    for (const d of [-9, 9]) osc('sawtooth', mtof(m), t, t + dur + 0.02, d).connect(env(t, 0.002, 0.5, Math.max(0, dur - 0.03), 0.02)).connect(drive);
    osc('sine', mtof(m - 12), t, t + dur + 0.02).connect(env(t, 0.002, 0.42, Math.max(0, dur - 0.03), 0.02)).connect(pump);
  }
  function bassKit(m, t, dur) {
    if (K.bass === 'wood') {        // a plucked upright bass: a thumpy attack that dies away, never droning
      const f = filt('lowpass', 650, 1.4), g = env(t, 0.004, 0.55, 0, Math.min(0.5, dur + 0.15));
      osc('triangle', mtof(m), t, t + dur + 0.3).connect(f); osc('sine', mtof(m - 12), t, t + dur + 0.3).connect(f);
      f.connect(g); g.connect(pump);
    } else if (K.bass === 'reese') {       // wide detuned saws, a slow filter sweep: the drum & bass growl
      const f = filt('lowpass', 400 + 900 * intensity, 3); f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900 + 900 * intensity, t + dur * 0.6);
      const g = env(t, 0.01, 0.3, Math.max(0, dur - 0.04), 0.04);
      for (const d of [-22, -8, 8, 22]) osc('sawtooth', mtof(m - 12), t, t + dur + 0.05, d).connect(f);
      f.connect(g); g.connect(pump);
      osc('sine', mtof(m - 24), t, t + dur + 0.02).connect(env(t, 0.004, 0.4, Math.max(0, dur - 0.03), 0.02)).connect(pump);
    } else if (K.bass === 'sub') {  // an 808 sub that slides up into the note
      const o = osc('sine', mtof(m - 13), t, t + dur + 0.08); o.frequency.exponentialRampToValueAtTime(mtof(m - 12), t + 0.06);
      const sat = ctx.createWaveShaper(); sat.curve = curve(1.6);
      o.connect(sat).connect(env(t, 0.003, 0.6, Math.max(0, dur - 0.03), 0.06)).connect(pump);
    } else if (K.bass === 'acid') { // a 303-style line: one saw through a resonant filter that snaps open
      const f = filt('lowpass', 200, 16), top = 700 + 1800 * intensity;
      f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(top, t + 0.02); f.frequency.exponentialRampToValueAtTime(220, t + Math.max(0.06, dur));
      osc('sawtooth', mtof(m), t, t + dur + 0.03).connect(f);
      f.connect(env(t, 0.002, 0.34, Math.max(0, dur - 0.02), 0.02)).connect(pump);
    } else {                        // square: a warm, round synthwave bass
      const f = filt('lowpass', 700 + 500 * intensity, 1.2);
      osc('square', mtof(m), t, t + dur + 0.03).connect(f); osc('triangle', mtof(m - 12), t, t + dur + 0.03).connect(f);
      f.connect(env(t, 0.003, 0.34, Math.max(0, dur - 0.03), 0.03)).connect(pump);
    }
  }
  function drone(m, t, dur, v) {
    if (K.pad === 'none') return;
    if (K.pad === 'warm') {         // a soft organ-and-strings bed: sines and triangles, slow in, slow out
      const f = filt('lowpass', 1300, 0.6), g = env(t, 1.2, v * 1.1, Math.max(0, dur - 2), 0.8);
      for (const [mm, type, d] of [[m, 'triangle', -5], [m + 7, 'sine', 4], [m + 12, 'triangle', 0], [m + 16, 'sine', -3]]) osc(type, mtof(mm), t, t + dur + 0.2, d).connect(f);
      f.connect(g); g.connect(synth); g.connect(verbIn); return;
    }
    if (K.pad === 'choir') {        // breathy vowels: sines with a slow vibrato through a formant
      const f = filt('bandpass', 900, 2.5), g = env(t, 0.8, v * 1.3, Math.max(0, dur - 1.4), 0.6);
      for (const [mm, d] of [[m, -6], [m + 7, 5], [m + 12, 0]]) { const o = osc('triangle', mtof(mm), t, t + dur + 0.1, d); const lfo = osc('sine', 5, t, t + dur + 0.1), lg = ctx.createGain(); lg.gain.value = 6; lfo.connect(lg).connect(o.detune); o.connect(f); }
      f.connect(g); g.connect(synth); g.connect(verbIn); return;
    }
    if (K.pad === 'strings') {      // slow, lush, chorused: the night-drive pad
      const f = filt('lowpass', 1800, 0.7), g = env(t, 1.0, v * 1.1, Math.max(0, dur - 1.6), 0.6);
      for (const [mm, d] of [[m, -14], [m, 14], [m + 7, -7], [m + 12, 9], [m + 16, 0]]) osc('sawtooth', mtof(mm), t, t + dur + 0.1, d).connect(f);
      f.connect(g); g.connect(synth); g.connect(verbIn); return;
    }
    const f = filt('lowpass', 700, 1), g = env(t, 0.4, v, Math.max(0, dur - 0.8), 0.4);
    for (const d of [-12, 0, 12]) osc('sawtooth', mtof(m), t, t + dur + 0.1, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function lead(m, t, dur, v, oct, echo = false) {
    const send = (g, wet = true) => { g.connect(synth); if (wet) g.connect(verbIn); if (echo) g.connect(delayIn); };
    // ---- the forest's other voices ----
    if (ORG && V === 'kalimba') {   // a thumb piano: a sine and a bright, out-of-tune overtone that dies at once
      const g = env(t, 0.002, v * 1.3, 0, 0.7 + Math.min(0.5, dur));
      osc('sine', mtof(m + 12), t, t + 1.4).connect(g);
      osc('sine', mtof(m + 12) * 5.4, t, t + 0.12).connect(env(t, 0.001, v * 0.3, 0, 0.08)).connect(synth);
      send(g); return;
    }
    if (ORG && V === 'guitar') {    // a nylon string: a plucked triangle and saw, the brightness falling away
      const f = filt('lowpass', 3000, 1.2), g = env(t, 0.002, v * 1.1, 0, 0.35 + Math.min(0.6, dur));
      f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.4);
      osc('triangle', mtof(m), t, t + 1.2).connect(f); osc('sawtooth', mtof(m), t, t + 1.2, 4).connect(filt('lowpass', 1800, 0.7)).connect(f);
      f.connect(g); send(g); return;
    }
    if (ORG && V === 'ocarina') {   // a clay whistle: a pure sine an octave up, soft in, a little wobble
      const g = env(t, 0.03, v * 0.95, Math.max(0, dur - 0.06), 0.1), o = osc('sine', mtof(m + 12), t, t + dur + 0.2);
      const lfo = osc('sine', 4.6, t, t + dur + 0.2), lg = ctx.createGain(); lg.gain.value = 5; lfo.connect(lg).connect(o.detune);
      o.connect(g); osc('sine', mtof(m + 24), t, t + dur + 0.2).connect(env(t, 0.03, v * 0.08, Math.max(0, dur - 0.06), 0.1)).connect(g);
      send(g); return;
    }
    if (ORG && V === 'harp') {      // a harp: a long-ringing triangle with a soft octave
      const g = env(t, 0.003, v * 1.1, 0, 1.1);
      osc('triangle', mtof(m), t, t + 1.4).connect(g); osc('sine', mtof(m + 12), t, t + 1.4).connect(env(t, 0.003, v * 0.25, 0, 0.6)).connect(g);
      send(g); return;
    }
    // ---- the synth voices beyond saw, pluck and acid ----
    if (!ORG && V === 'bell') {     // glassy FM bells, ringing on
      const f0 = mtof(m + 12), car = osc('sine', f0, t, t + dur + 0.9), mod = osc('sine', f0 * 3.5, t, t + dur + 0.9), mg = ctx.createGain();
      mg.gain.setValueAtTime(f0 * 2.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.5); mod.connect(mg).connect(car.frequency);
      const g = env(t, 0.002, v * 1.2, 0, 0.6 + Math.min(0.6, dur)); car.connect(g); send(g); return;
    }
    if (!ORG && V === 'brass') {    // a synth horn: two saws swelling open, with a late vibrato
      const f = filt('lowpass', 500, 1.5), g = env(t, 0.05, v * 1.05, Math.max(0, dur - 0.08), 0.12);
      f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2200 + 1200 * intensity, t + 0.12);
      for (const d of [-9, 9]) { const o = osc('sawtooth', mtof(m), t, t + dur + 0.2, d); const lfo = osc('sine', 5.5, t, t + dur + 0.2), lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(8, t + Math.min(0.4, dur)); lfo.connect(lg).connect(o.detune); o.connect(f); }
      f.connect(g); send(g); return;
    }
    if (!ORG && V === 'chip') {     // an 8-bit square, dry and bouncy, with a quick trill on held notes
      const g = env(t, 0.001, v * 0.7, Math.max(0, dur - 0.02), 0.03), o = osc('square', mtof(m + 12), t, t + dur + 0.05);
      if (dur > 0.25) { const lfo = osc('square', 14, t + 0.12, t + dur + 0.05), lg = ctx.createGain(); lg.gain.value = 40; lfo.connect(lg).connect(o.detune); }
      o.connect(g); send(g, false); return;
    }
    if (!ORG && V === 'organ') {    // drawbars: stacked sines with a gentle tremolo
      const g = env(t, 0.006, v * 0.6, Math.max(0, dur - 0.03), 0.06), trem = ctx.createGain(); trem.gain.value = 0.85;
      const lfo = osc('sine', 6.2, t, t + dur + 0.1), lg = ctx.createGain(); lg.gain.value = 0.15; lfo.connect(lg).connect(trem.gain);
      for (const [h, a] of [[1, 1], [2, 0.6], [3, 0.4], [4, 0.25], [8, 0.1]]) osc('sine', mtof(m) * h, t, t + dur + 0.1).connect(env(t, 0.006, a, Math.max(0, dur - 0.03), 0.06)).connect(trem);
      trem.connect(g); send(g); return;
    }
    if (!ORG && V === 'glide') {    // a smooth lead that slides from the last note into the next
      const f1 = mtof(m), o = osc('triangle', lastLeadF || f1, t, t + dur + 0.15), o2 = osc('sine', (lastLeadF || f1) * 2, t, t + dur + 0.15);
      o.frequency.exponentialRampToValueAtTime(f1, t + 0.06); o2.frequency.exponentialRampToValueAtTime(f1 * 2, t + 0.06); lastLeadF = f1;
      const g = env(t, 0.01, v * 1.1, Math.max(0, dur - 0.04), 0.1); o.connect(g); o2.connect(env(t, 0.01, v * 0.3, Math.max(0, dur - 0.04), 0.1)).connect(g);
      send(g); return;
    }
    if (ORG) {
      if (dur < 0.3) {   // marimba: a struck wooden bar, the bright overtone gone almost at once
        const g = env(t, 0.002, v * 1.2, 0, 0.45);
        osc('sine', mtof(m), t, t + 0.6).connect(g);
        osc('sine', mtof(m) * 4, t, t + 0.08).connect(env(t, 0.001, v * 0.35, 0, 0.05)).connect(synth);
        if (oct) osc('sine', mtof(m - 12), t, t + 0.6).connect(g);
        g.connect(synth); g.connect(verbIn); if (echo) g.connect(delayIn); return;
      }
      // a wooden flute: a breathy sine with a slow vibrato that comes in late
      const g = env(t, 0.05, v * 0.9, Math.max(0, dur - 0.1), 0.12), o = osc('sine', mtof(m + 12), t, t + dur + 0.2);
      const lfo = osc('sine', 5.2, t, t + dur + 0.2), lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(9, t + Math.min(0.5, dur)); lfo.connect(lg).connect(o.detune);
      o.connect(g); noiseSrc(t, t + dur + 0.1).connect(filt('bandpass', mtof(m + 12) * 2, 6)).connect(env(t, 0.03, v * 0.12, Math.max(0, dur - 0.1), 0.1)).connect(g);
      g.connect(synth); g.connect(verbIn); if (echo) g.connect(delayIn); return;
    }
    if (V === 'pluck') {   // short, bright, glassy: a fast filter snap over two detuned squares
      const top = 3200 + 2400 * intensity, f = filt('lowpass', top, 4), g = env(t, 0.002, v * 1.1, 0, Math.min(0.35, dur * 0.9 + 0.05));
      f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(700, t + Math.min(0.3, dur + 0.05));
      for (const d of [-6, 6]) osc('square', mtof(m), t, t + dur + 0.4, d).connect(f);
      osc('triangle', mtof(m + 12), t, t + dur + 0.4).connect(f);
      f.connect(g); g.connect(synth); g.connect(verbIn); g.connect(delayIn);
      return;
    }
    if (V === 'acid') {    // one saw through a screaming resonant filter that squelches on every note
      const peak = 1400 + 3200 * intensity, f = filt('lowpass', 300, 14), g = env(t, 0.003, v * 0.9, Math.max(0, dur - 0.04), 0.05);
      f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(peak, t + 0.03); f.frequency.exponentialRampToValueAtTime(380, t + Math.max(0.08, dur));
      osc('sawtooth', mtof(m - 12), t, t + dur + 0.1).connect(f);
      if (oct) osc('square', mtof(m - 24), t, t + dur + 0.1).connect(f);
      f.connect(g); g.connect(synth); if (echo) g.connect(delayIn);
      return;
    }
    const top = 1800 + 1400 * intensity, f = filt('lowpass', top, 2.5), g = env(t, 0.004, v, Math.max(0, dur - 0.04), 0.06);
    f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(top, t + 0.05);
    for (const [type, d] of [['square', -7], ['sawtooth', 7]]) osc(type, mtof(m), t, t + dur + 0.1, d).connect(f);
    if (oct) osc('sawtooth', mtof(m - 12), t, t + dur + 0.1, 3).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn); if (echo) g.connect(delayIn);
  }
  function bell(m, t, v) {   // a cold, glassy answer voice (FM)
    const car = osc('sine', mtof(m), t, t + 0.5), mod = osc('sine', mtof(m) * 3.5, t, t + 0.5), mg = ctx.createGain();
    mg.gain.setValueAtTime(mtof(m) * 2.5, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.3); mod.connect(mg).connect(car.frequency);
    const g = env(t, 0.002, v, 0, 0.4); car.connect(g); g.connect(synth); g.connect(delayIn);
  }
  function pulse(m, t, v) {
    if (ORG) { const g = env(t, 0.002, v * 0.8, 0, 0.12); osc('triangle', mtof(m), t, t + 0.15).connect(g); g.connect(synth); return; }
    const f = filt('lowpass', 2500, 4), g = env(t, 0.002, v, 0.01, 0.06);
    f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.08);
    osc('sawtooth', mtof(m), t, t + 0.1).connect(f); f.connect(g).connect(synth);
  }
  function arp(m, t, v, cutoff) {
    if (K.arp === 'none') return;
    const f = filt('lowpass', cutoff, 5), g = env(t, 0.002, v, 0.02, 0.05);
    osc(K.arpWave, mtof(m), t, t + 0.1, 4).connect(f); f.connect(g); g.connect(synth); g.connect(delayIn);
  }
  function chordStab(notes, t, v) {   // dark detuned chord hit
    if (ORG) {   // a strummed guitar-ish chord: each string a little after the last
      notes.forEach((m, i) => { const tt = t + i * 0.018, g = env(tt, 0.002, v * 0.7, 0, 0.5); osc('triangle', mtof(m), tt, tt + 0.6).connect(filt('lowpass', 2400, 0.8)).connect(g); g.connect(synth); g.connect(verbIn); });
      return;
    }
    const f = filt('lowpass', 1600 + 1000 * intensity, 1.5), g = env(t, 0.003, v, 0.04, 0.12);
    for (const m of notes) for (const d of [-12, 12]) osc('sawtooth', mtof(m), t, t + 0.25, d).connect(f);
    f.connect(g); g.connect(synth); g.connect(verbIn);
  }
  function braam(root, t, v) {
    if (!K.braam) return;
    const f = filt('lowpass', 150, 2); f.frequency.setValueAtTime(150, t); f.frequency.exponentialRampToValueAtTime(1100, t + 0.25); f.frequency.exponentialRampToValueAtTime(220, t + 1.4);
    const g = env(t, 0.02, v, 0.7, 0.6);
    for (const [m, d] of [[root + 12, -10], [root + 12, 10], [root + 19, 0], [root + 24, -5]]) osc('sawtooth', mtof(m), t, t + 1.6, d).connect(f);
    f.connect(g); g.connect(drums); g.connect(verbIn);
  }

  // ---------- fills: one is chosen per section end, re-rolled every pass ----------
  const FILLS = [
    (i, t) => { if (i >= 8) clap(t, 0.3 + (i - 8) * 0.08); },                                                // clap roll
    (i, t) => { if (i >= 8 && i % 2 === 0) tom(t, 160 - (i - 8) * 12, 0.5); if (i === 15) snare(t, 0.8); },  // tom cascade
    (i, t) => { if (i >= 12) snare(t, 0.4 + (i - 12) * 0.15); if (i === 8 || i === 10) kick(t, 0.8); },     // stutter
    (i, t) => { if (i === 8) kick(t); if (i === 12) reverseCrash(t, STEP * 4, 0.14); },                     // drop-out with a reverse crash
    (i, t) => { if (i >= 8) snare(t, 0.2 + (i - 8) * 0.07); if (i >= 12) snare(t + STEP / 2, 0.3 + (i - 12) * 0.1); }, // 32nd roll
  ];

  // ---------- sequencer ----------
  function schedule(s, t) {
    const menu = mode !== 'play';
    const SONG = T.song, LOOP_FROM = T.loopFrom, totalBars = SONG.length * BARS, loopBars = totalBars - LOOP_FROM * BARS;
    let barAbs = Math.floor(s / 16), pass = 0;
    if (menu) barAbs = barAbs % BARS;
    else if (barAbs >= totalBars) { pass = 1 + Math.floor((barAbs - totalBars) / loopBars); barAbs = LOOP_FROM * BARS + (barAbs - totalBars) % loopBars; }
    const i = s % 16, secI = Math.floor(barAbs / BARS), sec = SONG[secI], b8 = barAbs % BARS, b4 = b8 % 4;
    const ch = CHS[T.prog[sec.prog][b4]], k = intensity, name = sec.name;
    const MOTIF = T.motif, MOTIF2 = T.motif2, BRIDGE_MEL = T.bridge;
    const rnd = salt => hashRand(seed + pass * 7919 + secI * 131 + b8, salt);
    const fill = FILLS[Math.floor(hashRand(seed + pass * 31 + secI, 99) * FILLS.length)];
    const lastBar = b8 === BARS - 1;
    const tones = [...ch.tri, ...ch.tri.map(m => m + 12)];
    if (i === 0) {
      const open = { intro: 350, build: 300 + b8 * 120, strip: 900 - b8 * 80, bridge: 500 }[name] ?? 380 + 1400 * k + (name.startsWith('final') || name === 'dropB' ? 400 : 0);
      bassF.frequency.setTargetAtTime(menu ? 350 : open, t, 0.05);
    }

    // a variety of hat feels per pass
    const hatStyle = Math.floor(hashRand(seed + pass, secI) * 3);
    const hats = (v) => {
      if (hatStyle === 0) { if (i % 4 === 2) hat(t, v * 1.2); else if (i % 2 === 1 && k > 0.3) hat(t, 0.03 + 0.04 * k); }
      else if (hatStyle === 1) { if (i % 2 === 0) hat(t, v * (i % 4 === 2 ? 1.1 : 0.5)); }
      else { if (i % 4 === 2) hat(t, v); if (i % 8 === 7) hat(t, v * 0.8, true); if (i % 2 === 1 && k > 0.5) hat(t, 0.03); }
    };

    if (name === 'intro') {
      if (i % 4 === 0 && (b8 >= 2 || i === 0)) kick(t, 0.85);
      if (b8 >= 4 && (i === 4 || i === 12)) clap(t, 0.55);
      if (i % 4 === 2) hat(t, 0.06 + 0.03 * k);
      if (b8 >= 2) for (const [st, semi] of BASS.gallop) if (st === i && (st % 2 || b8 >= 4)) bass(ch.root + 12 + semi, t, STEP * 0.9);
      if (b8 === 0 && i === 0) drone(ch.root + 24, t, STEP * 32, 0.05);
      if (i % 2 === 1) pulse(ch.tri[(i >> 1) % 3] - 12, t, 0.03);
      if (menu) return;
      if (lastBar) fill(i, t);
      return;
    }
    if (name === 'build') {
      // tension: kick and bass return bar by bar, snare roll doubles up, riser and arp opening
      if (i % 4 === 0 && b8 >= 2) kick(t, 0.8 + b8 * 0.025);
      if (b8 < 4 ? i % 8 === 4 : b8 < 6 ? i % 4 === 0 : i % 2 === 0) snare(t, 0.2 + b8 * 0.05);
      if (b8 === 7 && i % 2 === 1) snare(t, 0.5);
      arp(tones[ARP[i] % tones.length] + 12, t, 0.02 + b8 * 0.003, 600 + b8 * 400 + k * 1000);
      for (const [st, semi] of BASS.offbeat) if (st === i && b8 >= 4) bass(ch.root + 12 + semi, t, STEP * 1.5);
      if (b8 === 4 && i === 0) riser(t, STEP * 64, 0.15);
      if (b8 === 0 && i === 0) drone(ch.root + 24, t, STEP * 64, 0.04);
      if (b8 === 7 && i === 12) reverseCrash(t, STEP * 4, 0.14);
      return;
    }
    if (name === 'break') {
      if (i === 0 || (b8 % 2 === 1 && i === 10)) kick(t, 0.95);
      if (i === 8) clap(t, 1);
      if (i % 4 === 2) hat(t, 0.04 + 0.03 * k);
      if (i === 0) drone(ch.root + 24, t, STEP * 16, 0.06);
      if (i === 0 && b8 % 2 === 0) braam(ch.root, t, 0.2);
      if (b8 === 0 && i === 0) impact(t);
      if (b8 >= 4 && (i === 6 || i === 14)) tom(t, i === 6 ? 120 : 85, 0.45);
      if (b8 >= 4) for (const [st, m, l] of MOTIF[b4]) if (st === i) lead(m - 12, t, STEP * l, 0.035, false, true);
      if (b8 < 4) for (const [st, m] of MOTIF2[b4]) if (st === i && rnd(st) < 0.7) bell(m + 12, t, 0.03);
      return;
    }
    if (name === 'bridge') {
      // new progression, no kick for 4 bars, bells and arp over a drone, then the kick creeps back
      if (b8 >= 4 && i % 4 === 0) kick(t, 0.75);
      if (b8 >= 6 && (i === 4 || i === 12)) clap(t, 0.5);
      if (i % 4 === 2) rim(t, 0.12);
      if (i === 0) drone(ch.root + 24, t, STEP * 16, 0.06);
      arp(tones[ARP[i] % tones.length], t, 0.022, 900 + 1200 * k);
      for (const [st, m, l] of BRIDGE_MEL[b4]) if (st === i) lead(m - 12, t, STEP * l, 0.035, false, true);
      if (b8 === 0 && i === 0) { impact(t); braam(ch.root, t, 0.15); }
      if (lastBar) fill(i, t);
      return;
    }
    if (name === 'strip') {
      // strip-down back into the loop: kick and bass with the filter closing, bells answering
      if (i % 4 === 0) kick(t, 0.9);
      if (b8 < 4 && (i === 4 || i === 12)) clap(t, 0.6);
      hats(0.08);
      for (const [st, semi] of BASS.gallop) if (st === i) bass(ch.root + 12 + semi, t, STEP * 0.9);
      if (b8 >= 4) for (const [st, m] of MOTIF2[b4]) if (st === i) bell(m + 12, t, 0.03);
      if (b8 === 6 && i === 0) riser(t, STEP * 32, 0.12);
      if (lastBar) FILLS[0](i, t);
      return;
    }

    // drops and grooves
    const B = name === 'dropB', F = name.startsWith('final'), G = name.startsWith('groove'), A2 = name === 'dropA2' || name === 'final2';
    if (b8 === 0 && i === 0) { impact(t); crash(t, 0.16); braam(ch.root, t, 0.16); }
    if (b8 === 4 && i === 0) crash(t, 0.1);
    if (G) {
      // broken beat: syncopated kick, snare on 2 and 4 with ghosts, ride
      if (i === 0 || i === 6 || i === 10 || (b4 === 3 && i === 14)) kick(t);
      if (i === 4 || i === 12) snare(t, 1); else if ((i === 7 || i === 15) && rnd(i) < 0.6) snare(t, 0.18);
      if (i % 4 === 2) ride(t, 0.035);
      if (i % 2 === 1) hat(t, 0.04);
    } else if (T.groove === 'dnb') {
      // two-step: kick on 1 and the 'and' of 3, snare on 2 and 4, busy hats and ghost snares
      if (i === 0 || i === 10 || (b4 % 2 === 1 && i === 7 && rnd(70) < 0.7)) kick(t);
      if (i === 4 || i === 12) { snare(t, 1); clap(t, 0.5); } else if ((i === 3 || i === 14) && rnd(80 + i) < 0.5) snare(t, 0.15);
      if (i % 2 === 0) hat(t, i % 4 === 2 ? 0.1 : 0.05); else if (k > 0.4) hat(t, 0.03);
      if (F && i % 4 === 2) ride(t, 0.03);
    } else if (T.groove === 'halftime') {
      // heavy half-time: one big backbeat per bar, kicks that drag, toms and a braam every other bar
      if (i === 0 || (i === 6 && b4 % 2 === 1) || (i === 11 && rnd(90) < 0.6)) kick(t, 1);
      if (i === 8) { clap(t, 1); snare(t, 0.8); }
      if (i % 4 === 2) hat(t, 0.07 + 0.04 * k); if (i === 14 && b4 === 3) hat(t, 0.08, true);
      if (i === 0 && b4 % 2 === 0 && (B || F)) braam(ch.root, t, 0.11);
      if (b4 === 3 && (i === 12 || i === 14)) tom(t, i === 12 ? 130 : 95, 0.4);
    } else if (T.groove === 'hard') {
      // driving: four on the floor plus pushed off-beat kicks, claps on 2 and 4, open hats between
      if (i % 4 === 0 || (i === 14) || (b4 % 2 === 1 && i === 10)) kick(t, i % 4 === 0 ? 1 : 0.75);
      if (i === 4 || i === 12) { clap(t); snare(t, 0.5); }
      if (i % 4 === 2) hat(t, 0.1, true); else if (i % 2 === 1) hat(t, 0.05);
      if (F && i % 2 === 0) ride(t, 0.02);
    } else {
      if (i % 4 === 0) kick(t);
      if (b4 === 3 && i === 14) kick(t, 0.7);
      if (i === 4 || i === 12) clap(t);
      hats(0.1);
      if (F && i % 4 === 2) ride(t, 0.025);
    }
    // bass: each section and pass picks a pattern
    const pats = G ? T.bass.groove : A2 ? T.bass.alt : T.bass.drop;
    const pat = BASS[pats[Math.floor(hashRand(seed + pass * 17, secI) * pats.length)]];
    for (const [st, semi, l] of pat) if (st === i) bass(ch.root + 12 + semi, t, STEP * (l || 0.9));
    // harmony
    if (i % 2 === 1 && (B || F || b8 >= 4)) pulse(ch.tri[(i >> 1) % 3], t, 0.025);
    if ((B || F) && (i === 2 || i === 10) && rnd(50 + i) < 0.8) chordStab(ch.tri.map(m => m - 12), t, 0.03);
    if (G || F) arp(tones[ARP[i] % tones.length] + 12, t, 0.014, 1500 + 1500 * k);
    // melodies: the motif, the answer, or both; ornaments vary per pass
    const up = (B && b8 >= 4) || (F && b8 >= 4) ? 12 : 0;
    const playMotif = !G && (B || F || A2 || b8 >= 4);
    if (playMotif) for (const [st, m, l] of MOTIF[b4]) if (st === i) {
      const orn = rnd(st + 200) < 0.25 && l >= 3;     // sometimes split a long note into two
      lead(m + up, t, STEP * (orn ? l / 2 : l), 0.05, B || F, F);
      if (orn) lead(m + up + (rnd(st) < 0.5 ? 3 : -2), t + STEP * l / 2, STEP * l / 2, 0.045, B || F);
    }
    if (G || A2 || F) for (const [st, m, l] of MOTIF2[b4]) if (st === i) {
      if (G) lead(m, t, STEP * l, 0.045, false, true);
      else bell(m + 12, t, 0.028);
    }
    perc(t, i);
    if (lastBar) fill(i, t);
  }

  function tick() {
    if (!ctx || ctx.state !== 'running' || mode === 'off') return;
    const now = ctx.currentTime;
    if (nextT < now) nextT = now + 0.05;
    while (nextT < now + LOOKAHEAD) {
      if (step === 0) startAt = nextT;   // when the song's first beat sounds: Cadence keeps time from it
      try { schedule(step, nextT + (step % 2 ? K.swing * STEP : 0)); } catch (e) { errors++; if (errors < 3) console.warn('music:', e); }
      step++; nextT += STEP;
    }
  }

  return {
    setMode(m) {
      if (m === mode) return;
      // starting a level restarts the track from the top; leaving pause carries on
      if (m === 'play' && mode !== 'pause') { step = 0; startAt = null; seed = Math.floor(Math.random() * 1e6); if (ctx) nextT = ctx.currentTime + 0.05; }
      if (m === 'menu' && mode !== 'menu') step = 0;
      mode = m; applyMode();
    },
    /** k: how much louder than usual the music plays (1 = as usual) */
    setFocus(k) { focus = k; if (lift && ctx) lift.gain.setTargetAtTime((ORG ? 2 : 1) * k, ctx.currentTime, 0.2); },
    setIntensity(k) { intensity = Math.max(0, Math.min(1, k)); },
    /** switch tracks; it starts from the top the next time play or menu begins (or now, if forced) */
    setTrack(id, restart = false) {
      const t = trackById(id);
      if (!t || t === T) return;
      T = t; K = kitOf(T); V = voiceOf(T, ORG); ARP = ARPS[K.arp] || ARPS.updown; CHS = chordsOf(T); STEP = 60 / T.bpm / 4;
      if (echo && ctx) echo.delayTime.setValueAtTime(STEP * K.echo, ctx.currentTime);
      if (verbIn && ctx) verbIn.gain.setTargetAtTime(K.space, ctx.currentTime, 0.1);
      if (restart) { step = 0; startAt = null; seed = Math.floor(Math.random() * 1e6); if (ctx) nextT = ctx.currentTime + 0.05; }
    },
    get track() { return T; },
    /** seconds into the song, by the audio clock (negative just before it starts); null with no sound running */
    songTime() { if (!ctx || ctx.state !== 'running' || startAt === null) return null; return ctx.currentTime - startAt - (ctx.outputLatency || ctx.baseLatency || 0); },
    stop() { clearInterval(timer); },
    /** for checking in the console: is the track running? `jump(bar)` skips to a bar to audition a section */
    debug: () => {
      const total = T.song.length * BARS, loop = total - T.loopFrom * BARS; let bar = Math.floor(step / 16);
      if (bar >= total) bar = T.loopFrom * BARS + (bar - total) % loop;
      return { state: ctx?.state ?? 'none', track: T.id, mode, step, errors, bar, section: T.song[Math.floor(bar / BARS)].name };
    },
    jump(bar) { step = bar * 16; },
    /** for tests: run the sequencer up to the context's current time */
    _tick: () => tick(),
  };
}
