// Sound effects, all synthesized and randomised: blade swishes, layered hits with a punchy body thump,
// whooshes for movement. Hits briefly duck the music so they cut through.
export function createAudio() {
  let ctx = null, master = null, sfxBus = null, musicBus = null, musicDuck = null, noise = null, windF = null, windG = null, lastNoInk = 0;
  const vol = { master: 0.8, sfx: 0.9, music: 0.7 };
  const listeners = [];
  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(vol.master * 0.9, t, 0.03);
    sfxBus.gain.setTargetAtTime(vol.sfx * 0.95, t, 0.03);
    musicBus.gain.setTargetAtTime(vol.music * 0.55, t, 0.03);
  }

  function unlock() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
        // effects through their own fast compressor: loud and punchy without clipping
        const sfxComp = ctx.createDynamicsCompressor();
        sfxComp.threshold.value = -16; sfxComp.knee.value = 4; sfxComp.ratio.value = 6; sfxComp.attack.value = 0.002; sfxComp.release.value = 0.12;
        const sfxMake = ctx.createGain(); sfxMake.gain.value = 1.5;
        sfxBus = ctx.createGain(); sfxBus.connect(sfxComp).connect(sfxMake).connect(master);
        musicDuck = ctx.createGain(); musicDuck.connect(master);
        musicBus = ctx.createGain(); musicBus.connect(musicDuck);
        applyVolumes();
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // wind: looped noise through a band-pass, louder and brighter the faster you look
        const ws = ctx.createBufferSource(); ws.buffer = noise; ws.loop = true;
        windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = 0.7; windF.frequency.value = 400;
        windG = ctx.createGain(); windG.gain.value = 0;
        ws.connect(windF).connect(windG).connect(sfxBus); ws.start();
        for (const fn of listeners) fn(ctx, musicBus);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { ctx = null; }
  }

  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  /** an oscillator gliding f0→f1, with optional vibrato (Hz, depth in Hz) */
  function tone(type, f0, f1, dur, vol = 0.2, delay = 0, vib = 0, vibDepth = 0, curve = 'exp') {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    else o.frequency.linearRampToValueAtTime(f1, t + dur);
    if (vib) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = vib; lg.gain.value = vibDepth; lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    env(g, t, 0.01, vol, dur); o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(ftype, f0, f1, dur, vol = 0.2, q = 1, delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.004, vol, dur); s.connect(f).connect(g).connect(sfxBus); s.start(t); s.stop(t + dur + 0.02);
  }
  /** a xylophone/wood-block note: bright triangle with a fast decay */
  const xylo = (f, delay = 0, vol = 0.22) => { tone('triangle', f, f, 0.22, vol, delay); tone('sine', f * 4, f * 4, 0.05, vol * 0.3, delay); };

  const R = (lo, hi) => lo + Math.random() * (hi - lo);
  let crunch = null;
  /** a distorted send for hits, made once */
  function grit() {
    if (crunch) return crunch;
    const ws = ctx.createWaveShaper(), n = 512, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 6); }
    ws.curve = c; const g = ctx.createGain(); g.gain.value = 0.35; ws.connect(g).connect(sfxBus);
    return (crunch = ws);
  }
  /** noise through a moving filter, into the sfx bus or the grit */
  function sweep(ftype, f0, f1, dur, vol, q = 1, delay = 0, dirty = false) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = R(0.8, 1.2); f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    vol *= 0.5;   // noise layers sit under the punch
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dirty ? grit() : sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** a metallic ring: a few inharmonic partials decaying at different rates */
  function ring(f, dur, vol, delay = 0) {
    for (const [m, v] of [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.93, 0.14]]) if (f * m < 16000) tone('sine', f * m, f * m * R(0.98, 1.0), dur / Math.sqrt(m), vol * v, delay);
  }
  /** a body thump: a fast pitch drop with a hard attack, like a kick drum */
  function thump(f0, f1, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0 * 1.8, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.012);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 1.6, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.02);
  }
  /** a tight transient click at the front of a hit */
  function click(vol = 0.4, f = 3000, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.02);
  }
  /** pull the music down for a moment so a hit cuts through */
  function duck(amount = 0.45, rel = 0.25) {
    const t = ctx.currentTime; musicDuck.gain.cancelScheduledValues(t);
    musicDuck.gain.setValueAtTime(1 - amount, t); musicDuck.gain.setTargetAtTime(1, t + 0.03, rel / 3);
  }

  /** the blade cutting air: a fast band-pass sweep, sometimes rising, sometimes falling */
  function swish(vol = 0.22, delay = 0) {
    const hi = R(3500, 7000), lo = R(900, 1800), dur = R(0.09, 0.15);
    if (Math.random() < 0.5) sweep('bandpass', lo, hi, dur, vol, R(2, 5), delay); else sweep('bandpass', hi, lo, dur, vol, R(2, 5), delay);
    sweep('highpass', 6000, 9000, dur * 0.7, vol * 0.3, 1, delay);
  }
  /** the cut landing: one of several layered hit sounds, pitched randomly */
  const HITS = [
    () => { ring(R(1800, 2600), 0.35, 0.05, 0.01); sweep('lowpass', 2500, 300, 0.09, 0.35, 1, 0, true); },                   // ringing blade
    () => { sweep('bandpass', 2000, 400, 0.12, 0.45, 1.2, 0, true); thump(160, 50, 0.16, 0.45); },                            // heavy chop
    () => { for (let i = 0; i < 3; i++) sweep('bandpass', R(2500, 4500), R(600, 1200), 0.05, 0.25, 3, i * 0.028); thump(130, 60, 0.1, 0.3); }, // triple slice
    () => { thump(110, 38, 0.32, 0.6); sweep('lowpass', 1600, 200, 0.12, 0.3, 2, 0, true); ring(R(150, 190), 0.4, 0.06); }, // deep impact
    () => { ring(R(900, 1300), 0.5, 0.06); sweep('bandpass', 5000, 1500, 0.08, 0.3, 4, 0, true); thump(200, 70, 0.08, 0.3); }, // steel on steel
  ];
  let lastHit = -1;
  function hit(big = 1) {
    let i; do { i = Math.floor(Math.random() * HITS.length); } while (i === lastHit && HITS.length > 1);
    lastHit = i; swish(0.18 * big); HITS[i]();
    click(0.35, R(2200, 3600)); thump(R(140, 180), 45, 0.18, 0.55 * big); duck(0.5);
  }

  const SFX = {
    jump: () => { thump(R(120, 140), 55, 0.12, 0.45); sweep('bandpass', R(500, 700), R(1800, 2400), 0.14, 0.16, 2); },
    airJump: () => { thump(R(170, 200), 80, 0.1, 0.4); click(0.15, 1800); sweep('bandpass', R(700, 900), R(3000, 4000), 0.18, 0.2, 3); },
    land: () => { thump(R(85, 100), 40, 0.12, 0.45); sweep('lowpass', 500, 100, 0.08, 0.15); },
    strike: () => { thump(R(100, 120), 60, 0.08, 0.3); sweep('bandpass', R(600, 900), R(2500, 3500), 0.12, 0.2, 2); },   // the lunge launching
    kill: () => hit(1),
    whiff: () => swish(0.16),
    dash: () => {
      sweep('bandpass', R(300, 450), R(4000, 6000), 0.2, 0.3, 2.5);
      sweep('lowpass', 200, 1400, 0.22, 0.25, 1, 0, true);
      thump(R(90, 110), 40, 0.22, 0.6); click(0.2, 1500); swish(0.12, 0.06); duck(0.25);
    },
    slam: () => { sweep('bandpass', 3000, 500, 0.3, 0.22, 3); sweep('lowpass', 300, 1200, 0.3, 0.12); },  // diving
    slamLand: () => {
      thump(120, 28, 0.55, 0.9); click(0.4, 900); duck(0.6, 0.4); sweep('lowpass', 2500, 80, 0.45, 0.6, 1, 0, true);
      sweep('highpass', 4000, 1500, 0.15, 0.2, 1, 0.02); ring(R(300, 380), 0.6, 0.04, 0.02);
    },
    breakFloor: () => { sweep('bandpass', 3000, 400, 0.28, 0.45, 0.8, 0, true); sweep('highpass', 6000, 3000, 0.15, 0.15, 1, 0.04); },
    grapple: () => { sweep('bandpass', 1200, 5000, 0.12, 0.18, 4); ring(R(2200, 2800), 0.18, 0.04); tone('square', 180, 120, 0.05, 0.05); },
    pierce: () => { click(0.4, 2600); thump(160, 38, 0.3, 0.75); ring(R(600, 800), 0.6, 0.08); sweep('bandpass', 5000, 700, 0.2, 0.3, 1.2, 0, true); duck(0.55); },
    blocked: () => { click(0.3, 1200); thump(130, 60, 0.12, 0.4); ring(R(500, 650), 0.45, 0.08); sweep('bandpass', 2500, 1500, 0.06, 0.3, 3, 0, true); },
    death: () => { thump(200, 30, 0.9, 0.5); sweep('lowpass', 3000, 60, 0.9, 0.5, 2, 0, true); tone('sawtooth', 110, 55, 0.9, 0.08); },
    gateOpen: () => [0, 7, 12].forEach((m, i) => tone('sawtooth', 174.6 * Math.pow(2, m / 12), 174.6 * Math.pow(2, m / 12), 0.5, 0.05, i * 0.05)),
    finish: () => { [0, 3, 7, 12, 15].forEach((m, i) => tone('sawtooth', 349 * Math.pow(2, m / 12), 349 * Math.pow(2, m / 12), 0.35, 0.05, i * 0.06)); thump(120, 40, 0.5, 0.5); },
    noInk: () => {   // a soft dry tick, at most a few times a second
      if (ctx.currentTime - lastNoInk < 0.35) return; lastNoInk = ctx.currentTime;
      tone('triangle', 300, 220, 0.05, 0.05);
    },
  };

  return {
    unlock,
    /** fn(ctx, musicBus) runs once the audio context exists */
    onReady(fn) { if (ctx) fn(ctx, musicBus); else listeners.push(fn); },
    /** k 0..1: how fast it feels */
    setWind(k) {
      if (!windG) return;
      const t = ctx.currentTime;
      windG.gain.setTargetAtTime(0.05 * k * k, t, 0.2);
      windF.frequency.setTargetAtTime(300 + 700 * k, t, 0.2);
    },
    setVolumes(v) { vol.master = v.masterVolume; vol.sfx = v.sfxVolume; vol.music = v.musicVolume; applyVolumes(); },
    /** for checking in the console: play every effect, return the ones that throw */
    selfTest() { if (!ctx) return ['no audio yet']; const bad = []; for (const k of Object.keys(SFX)) { try { SFX[k](); } catch (e) { bad.push(`${k}: ${e.message}`); } } return bad; },
    play(name) { if (!ctx || ctx.state !== 'running' || !SFX[name]) return; try { SFX[name](); } catch { /* ignore */ } },
  };
}
