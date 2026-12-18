// Sound effects, all synthesized and randomised: blade swishes, layered hits with a punchy body thump,
// whooshes for movement. Hits briefly duck the music so they cut through.
export function createAudio() {
  let ctx = null, focusGate = null, away = false, master = null, sfxBus = null, musicBus = null, musicDuck = null, noise = null, windF = null, windG = null, lastNoInk = 0;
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
        // last stage before the speakers: fades everything out while the game is not focused
        focusGate = ctx.createGain(); focusGate.gain.value = away ? 0 : 1;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(focusGate).connect(ctx.destination);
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
  function sweep(ftype, f0, f1, dur, vol, q = 1, delay = 0, dirty = false, att = 0.35, keep = 0.35) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = R(0.8, 1.2); f.type = ftype; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    vol *= keep;   // noise layers sit well under the punch (the airy "ink" hiss was too loud)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.002, dur * att)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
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
    // short and sharp: a hard-edged cut, a bite of grit and a low whoomp of air behind it
    const hi = R(4000, 7500), lo = R(1200, 2200), dur = R(0.05, 0.08);
    sweep('bandpass', hi, lo, dur, vol * 2.2, R(1.5, 3), delay, false, 0.06, 0.6);
    sweep('bandpass', R(2500, 3500), R(1500, 2000), dur * 0.6, vol * 1.2, 2, delay, true, 0.05, 0.6);
    thump(R(85, 105), 50, 0.07, vol * 1.1, delay);
    click(vol * 0.9, R(3500, 5000), delay);
  }
  /** a short burst of steady-band noise (no pitch glide): the tearing, crunching part of a kill */
  function crunchBurst(f, dur, vol, delay = 0, q = 1.2) { sweep('bandpass', f, f * 0.92, dur, vol, q, delay, true, 0.04, 0.8); }
  /** wet splat: low noise opening upward, so it never sounds like a falling ping */
  function squelch(vol, delay = 0) { sweep('lowpass', R(350, 500), R(1600, 2400), R(0.1, 0.15), vol, 4, delay, true, 0.15, 0.7); }
  /** a heavy body hit: a tanh-crushed low saw burst under the sub */
  function gut(f, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + dur);
    lp.type = 'lowpass'; lp.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(grit()); o.start(t); o.stop(t + dur + 0.02);
  }
  /** the kill: every one is slice + crunch + sub boom + splat, in different shapes. No rings, no falling tones. */
  const KILLS = [
    () => { crunchBurst(R(1400, 1900), 0.06, 0.9); gut(R(70, 85), 0.09, 0.35); squelch(0.5, 0.02); },                          // clean cleave
    () => { crunchBurst(R(900, 1200), 0.09, 1.0, 0, 0.9); crunchBurst(R(2600, 3200), 0.04, 0.6, 0.012); squelch(0.55, 0.03); }, // bone crack
    () => { for (let i = 0; i < 2; i++) crunchBurst(R(1500, 2600), 0.04, 0.75, i * 0.035); gut(R(60, 75), 0.12, 0.4, 0.035); squelch(0.45, 0.05); }, // double cut
    () => { gut(R(55, 65), 0.16, 0.5); crunchBurst(R(700, 950), 0.1, 0.9, 0, 0.8); squelch(0.6, 0.015); },                     // gut punch
    () => { crunchBurst(R(2000, 2800), 0.05, 0.8); crunchBurst(R(1000, 1300), 0.07, 0.8, 0.02); gut(R(80, 95), 0.08, 0.3, 0.01); squelch(0.5, 0.04); }, // rip
  ];
  let lastHit = -1;
  function hit(big = 1) {
    let i; do { i = Math.floor(Math.random() * KILLS.length); } while (i === lastHit && KILLS.length > 1);
    lastHit = i;
    swish(0.22 * big);
    click(0.5, R(1800, 2600));                         // the instant of contact
    KILLS[i]();
    thump(R(85, 100), 32, 0.3, 0.75 * big);            // sub boom that you feel
    thump(R(150, 175), 70, 0.07, 0.4 * big, 0.002);     // tight punch on top of it
    duck(0.55, 0.3);
  }

  /** each weapon's own layer over the shared swing/kill sound. hit: it connected (kill or pierce) */
  const WEAPON_SFX = {
    steel: hit => { ring(R(2300, 2700), hit ? 0.22 : 0.12, hit ? 0.07 : 0.035); sweep('highpass', R(5000, 6500), R(3000, 3800), 0.05, 0.25, 2); },
    talon: hit => { for (let i = 0; i < 3; i++) crunchBurst(R(3200, 4200), 0.025, hit ? 0.5 : 0.3, i * 0.022, 3); },
    reaper: hit => { sweep('lowpass', R(250, 320), R(1100, 1400), 0.26, 0.45, 3, 0, false, 0.5, 0.4); if (hit) { ring(R(520, 600), 0.35, 0.1, 0.03); gut(R(50, 58), 0.18, 0.35, 0.02); } },
    hooked: hit => { sweep('bandpass', R(1200, 1500), R(4800, 5600), 0.07, 0.3, 4); click(0.35, R(3800, 4400), 0.04); if (hit) ring(R(3000, 3400), 0.08, 0.04, 0.03); },
    hum: hit => { tone('sawtooth', R(95, 110), R(150, 170), 0.22, hit ? 0.12 : 0.08, 0, 30, 8); tone('sine', R(190, 220), R(300, 340), 0.22, 0.1); if (hit) for (let i = 0; i < 4; i++) click(0.25, R(5000, 8000), i * 0.02); },
    needle: hit => { sweep('bandpass', R(6000, 7000), R(9000, 10500), 0.04, 0.3, 6); if (hit) ring(R(4200, 4800), 0.05, 0.05); },
    knuckle: hit => { thump(R(140, 170), 60, 0.08, hit ? 0.7 : 0.35); sweep('lowpass', R(1800, 2400), R(500, 700), 0.05, hit ? 0.5 : 0.25, 1, 0, true, 0.03, 0.8); },
  };

  const SFX = {
    jump: () => { thump(R(120, 140), 55, 0.12, 0.45); sweep('bandpass', R(500, 700), R(1800, 2400), 0.14, 0.16, 2); },
    grappleJump: () => { SFX.airJump(); sweep('bandpass', 2400, 600, 0.1, 0.12, 3); },
    airJump: () => { thump(R(170, 200), 80, 0.1, 0.4); click(0.15, 1800); sweep('bandpass', R(700, 900), R(3000, 4000), 0.18, 0.2, 3); },
    land: () => { thump(R(85, 100), 40, 0.12, 0.45); sweep('lowpass', 500, 100, 0.08, 0.15); },
    strike: () => { thump(R(100, 120), 60, 0.08, 0.3); sweep('bandpass', R(600, 900), R(2500, 3500), 0.12, 0.2, 2); },   // the lunge launching
    kill: () => hit(1),
    whiff: () => swish(0.2),
    deflectSwing: () => { swish(0.18); sweep('bandpass', R(900, 1200), R(3500, 4500), 0.08, 0.12, 3); },
    parry: () => { click(0.45, R(2800, 3400)); ring(R(1700, 2100), 0.25, 0.07); thump(150, 70, 0.06, 0.3); },
    dash: () => {
      sweep('bandpass', R(300, 450), R(4000, 6000), 0.2, 0.18, 2.5);
      sweep('lowpass', 200, 1400, 0.22, 0.15, 1, 0, true);
      thump(R(90, 110), 40, 0.22, 0.6); click(0.2, 1500); swish(0.12, 0.06); duck(0.25);
    },
    slam: () => { sweep('bandpass', 3000, 500, 0.3, 0.22, 3); sweep('lowpass', 300, 1200, 0.3, 0.12); },  // diving
    slamLand: () => {
      thump(120, 28, 0.55, 0.9); click(0.4, 900); duck(0.6, 0.4); sweep('lowpass', 2500, 80, 0.45, 0.6, 1, 0, true);
      sweep('highpass', 4000, 1500, 0.15, 0.2, 1, 0.02);
    },
    stomp: () => { thump(150, 45, 0.3, 0.8); click(0.35, 2200); ring(R(900, 1100), 0.35, 0.12); crunchBurst(R(700, 900), 0.12, 0.8, 0, 0.7); sweep('bandpass', 600, 3500, 0.18, 0.25, 2); },   // crack the shell, spring off
    breakWall: () => { SFX.breakFloor(); thump(110, 40, 0.25, 0.6); },
    breakFloor: () => { thump(140, 32, 0.5, 0.9); crunchBurst(R(380, 520), 0.35, 1.0, 0, 0.9); crunchBurst(R(900, 1300), 0.22, 0.7, 0.05, 0.7); sweep('bandpass', 3000, 400, 0.28, 0.45, 0.8, 0, true); sweep('highpass', 6000, 3000, 0.15, 0.15, 1, 0.04); duck(0.5); },
    grapple: () => { sweep('bandpass', 1200, 5000, 0.12, 0.18, 4); ring(R(2200, 2800), 0.18, 0.04); tone('square', 180, 120, 0.05, 0.05); },
    pierce: () => { click(0.4, 2600); thump(160, 38, 0.3, 0.75); crunchBurst(R(1100, 1400), 0.1, 1.0, 0, 0.8); duck(0.55); },
    // ---- inkstorm ----
    inkShot: () => { sweep('bandpass', R(2500, 3200), R(700, 900), 0.16, 0.35, 4); thump(R(140, 160), 70, 0.1, 0.4); },
    charge: () => { tone('sine', R(880, 920), R(1300, 1400), 0.12, 0.08); },
    levelUp: () => { for (const [i, f] of [[0, 523], [1, 659], [2, 784], [3, 1047]]) tone('triangle', f, f, 0.18, 0.12, i * 0.07); },
    chest: () => { for (const [i, f] of [[0, 392], [1, 523], [2, 659], [3, 784], [4, 1047]]) tone('square', f, f, 0.14, 0.06, i * 0.06); ring(2093, 0.6, 0.08, 0.3); },
    hurt: () => { thump(90, 40, 0.25, 0.9); crunchBurst(R(500, 700), 0.1, 0.8); duck(0.5, 0.3); },
    bruteSpawn: () => { thump(60, 30, 0.8, 0.9); sweep('lowpass', 120, 600, 0.8, 0.3, 3, 0, true, 0.5, 0.4); },
    hitBrute: () => { thump(R(90, 110), 50, 0.1, 0.6); click(0.4, R(1200, 1600)); },
    dashWait: () => { click(0.2, 600); },
    // ---- survival ----
    bounce: () => { thump(R(170, 200), 70, 0.14, 0.7); sweep('bandpass', R(500, 700), R(2600, 3200), 0.16, 0.3, 3); click(0.3, R(2600, 3000)); },   // springing off a head
    bounceBig: () => { thump(110, 40, 0.3, 0.9); sweep('bandpass', 300, 4200, 0.3, 0.4, 2); ring(R(700, 800), 0.4, 0.1); duck(0.4, 0.25); },
    hookSnap: () => { click(0.5, 3200); sweep('highpass', 4000, 1200, 0.12, 0.3, 4); tone('square', 900, 300, 0.08, 0.05); },
    hookWait: () => { click(0.25, 700); },
    spawn: () => { sweep('lowpass', 200, 900, 0.25, 0.08, 4, 0, true, 0.6, 0.3); },
    spit: () => { sweep('bandpass', 1800, 600, 0.12, 0.18, 5); tone('triangle', 520, 260, 0.1, 0.05); },
    caught: () => { crunchBurst(R(900, 1200), 0.12, 0.9); gut(60, 0.3, 0.5); },
    blocked: () => { click(0.3, 1200); thump(130, 60, 0.12, 0.4); ring(R(500, 650), 0.45, 0.08); sweep('bandpass', 2500, 1500, 0.06, 0.3, 3, 0, true); },
    death: () => { thump(200, 30, 0.9, 0.5); sweep('lowpass', 3000, 60, 0.9, 0.5, 2, 0, true); tone('sawtooth', 110, 55, 0.9, 0.08); },
    gateOpen: () => [0, 7, 12].forEach((m, i) => tone('sawtooth', 174.6 * Math.pow(2, m / 12), 174.6 * Math.pow(2, m / 12), 0.5, 0.05, i * 0.05)),
    finish: () => { [0, 3, 7, 12, 15].forEach((m, i) => tone('sawtooth', 349 * Math.pow(2, m / 12), 349 * Math.pow(2, m / 12), 0.35, 0.05, i * 0.06)); thump(120, 40, 0.5, 0.5); },
    rankUp: () => { thump(R(70, 80), 40, 0.18, 0.4); sweep('bandpass', 900, 5000, 0.16, 0.25, 2, 0, false, 0.5); [0, 12].forEach((m, i) => tone('square', 349 * Math.pow(2, m / 12), 349 * Math.pow(2, m / 12), 0.12, 0.035, i * 0.05)); },
    mantle: () => { thump(R(110, 130), 55, 0.1, 0.4); click(0.15, 1400); },
    bonus: () => { [0, 7, 12].forEach((m, i) => tone('triangle', 698 * Math.pow(2, m / 12), 698 * Math.pow(2, m / 12), 0.18, 0.06, 0.06 + i * 0.045)); },   // rising, never falling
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
      windG.gain.setTargetAtTime(0.018 * k * k, t, 0.2);
      windF.frequency.setTargetAtTime(300 + 700 * k, t, 0.2);
    },
    /** true: fade all sound out (window or tab not focused); false: fade back in */
    setAway(on) { away = !!on; if (!ctx) return; focusGate.gain.cancelScheduledValues(ctx.currentTime); focusGate.gain.setTargetAtTime(away ? 0 : 1, ctx.currentTime, away ? 0.05 : 0.12); },
    setVolumes(v) { vol.master = v.masterVolume; vol.sfx = v.sfxVolume; vol.music = v.musicVolume; applyVolumes(); },
    /** for checking in the console: play every effect, return the ones that throw */
    selfTest() { if (!ctx) return ['no audio yet']; const bad = []; for (const k of Object.keys(SFX)) { try { SFX[k](); } catch (e) { bad.push(`${k}: ${e.message}`); } }
      for (const k of Object.keys(WEAPON_SFX)) for (const h of [false, true]) { try { WEAPON_SFX[k](h); } catch (e) { bad.push(`weapon ${k}: ${e.message}`); } } return bad; },
    /** a weapon's own sound layer: kind from movesets.js; hit = it connected */
    weapon(kind, hit) { if (!ctx || ctx.state !== 'running' || !WEAPON_SFX[kind]) return; try { WEAPON_SFX[kind](hit); } catch { /* ignore */ } },
    play(name) { if (!ctx || ctx.state !== 'running' || !SFX[name]) return; try { SFX[name](); } catch { /* ignore */ } },
  };
}
