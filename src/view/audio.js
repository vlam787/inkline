// Every sound is synthesized: oscillator sweeps and filtered noise with short envelopes.
export function createAudio() {
  let ctx = null, master = null, noise = null;

  function unlock() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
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
  function tone(type, f0, f1, dur, vol = 0.2, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.005, vol, dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(ftype, f0, f1, dur, vol = 0.2, q = 1, delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.004, vol, dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
  }

  const SFX = {
    jump: () => tone('square', 260, 520, 0.09, 0.06),
    airJump: () => { tone('triangle', 420, 1000, 0.14, 0.14); hiss('bandpass', 1500, 4000, 0.12, 0.08, 2); },
    strike: () => { hiss('bandpass', 3000, 900, 0.1, 0.25, 1.5); tone('sawtooth', 220, 90, 0.08, 0.06); },
    kill: () => { hiss('lowpass', 1800, 200, 0.18, 0.45); tone('sine', 190, 50, 0.18, 0.4); tone('square', 880, 1320, 0.06, 0.05, 0.03); },
    whiff: () => hiss('highpass', 2500, 5000, 0.07, 0.08),
    dash: () => hiss('bandpass', 500, 3500, 0.2, 0.3, 3),
    slam: () => tone('sawtooth', 600, 120, 0.12, 0.08),
    slamLand: () => { tone('sine', 120, 35, 0.3, 0.5); hiss('lowpass', 900, 100, 0.3, 0.4); },
    breakFloor: () => hiss('bandpass', 1200, 300, 0.25, 0.35, 0.8),
    grapple: () => { tone('triangle', 300, 1300, 0.22, 0.12); hiss('bandpass', 2000, 800, 0.2, 0.1, 4); },
    blocked: () => { tone('square', 180, 160, 0.08, 0.12); tone('square', 120, 110, 0.1, 0.1, 0.06); },
    death: () => { tone('sawtooth', 420, 55, 0.5, 0.18); hiss('lowpass', 1500, 120, 0.4, 0.25); },
    gateOpen: () => [523, 659, 784].forEach((f, i) => tone('sine', f, f, 0.18, 0.18, i * 0.08)),
    finish: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.3, 0.2, i * 0.09)),
    noInk: () => { tone('square', 150, 140, 0.05, 0.08); tone('square', 150, 140, 0.05, 0.08, 0.08); },
    land: () => hiss('lowpass', 500, 120, 0.06, 0.1),
  };

  return {
    unlock,
    play(name) { if (!ctx || ctx.state !== 'running' || !SFX[name]) return; try { SFX[name](); } catch { /* ignore */ } },
  };
}
