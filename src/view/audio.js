// Cartoon sound effects, all synthesized: slide whistles, boings, bonks, xylophone, a sad trombone.
export function createAudio() {
  let ctx = null, master = null, noise = null;

  function unlock() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.45;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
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
    env(g, t, 0.01, vol, dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(ftype, f0, f1, dur, vol = 0.2, q = 1, delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.004, vol, dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  /** a xylophone/wood-block note: bright triangle with a fast decay */
  const xylo = (f, delay = 0, vol = 0.22) => { tone('triangle', f, f, 0.22, vol, delay); tone('sine', f * 4, f * 4, 0.05, vol * 0.3, delay); };

  const SFX = {
    jump: () => tone('sine', 420, 980, 0.16, 0.12, 0, 0, 0, 'lin'),                         // slide whistle up
    airJump: () => tone('sine', 620, 1500, 0.2, 0.14, 0, 9, 18, 'lin'),
    land: () => hiss('lowpass', 420, 120, 0.07, 0.12),
    strike: () => hiss('bandpass', 1800, 4200, 0.09, 0.18, 2),                                // whoosh
    kill: () => { tone('sine', 900, 400, 0.07, 0.35); hiss('highpass', 3000, 2000, 0.03, 0.2); tone('sine', 220, 330, 0.28, 0.22, 0.04, 14, 40); }, // bonk + boing
    whiff: () => hiss('bandpass', 1200, 2600, 0.08, 0.08, 1.5),
    dash: () => { tone('sawtooth', 300, 1600, 0.14, 0.07); hiss('bandpass', 800, 5000, 0.16, 0.18, 3); }, // zip!
    slam: () => tone('sine', 1500, 300, 0.22, 0.13, 0, 0, 0, 'lin'),                          // slide whistle down
    slamLand: () => { tone('sine', 110, 40, 0.3, 0.5); hiss('lowpass', 1200, 90, 0.35, 0.4); xylo(196, 0.02, 0.12); },
    breakFloor: () => { hiss('bandpass', 2400, 500, 0.25, 0.35, 0.7); hiss('highpass', 5000, 3000, 0.12, 0.15, 1, 0.05); },
    grapple: () => tone('square', 160, 520, 0.28, 0.07, 0, 22, 30),                            // spring twang
    blocked: () => { xylo(330); tone('square', 140, 120, 0.12, 0.1); },
    death: () => [392, 370, 349, 294].forEach((f, i) => tone('sawtooth', f, f * (i === 3 ? 0.94 : 1), i === 3 ? 0.6 : 0.2, 0.1, i * 0.2, i === 3 ? 6 : 0, 8)), // wah-wah-wah-waaah
    gateOpen: () => [523, 659, 784, 1047].forEach((f, i) => xylo(f, i * 0.07)),
    finish: () => [523, 587, 659, 784, 880, 1047].forEach((f, i) => xylo(f, i * 0.06, 0.26)),
    noInk: () => tone('sawtooth', 160, 140, 0.12, 0.08, 0, 30, 20),                           // kazoo raspberry
  };

  return {
    unlock,
    play(name) { if (!ctx || ctx.state !== 'running' || !SFX[name]) return; try { SFX[name](); } catch { /* ignore */ } },
  };
}
