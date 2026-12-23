import { LOOK } from '../theme.js';
// Sound effects, all synthesized and randomised: blade swishes, layered hits with a punchy body thump,
// whooshes for movement. Hits briefly duck the music so they cut through.
/** the tournament room's sounds (every menu action has one) */
export const ROOM_SFX = ['uiTap', 'uiBack', 'roomJoin', 'roomLeave', 'voteCast', 'voteRandom', 'reelTick', 'reelLock', 'countBeep', 'countGo', 'cardReveal', 'podium', 'cheer', 'lockIn', 'finishUp'];
export function createAudio() {
  let lastErr = null, ctx = null, focusGate = null, away = false, master = null, sfxBus = null, musicBus = null, musicDuck = null, noise = null, windF = null, windG = null, lastNoInk = 0;
  const vol = { master: 0.8, sfx: 0.9, music: 0.7 };
  let sfxScale = 1, sfxMake = null;   // Cadence turns the effects down so the song comes through
  const SFX_MAKE = LOOK.sfx === 'grass' ? 2.1 : 1.8;   // leaves and twigs are softer than ink: lifted to match
  const listeners = [];
  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(vol.master * 0.9, t, 0.03);
    sfxBus.gain.setTargetAtTime(vol.sfx * 0.95, t, 0.03);
    sfxMake.gain.setTargetAtTime(SFX_MAKE * sfxScale, t, 0.05);   // after the compressor, so turning down really turns down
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
        sfxMake = ctx.createGain(); sfxMake.gain.value = SFX_MAKE * sfxScale;
        // body and bite: a low shelf for weight, a presence lift so hits cut, into the compressor
        const lowS = ctx.createBiquadFilter(); lowS.type = 'lowshelf'; lowS.frequency.value = 110; lowS.gain.value = 4;
        const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 0.9; pres.gain.value = 3;
        sfxBus = ctx.createGain(); sfxBus.connect(lowS).connect(pres).connect(sfxComp).connect(sfxMake).connect(master);
        // a short room, so sounds happen somewhere instead of in your head: a stereo impulse of decaying noise
        const len = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const x = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 3.2) * (i < 90 ? i / 90 : 1); } }
        const verb = ctx.createConvolver(); verb.buffer = ir;
        const verbHp = ctx.createBiquadFilter(); verbHp.type = 'highpass'; verbHp.frequency.value = 260;
        const verbG = ctx.createGain(); verbG.gain.value = 0.2;
        pres.connect(verbHp).connect(verb).connect(verbG).connect(sfxMake);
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
    click(0.5, R(1800, 2600));                         // the instant of contact (the weapon brings its own swoosh)
    KILLS[i]();
    thump(R(85, 100), 32, 0.3, 0.75 * big);            // sub boom that you feel
    thump(R(150, 175), 70, 0.07, 0.4 * big, 0.002);     // tight punch on top of it
    for (let k = 0; k < 6; k++) crunchBurst(R(1800, 4200), R(0.012, 0.025), R(0.15, 0.35), R(0.07, 0.3), 3);   // bits of ink and debris landing after
    duck(0.55, 0.3);
  }

  /** air cut by something moving fast: band-passed noise that rises to a peak and falls away, loudest mid-swing */
  function swoosh(f0, f1, f2, dur, vol, q = 1.2, delay = 0, dirty = false) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = R(0.9, 1.1); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.45); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dirty ? grit() : sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  /** a beam of light swung: detuned saws and a sub through a filter that opens as the pitch bends up and back */
  function beam(f0, f1, f2, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.45); lp.frequency.exponentialRampToValueAtTime(800, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [type, m] of [['sawtooth', 1], ['sawtooth', 1.012], ['square', 0.5], ['sine', 2]]) {
      const o = ctx.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0 * m, t); o.frequency.exponentialRampToValueAtTime(f1 * m, t + dur * 0.45); o.frequency.exponentialRampToValueAtTime(f2 * m, t + dur);
      o.connect(lp); o.start(t); o.stop(t + dur + 0.02);
    }
    lp.connect(g).connect(sfxBus);
  }
  /** energy spitting: a scatter of tiny clicks, a hiss and a mains buzz */
  function crackle(dur, vol, delay = 0) {
    for (let i = 0; i < 12; i++) click(vol * R(0.5, 1), R(2500, 9000), delay + R(0, dur));
    sweep('highpass', 7000, 3500, dur, vol * 3, 1, delay, true, 0.1, 0.6);
    tone('square', 120, 118, dur, vol * 0.25, delay);
  }

  /** each weapon's own sound: its swing (and on a hit, what it does as it connects) */
  const WEAPON_SFX = {
    // blade: a clean airy whoosh with a thin high edge over it; a hit rings the steel
    steel: hit => { swoosh(R(600, 800), R(2200, 2800), R(800, 1000), 0.2, 0.55, 1.3); swoosh(R(3000, 3600), R(6500, 8000), R(3500, 4200), 0.15, 0.16, 2.2, 0.01); if (hit) ring(R(2400, 2800), 0.16, 0.05, 0.02); },
    // claws: three quick slashes one after another, and a rake of scratches on a hit
    talon: hit => { for (let i = 0; i < 3; i++) swoosh(R(1400, 1800), R(4200, 5200), R(2000, 2400), 0.085, 0.32, 2, i * 0.032); if (hit) for (let i = 0; i < 3; i++) crunchBurst(R(3000, 4000), 0.03, 0.45, 0.02 + i * 0.025, 3); },
    // scythe: a deep, slow reaping whoom
    reaper: hit => { swoosh(R(220, 280), R(850, 1000), R(260, 320), 0.34, 0.75, 0.9); swoosh(R(1500, 1800), R(3200, 3800), R(1400, 1700), 0.3, 0.16, 1.5, 0.02); if (hit) { ring(R(520, 600), 0.35, 0.08, 0.03); gut(R(50, 58), 0.18, 0.35, 0.02); } },
    // karambit: a short whip of a cut
    hooked: hit => { swoosh(R(1500, 1900), R(5500, 6500), R(2600, 3000), 0.1, 0.42, 2.6); click(0.2, R(4000, 4600), 0.05); if (hit) ring(R(3000, 3400), 0.08, 0.04, 0.03); },
    // light blade: a humming beam that bends up in pitch as it swings, and spits when it connects
    hum: hit => { beam(R(85, 95), R(140, 160), R(80, 90), 0.3, hit ? 0.16 : 0.12); swoosh(R(300, 400), R(1200, 1500), R(350, 450), 0.26, 0.2, 1.2); if (hit) crackle(0.18, 0.2, 0.02); },
    // kunai: a thin, fast zip
    needle: hit => { swoosh(R(3500, 4200), R(9000, 10500), R(5500, 6500), 0.075, 0.34, 3.5); if (hit) ring(R(4200, 4800), 0.05, 0.05); },
    // fists: a low whump of air, and a meaty punch on a hit
    // mace: a heavy, low whoom; a hit is a dull iron clang with a thud under it
    mace: hit => { swoosh(R(160, 210), R(600, 750), R(200, 260), 0.3, 0.8, 0.8); swoosh(R(900, 1100), R(2000, 2400), R(900, 1100), 0.26, 0.14, 1.4, 0.02); if (hit) { thump(R(90, 110), 40, 0.16, 0.9); ring(R(380, 440), 0.25, 0.07, 0.01); crunchBurst(R(700, 900), 0.06, 0.4, 0.01, 1); } },
    // bat: a round, hollow swish; a hit is the crack of wood
    bat: hit => { swoosh(R(320, 400), R(1300, 1600), R(380, 460), 0.22, 0.6, 1.0); if (hit) { click(0.6, R(1800, 2200)); ring(R(650, 750), 0.12, 0.12, 0.003); thump(R(170, 200), 90, 0.06, 0.5); } },
    knuckle: hit => { swoosh(R(350, 450), R(1100, 1400), R(450, 550), 0.11, 0.45, 1.1); if (hit) { thump(R(130, 160), 55, 0.1, 0.8); crunchBurst(R(600, 800), 0.05, 0.6, 0.005, 0.9); } },
  };

  const SFX = {
    jump: () => { thump(R(120, 140), 55, 0.12, 0.45); sweep('bandpass', R(500, 700), R(1800, 2400), 0.14, 0.16, 2); },
    grappleJump: () => { SFX.airJump(); sweep('bandpass', 2400, 600, 0.1, 0.12, 3); },
    airJump: () => { thump(R(170, 200), 80, 0.1, 0.4); click(0.15, 1800); sweep('bandpass', R(700, 900), R(3000, 4000), 0.18, 0.2, 3); },
    land: () => { thump(R(85, 100), 40, 0.12, 0.45); sweep('lowpass', 500, 100, 0.08, 0.15); },
    strike: () => { thump(R(100, 120), 60, 0.08, 0.3); sweep('bandpass', R(600, 900), R(2500, 3500), 0.12, 0.2, 2); },   // the lunge launching
    kill: () => hit(1),
    whiff: () => {},   // the weapon's own swoosh is the whole sound of a miss
    deflectSwing: () => { sweep('bandpass', R(900, 1200), R(3500, 4500), 0.08, 0.12, 3); },
    // ---- inspect ----
    inspectWhoosh: () => swoosh(500, 1600, 600, 0.22, 0.25, 1.2),
    spinWhoosh: () => swoosh(900, 2600, 1100, 0.14, 0.22, 1.6),
    shing: () => { swoosh(4000, 9000, 6000, 0.25, 0.12, 3); ring(R(2600, 3000), 0.5, 0.05); ring(R(3900, 4300), 0.35, 0.03, 0.04); },
    clang: () => { click(0.35, 2000); ring(R(1100, 1300), 0.6, 0.09); ring(R(1700, 1900), 0.4, 0.05, 0.005); thump(160, 80, 0.06, 0.3); },
    snikt: () => { click(0.4, 3500); swoosh(2500, 7500, 5000, 0.09, 0.3, 3); ring(R(3300, 3700), 0.3, 0.06, 0.03); },
    clawsIn: () => { swoosh(6000, 2500, 1500, 0.1, 0.22, 3); click(0.25, 1800, 0.08); },
    scrape: () => { sweep('bandpass', R(3000, 3500), R(5000, 6000), 0.22, 0.9, 4, 0, true, 0.3, 0.6); ring(R(3800, 4200), 0.2, 0.03, 0.05); },
    catch: () => { click(0.3, 1600); thump(180, 90, 0.05, 0.3); },
    beamSpin: () => beam(80, 170, 85, 0.35, 0.13),
    beamHum: () => beam(90, 100, 90, 0.6, 0.1),
    beamClash: () => { crackle(0.3, 0.25); beam(110, 90, 100, 0.4, 0.14); click(0.4, 2500); duck(0.3); },
    beamCrackle: () => crackle(0.35, 0.18),
    thud: () => { thump(R(80, 95), 35, 0.25, 0.9); crunchBurst(R(500, 650), 0.05, 0.35, 0.01, 1); },
    heavyClang: () => { thump(R(100, 120), 45, 0.14, 0.7); ring(R(420, 480), 0.5, 0.1); ring(R(690, 740), 0.35, 0.06, 0.004); click(0.4, 1600); },
    woodTap: () => { click(0.35, R(1300, 1500)); ring(R(600, 680), 0.08, 0.06); },
    woodKnock: () => { click(0.55, R(1700, 1900)); ring(R(700, 760), 0.14, 0.1); thump(R(180, 200), 100, 0.05, 0.4); },
    crack: () => { click(0.35, R(1100, 1400)); click(0.25, R(800, 1000), 0.025); },
    fistBump: () => { thump(R(150, 170), 70, 0.08, 0.6); sweep('lowpass', 2000, 500, 0.05, 0.3, 1, 0, true, 0.05, 0.8); },
    fistBumpBig: () => { thump(120, 45, 0.18, 0.9); sweep('lowpass', 2500, 400, 0.08, 0.5, 1, 0, true, 0.05, 0.8); duck(0.3); },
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
    // ---- tournament rooms: every menu action has its own sound ----
    uiTap: () => { click(0.22, R(2300, 2600)); ring(R(1300, 1400), 0.05, 0.03); },
    uiBack: () => { click(0.2, R(1500, 1700)); tone('sine', 700, 480, 0.08, 0.05); },
    roomJoin: () => { tone('triangle', 523, 523, 0.12, 0.09); tone('triangle', 784, 784, 0.18, 0.09, 0.08); },
    roomLeave: () => { tone('triangle', 659, 659, 0.12, 0.08); tone('triangle', 440, 440, 0.2, 0.07, 0.08); },
    voteCast: () => { thump(R(200, 220), 110, 0.06, 0.3); click(0.3, 2000); ring(R(950, 1050), 0.12, 0.05); },
    voteRandom: () => { for (let i = 0; i < 5; i++) click(0.18, R(1800, 3200), i * 0.035); ring(R(1500, 1600), 0.2, 0.05, 0.18); },
    reelTick: () => { click(0.28, R(1450, 1650)); ring(R(880, 940), 0.025, 0.035); },
    reelLock: () => { thump(150, 60, 0.18, 0.7); click(0.5, 2400); ring(988, 0.5, 0.08); ring(1319, 0.6, 0.06, 0.05); },
    countBeep: () => tone('square', 660, 660, 0.12, 0.07),
    countGo: () => { tone('square', 990, 990, 0.3, 0.08); ring(1980, 0.4, 0.04); },
    cardReveal: () => { swoosh(600, 2400, 900, 0.22, 0.18, 1.2); click(0.25, 2200, 0.15); },
    podium: () => { for (const [i, f] of [[0, 392], [1, 523], [2, 659], [3, 784]]) tone('triangle', f, f, 0.24, 0.1, i * 0.11); ring(1568, 0.8, 0.06, 0.44); },
    cheer: () => { for (let i = 0; i < 14; i++) click(R(0.1, 0.25), R(1200, 4000), i * R(0.02, 0.06)); sweep('bandpass', 800, 2400, 0.7, 0.12, 1.5); },
    lockIn: () => { thump(170, 80, 0.1, 0.5); click(0.4, 2800); ring(1175, 0.3, 0.07); ring(1760, 0.35, 0.05, 0.06); },
    finishUp: () => { for (const [i, f] of [[0, 880], [1, 880], [2, 1175]]) tone('square', f, f, 0.1, 0.07, i * 0.16); },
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
    // Cadence: a crisp tick for a hit, softer for a Good, a dull thud for a miss, a crunch for a wall
    // a hit lands like a drum: a kick with a short bass under it, so you hear yourself playing along
    cadHit: () => { thump(R(150, 160), 48, 0.17, 0.95); tone('sine', 62, 55, 0.2, 0.32); click(0.35, R(3000, 3400)); },
    cadGood: () => { thump(R(135, 145), 50, 0.13, 0.65); tone('sine', 62, 55, 0.14, 0.2); click(0.25, R(2200, 2500)); },
    cadSlam: () => { duck(0.4, 0.2); thump(115, 30, 0.34, 1.15); tone('sawtooth', 55, 41, 0.26, 0.14); tone('sine', 55, 41, 0.3, 0.4); crunchBurst(R(500, 700), 0.06, 0.35); },
    cadMiss: () => { thump(R(90, 110), 60, 0.08, 0.3); },
    cadBump: () => { crunchBurst(R(700, 900), 0.1, 0.7); thump(80, 40, 0.2, 0.6); },
    tileCrack: () => { crackle(0.6, 0.22); thump(R(70, 90), 40, 0.3, 0.35); sweep('lowpass', 900, 200, 0.5, 0.12, 2, 0, true); },   // a floor tile giving way
    surge: () => { sweep('bandpass', 180, 1600, 0.7, 0.3, 3); tone('sawtooth', 110, 55, 0.6, 0.06); ring(R(300, 340), 0.6, 0.05); },     // an event, or "keep moving"
    spawn: () => { sweep('lowpass', 200, 900, 0.25, 0.08, 4, 0, true, 0.6, 0.3); },
    spit: () => { sweep('bandpass', 1800, 600, 0.12, 0.18, 5); tone('triangle', 520, 260, 0.1, 0.05); },
    caught: () => { crunchBurst(R(900, 1200), 0.12, 0.9); gut(60, 0.3, 0.5); },
    drum: () => { thump(R(90, 100), 38, 0.22, 0.5); hiss('lowpass', 900, 200, 0.18, 0.06, 1); },   // a drummer's beat: a ring is coming
    lockOn: () => { tone('square', 1320, 1320, 0.07, 0.05); tone('square', 1760, 1760, 0.07, 0.05, 0.09); },   // a watcher has you: Slam
    bolt: () => { sweep('highpass', 5000, 1400, 0.16, 0.2, 2, 0, true); thump(220, 90, 0.08, 0.25); },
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
    step: () => {},   // footsteps: only the themes with ground worth hearing have them (below)
    bird: () => {},
    city: () => {},
  };

  // ---- the theme's own ground: GRASSLINE swaps the wet ink for leaves, twigs and soil; Concrete Jungle for grit ----
  /** leaves: a quick scatter of tiny dry noise bursts */
  function rustle(vol, dur = 0.18, delay = 0, f = 4200) {
    const n = Math.max(3, Math.round(dur * 40));
    for (let i = 0; i < n; i++) sweep('bandpass', R(f * 0.7, f * 1.3), R(f * 0.5, f), R(0.015, 0.035), vol * R(0.4, 1), R(1.5, 3), delay + (i / n) * dur * R(0.8, 1.1), false, 0.05, 0.4);
  }
  const twig = (vol, delay = 0) => { click(vol, R(1500, 2300), delay); click(vol * 0.6, R(900, 1300), delay + R(0.01, 0.025)); };
  if (LOOK.sfx === 'grass') {
    Object.assign(SFX, {
      step: () => { rustle(0.09, 0.07, 0, R(3000, 4600)); thump(R(95, 115), 60, 0.05, 0.12); },
      jump: () => { thump(R(110, 130), 60, 0.1, 0.32); rustle(0.14, 0.12); },
      airJump: () => { swoosh(600, 1800, 900, 0.16, 0.16, 1.4); rustle(0.1, 0.1, 0.02, 5200); },
      land: () => { thump(R(80, 95), 45, 0.12, 0.38); rustle(0.18, 0.2, 0, 3600); },
      dash: () => { swoosh(350, 2600, 900, 0.22, 0.24, 1.2); rustle(0.16, 0.25, 0.04, 4800); thump(R(90, 110), 50, 0.16, 0.4); duck(0.2); },
      kill: () => {   // a branch snapping and a burst of leaves, not a splat
        twig(0.6); crunchBurst(R(700, 1000), 0.06, 0.6, 0.005, 1.6); rustle(0.3, 0.3, 0.02, R(3400, 5000));
        thump(R(90, 105), 40, 0.22, 0.6); duck(0.45, 0.25);
      },
      slamLand: () => { thump(110, 30, 0.5, 0.85); crunchBurst(R(300, 420), 0.18, 0.7, 0, 0.8); rustle(0.32, 0.45, 0.02, 3200); duck(0.5, 0.35); },
      grapple: () => { swoosh(900, 3000, 1400, 0.12, 0.2, 2); tone('triangle', R(320, 360), R(210, 240), 0.12, 0.05, 0.03); },   // a vine whipping out and creaking taut
      breakFloor: () => { thump(130, 32, 0.45, 0.85); for (let i = 0; i < 5; i++) twig(0.5, i * R(0.02, 0.05)); rustle(0.35, 0.5, 0.03, 3000); duck(0.5); },
      breakWall: () => { SFX.breakFloor(); thump(100, 40, 0.25, 0.5); },
      bounce: () => { thump(R(160, 190), 80, 0.12, 0.55); rustle(0.2, 0.15, 0, 4800); tone('sine', R(500, 560), R(900, 1000), 0.1, 0.06); },
      bird: () => {   // a short phrase of chirps, somewhere off in the trees
        const base = R(2600, 3800), n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) tone('sine', base * R(0.95, 1.1), base * R(1.15, 1.4), R(0.05, 0.09), 0.025, i * R(0.09, 0.14), 30, 40);
      },
    });
  } else if (LOOK.sfx === 'concrete') {
    // Concrete Jungle: grit underfoot, chunks of concrete instead of splats, steel cable and sheet metal, and the city
    // humming far off (car horns, a siren, traffic) where GRASSLINE has birds
    /** loose grit and pebbles skittering: tiny hard ticks scattered over dur, fading */
    const pebbles = (vol, n = 8, dur = 0.35, delay = 0) => { for (let i = 0; i < n; i++) { const k = i / n; click(vol * (1 - k * 0.7) * R(0.5, 1), R(1800, 5200), delay + Math.pow(k, 1.4) * dur * R(0.8, 1.2)); } };
    /** struck steel: a short ring of inharmonic partials, like rebar or a girder */
    const steel = (f, vol, delay = 0, dur = 0.5) => { for (const [m, v] of [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.93, 0.14]]) tone('triangle', f * m, f * m * 0.995, dur / Math.sqrt(m), vol * v, delay); };
    /** a chunk of concrete cracking off: a dry mid crunch over a dull thud */
    const chunk = (vol, delay = 0) => { crunchBurst(R(500, 800), R(0.05, 0.09), vol, delay, 0.9); crunchBurst(R(1400, 2200), R(0.03, 0.05), vol * 0.6, delay + 0.01, 1.4); thump(R(95, 120), 45, 0.12, vol * 0.7, delay); };
    /** dust after a hit: a soft falling hiss */
    const dust = (vol, dur = 0.5, delay = 0) => sweep('lowpass', 3500, 900, dur, vol, 0.7, delay, false, 0.1, 1);
    Object.assign(SFX, {
      step: () => { click(0.12, R(2200, 2800)); sweep('highpass', 5000, 3000, 0.04, 0.05, 1, 0.005, true); thump(R(120, 140), 80, 0.04, 0.12); },
      jump: () => { thump(R(120, 140), 60, 0.1, 0.42); sweep('highpass', 4200, 2400, 0.06, 0.12, 1, 0, true); pebbles(0.07, 4, 0.18, 0.02); },   // a boot scuffing off the slab
      airJump: () => { swoosh(500, 1700, 800, 0.16, 0.16, 1.3); click(0.18, R(2600, 3200)); },
      land: () => { thump(R(90, 105), 40, 0.12, 0.5); sweep('bandpass', R(2500, 3500), R(1200, 1800), 0.12, 0.3, 1.5, 0, true, 0.05, 0.6); pebbles(0.1, 6, 0.3, 0.02); },
      dash: () => { swoosh(300, 2400, 800, 0.22, 0.26, 1.1, 0, true); thump(R(80, 95), 40, 0.2, 0.45); sweep('highpass', 3800, 1800, 0.2, 0.12, 1, 0.03, true); duck(0.2); },
      kill: () => {   // the enemy breaks like a chunk of concrete: a crack, a rebar ping, grit and dust
        chunk(0.85); steel(R(900, 1150), 0.05, 0.02, 0.45); pebbles(0.22, 10, 0.4, 0.04); dust(0.18, 0.5, 0.05); duck(0.45, 0.25);
      },
      slamLand: () => { thump(95, 26, 0.55, 0.95); chunk(0.9); chunk(0.6, 0.05); pebbles(0.25, 14, 0.6, 0.03); dust(0.3, 0.8, 0.05); duck(0.55, 0.35); },
      breakFloor: () => { thump(110, 28, 0.5, 0.9); for (let i = 0; i < 4; i++) chunk(R(0.5, 0.8), i * R(0.03, 0.07)); pebbles(0.3, 18, 0.8, 0.05); dust(0.32, 1.0, 0.1); steel(R(600, 760), 0.04, 0.08, 0.7); duck(0.55); },
      breakWall: () => { SFX.breakFloor(); thump(90, 35, 0.3, 0.55, 0.04); },
      grapple: () => { swoosh(1000, 3400, 1600, 0.12, 0.2, 2); tone('sawtooth', R(1900, 2100), R(1200, 1300), 0.14, 0.025, 0.02); steel(R(1500, 1700), 0.03, 0.06, 0.35); },   // steel cable zinging taut
      bounce: () => { thump(R(150, 170), 70, 0.12, 0.55); for (const f of [R(210, 240), R(330, 360)]) tone('triangle', f, f * 0.9, 0.5, 0.05, 0, 9, f * 0.04); click(0.25, 1900); },   // a sheet of steel flexing
      city: () => {   // somewhere off in the city
        const k = Math.random();
        if (k < 0.4) { const f = R(330, 420); for (const d of [0, 0.32]) { tone('square', f, f, R(0.18, 0.35), 0.012, d); tone('square', f * 1.26, f * 1.26, R(0.18, 0.35), 0.008, d); } }   // a car horn, twice
        else if (k < 0.65) { tone('sine', 700, 1150, 1.1, 0.012, 0, 0, 0, 'lin'); tone('sine', 1150, 700, 1.1, 0.012, 1.1, 0, 0, 'lin'); }   // a siren rising and falling, far away
        else sweep('lowpass', 180, 520, R(2, 3.2), 0.12, 0.7, 0, false, 0.45, 1);   // traffic washing past
      },
    });
  }

  // ---------- realistic building blocks for the Mythic sounds ----------
  /** a growl or roar: a buzzy voice (saws, wobbling) through two vocal formants, with breath and grit */
  function roar(f0, f1, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, g = ctx.createGain(), mix = ctx.createGain();
    for (const [fc, q, v] of [[R(550, 700), 5, 1], [R(1100, 1400), 6, 0.6], [R(2400, 2800), 8, 0.25]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fc; b.Q.value = q; const bg = ctx.createGain(); bg.gain.value = v; mix.connect(b).connect(bg).connect(g); }
    for (const det of [1, 1.013, 0.497]) {
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * det, t); o.frequency.linearRampToValueAtTime(f0 * 1.25 * det, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(f1 * det, t + dur);
      lfo.frequency.value = R(18, 30); lg.gain.value = f0 * 0.08; lfo.connect(lg).connect(o.frequency);
      o.connect(mix); o.start(t); o.stop(t + dur + 0.05); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noise; nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.8; ng.gain.value = 0.5; n.connect(nf).connect(ng).connect(mix); n.start(t, Math.random()); n.stop(t + dur + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur * 0.2)); g.gain.setTargetAtTime(vol * 0.7, t + dur * 0.4, dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(grit()); g.connect(sfxBus);
  }
  /** thunder: a sharp broadband crack, then a low rumble that rolls in uneven waves */
  function thunder(vol, dur, delay = 0) {
    sweep('highpass', 3000, 1200, 0.06, vol * 3, 0.7, delay, true, 0.02, 1); click(vol, 900, delay); thump(70, 28, 0.5, vol * 0.8, delay);
    const t = ctx.currentTime + delay + 0.04, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; s.playbackRate.value = 0.5; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + dur);
    g.gain.setValueAtTime(0.0001, t); let tt = t; g.gain.exponentialRampToValueAtTime(vol * 1.4, t + 0.05);
    while (tt < t + dur) { tt += R(0.08, 0.25); const k = 1 - (tt - t) / dur; g.gain.linearRampToValueAtTime(Math.max(0.0001, vol * k * R(0.4, 1.3)), tt); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1);
    s.connect(f).connect(g).connect(sfxBus); s.start(t); s.stop(t + dur + 0.2);
  }
  /** fire: a low breathy roar with crackles and pops scattered through it */
  function fire(dur, vol, delay = 0, pops = 14) {
    sweep('lowpass', 300, 1400, dur, vol * 2.4, 0.7, delay, false, 0.25, 1);
    sweep('bandpass', 700, 2600, dur * 0.8, vol * 1.2, 0.9, delay, false, 0.3, 1);
    for (let i = 0; i < pops; i++) { const d = delay + R(0, dur); crunchBurst(R(2500, 6500), R(0.006, 0.018), vol * R(0.8, 2), d, 4); if (Math.random() < 0.3) click(vol * 0.6, R(900, 1600), d); }
  }
  /** searing: a hot, hissing sizzle that flutters like fat on a pan, quick to start and gone fast */
  function sizzle(dur, vol, delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.playbackRate.value = R(0.9, 1.1); hp.type = 'highpass'; hp.frequency.value = 2200; bp.type = 'peaking'; bp.frequency.setValueAtTime(R(5500, 7000), t); bp.frequency.exponentialRampToValueAtTime(R(3500, 4500), t + dur); bp.gain.value = 9; bp.Q.value = 0.8;
    const n = 48, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1); c[i] = vol * Math.min(1, x * 14) * Math.pow(1 - x, 1.6) * (0.55 + 0.45 * Math.random()); } c[n - 1] = 0;
    g.gain.setValueAtTime(0, t); g.gain.setValueCurveAtTime(c, t, dur);
    s.connect(hp).connect(bp).connect(g).connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    for (let i = 0; i < 6; i++) crunchBurst(R(3500, 7000), R(0.005, 0.012), vol * R(1, 2.5), delay + R(0, dur * 0.7), 4);   // spits
  }
  /** a glassy chime: a bell-like note with a shimmer above it */
  function chime(f, vol, delay = 0, dur = 1.2) { for (const [m, v] of [[1, 1], [2.0, 0.35], [3.01, 0.2], [4.2, 0.1]]) tone('sine', f * m, f * m * 0.999, dur / Math.sqrt(m), vol * v, delay); }
  /** a heavy, sucking implosion: air pulled in, then a sub drop */
  function implode(vol, delay = 0) {
    sweep('bandpass', 400, 3200, 0.3, vol * 2, 1.5, delay, false, 0.9, 1);
    thump(110, 22, 0.7, vol * 1.2, delay + 0.28); tone('sine', 70, 26, 0.9, vol * 0.7, delay + 0.28); sweep('lowpass', 2000, 80, 0.6, vol * 1.6, 1, delay + 0.28, true, 0.02, 1);
  }
  // each Mastery's own sounds (masteryplan.js): 'swing' on every slash, 'kill' on a kill
  const bellAt = (f, v = 1, d = 0) => { for (const [k, a] of [[1, 0.2], [2.4, 0.09], [3.9, 0.05], [5.4, 0.03]]) tone('sine', f * k, f * k * 0.998, 1.4 / Math.sqrt(k), a * v, d); };
  const MASTERY_SFX = {
    'm-blade': {
      swing: () => { swoosh(R(500, 600), R(1400, 1700), R(500, 600), 0.2, 0.22, 0.9); hiss('bandpass', 1400, 600, 0.22, 0.12, 0.8, 0.03); },
      kill: () => { thump(160, 60, 0.12, 0.5); crunchBurst(R(420, 520), 0.12, 0.45, 0, 0.7); hiss('lowpass', 1800, 400, 0.35, 0.14, 0.7, 0.04); },
    },
    'm-claws': {
      swing: () => { for (let i = 0; i < 3; i++) sweep('bandpass', R(2600, 3200), R(1500, 1800), 0.07, 0.22, 2.5, i * 0.035, true, 0.05, 0.5); },
      kill: () => { for (let i = 0; i < 5; i++) sweep('bandpass', R(2400, 3400), R(1200, 1600), 0.08, 0.24, 2.5, i * 0.03, true, 0.05, 0.5); crunchBurst(900, 0.1, 0.35, 0.05); },
    },
    'm-scythe': {
      swing: () => { swoosh(R(800, 950), R(2600, 3100), R(900, 1100), 0.28, 0.2, 1.4); chime(R(1560, 1580), 0.035, 0.04, 0.8); },
      kill: () => { [1046.5, 1318.5, 1568].forEach((f, i) => chime(f, 0.05, i * 0.07, 1.6)); tone('sine', 261.6, 261.6, 1.8, 0.06, 0, 0.2, 1.5); },
    },
    'm-karambit': {
      swing: () => { tone('triangle', R(560, 640), R(1700, 1900), 0.16, 0.11); click(0.25, 4200); },
      kill: () => { tone('triangle', 500, 2400, 0.34, 0.12); tone('sine', 900, 900, 0.5, 0.08, 0.36, 9, 60); click(0.5, 3600, 0.36); crunchBurst(1300, 0.06, 0.3, 0.37); },
    },
    'm-lightblade': {
      swing: () => { tone('sawtooth', R(280, 320), R(1100, 1300), 0.18, 0.045); chime(R(2600, 2800), 0.03, 0.02, 0.5); },
      kill: () => { tone('sawtooth', 220, 1600, 0.3, 0.05); [1047, 1175, 1319, 1568, 1760, 2093].forEach((f, i) => chime(f, 0.035, i * 0.045, 0.9)); },
    },
    'm-kunai': {
      swing: () => { click(0.35, 5200); hiss('bandpass', 3200, 2400, 0.08, 0.16, 2); tone('sine', R(1900, 2100), R(1300, 1500), 0.28, 0.05, 0.03); },
      kill: () => { for (let i = 0; i < 4; i++) { click(0.3, R(4500, 5500), i * 0.05); hiss('bandpass', 3000, 2200, 0.07, 0.12, 2, i * 0.05); } tone('sine', 1500, 2300, 0.6, 0.05, 0.1); tone('sine', 1900, 2900, 0.6, 0.035, 0.18); },
    },
    'm-fists': {
      swing: () => { thump(R(120, 140), 45, 0.14, 0.5); click(0.3, 1800); },
      kill: () => { thump(110, 32, 0.3, 0.8); tone('square', 220, 200, 0.12, 0.05, 0.01); for (const f of [660, 1046, 1580]) tone('sine', f, f * 0.995, 0.5, 0.05, 0.01); crunchBurst(700, 0.12, 0.4, 0.02); },
    },
    'm-mace': {
      swing: () => bellAt(R(780, 800), 0.25),
      kill: () => { bellAt(392); click(0.3, 2600); bellAt(392, 0.35, 0.3); },
    },
    'm-bat': {
      swing: () => { click(0.6, 2400); crunchBurst(R(1700, 1900), 0.05, 0.4, 0, 2); swoosh(400, 1100, 500, 0.25, 0.14, 1, 0.02); },
      kill: () => { click(0.9, 2200); crunchBurst(1800, 0.07, 0.6, 0, 2); thump(180, 90, 0.08, 0.4); tone('sine', 900, 2400, 0.9, 0.05, 0.05); sweep('highpass', 3000, 7000, 0.9, 0.1, 1, 0.05); },
    },
  };
  const mastT = { swing: -9, kill: -9 };
  const mythT = { kill: -9, hit: -9 };
  const MYTH = {
    'x-dragon': {
      swing: () => { swoosh(R(300, 380), R(1100, 1300), R(350, 420), 0.24, 0.6, 1); roar(R(95, 115), 70, 0.35, 0.09); },
      hit: () => { roar(R(110, 130), 75, 0.3, 0.12); click(0.7, R(1300, 1600), 0.07); thump(200, 70, 0.1, 0.9, 0.07); crunchBurst(R(900, 1300), 0.07, 1.0, 0.075, 0.9); crunchBurst(R(2200, 3000), 0.04, 0.7, 0.09, 1.5); },   // a growl, then the jaws crunch shut
      kill: after => { if (!after) roar(R(90, 105), 60, 0.42, 0.15); thump(140, 50, 0.12, 0.8, 0.04); crunchBurst(R(900, 1200), 0.06, 0.9, 0.05, 0.9); chime(1175, 0.02, 0.12, 0.4); },
      finish: () => { roar(80, 45, 2.0, 0.2); swoosh(200, 700, 300, 1.8, 0.12, 1, 0.1); roar(140, 70, 1.0, 0.12, 1.8); swoosh(900, 250, 400, 1.1, 0.2, 1, 1.95, true); thump(90, 28, 0.9, 1, 3.05); roar(70, 32, 1.3, 0.24, 3.05); crunchBurst(700, 0.25, 0.9, 3.06); for (const [k, v] of [[1, 0.2], [2.02, 0.09], [2.76, 0.06]]) tone('sine', 98 * k, 98 * k * 0.99, 1.6 / Math.sqrt(k), v, 3.1); },   // the roar, the climb, the dive, the crash
    },
    'x-night': {
      swing: () => { swoosh(R(1500, 1800), R(4500, 5500), R(2000, 2500), 0.22, 0.25, 2); chime(R(1700, 1800), 0.025, 0.02, 0.7); },
      hit: () => { click(0.5, 2600); chime(1318.5, 0.06); chime(1975.5, 0.04, 0.03); sweep('highpass', 8000, 4000, 0.4, 0.12, 1, 0, false, 0.05, 1); },
      kill: () => { [1318.5, 1760, 2093].forEach((f, i) => chime(f, 0.06, i * 0.06, 1.5)); tone('sine', 440, 440, 1.6, 0.05, 0, 0.3, 1.5); },
      finish: () => { tone('sine', 110, 110, 3.2, 0.06, 0, 0.2, 1.5); tone('sine', 164.8, 164.8, 3.2, 0.04, 0.3, 0.3, 1.5); [659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637].forEach((f, i) => chime(f, 0.045, 0.65 + i * 0.17, 1.6)); [1047, 1319, 1568, 2093].forEach(f => chime(f, 0.06, 2.6, 2.2)); },   // a star for each line, then the whole figure rings
    },
    'x-storm': {
      swing: () => { swoosh(R(800, 1000), R(3500, 4500), R(1200, 1500), 0.16, 0.45, 1.6); crackle(0.14, 0.14); },
      hit: () => { thunder(0.22, 0.6); crackle(0.2, 0.22); },
      kill: () => thunder(0.32, 1.3),
      finish: () => { hiss('lowpass', 300, 900, 2.6, 0.12, 0.7); for (const d of [0.95, 1.6, 2.0, 2.24]) thunder(0.16, 0.9, d); thunder(0.42, 2.0, 2.5); [2637, 3136, 3520, 4186, 4699].forEach((f, i) => chime(f, 0.03, 2.52 + i * 0.015, 0.5)); crunchBurst(5200, 0.18, 0.5, 2.52, 2); },   // the wind, the building strikes, the crack of glass
    },
    'x-ember': {
      swing: () => { swoosh(R(250, 320), R(1000, 1200), R(300, 380), 0.24, 0.6, 0.9); sizzle(0.18, 0.12, 0.03); },
      hit: () => { thump(130, 55, 0.1, 0.6); sizzle(0.26, 0.2); },   // the blade sears in
      kill: after => { sweep('lowpass', 150, 2600, 0.12, 0.8, 0.7, 0, true, 0.1, 1); thump(100, 40, 0.18, 0.8); if (!after) sizzle(0.42, 0.26, 0.02); else sizzle(0.2, 0.14, 0.18); },   // a whump as it catches, then a searing hiss
      finish: () => { fire(1.9, 0.11, 0, 40); sweep('lowpass', 120, 1800, 1.8, 0.5, 0.7, 0, true, 0.9, 1); thump(70, 25, 1.0, 1, 1.85); sweep('lowpass', 2400, 100, 1.4, 1.0, 0.7, 1.85, true, 0.02, 1); fire(1.2, 0.1, 1.95, 30); },   // the burn closing in, then the blast
    },
    'x-void': {
      swing: () => { swoosh(R(250, 300), R(900, 1100), R(150, 200), 0.3, 0.55, 1); tone('sine', 220, 55, 0.3, 0.08); },
      hit: () => { implode(0.16); },
      kill: () => { implode(0.24); tone('sine', 190, 38, 0.6, 0.18, 0.28); },
      finish: () => { tone('sine', 40, 160, 1.1, 0.12); hiss('lowpass', 200, 2400, 1.1, 0.1, 1); swoosh(2500, 6000, 3000, 0.25, 0.3, 2, 1.12); implode(0.2, 1.2); tone('sine', 60, 30, 1.0, 0.1, 1.3, 6, 3); thump(60, 22, 1.0, 1, 2.25); implode(0.38, 2.2); hiss('lowpass', 1800, 60, 1.4, 0.12, 0.7, 2.3); },   // it opens, your cut, the warp, the burst into dark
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
    /** k: the effects' level against the usual (1); Cadence keeps them under the song */
    setSfxScale(k) { sfxScale = k; applyVolumes(); },
    setVolumes(v) { vol.master = v.masterVolume; vol.sfx = v.sfxVolume; vol.music = v.musicVolume; applyVolumes(); },
    /** for checking in the console: play every effect, return the ones that throw */
    selfTest() { if (!ctx) return ['no audio yet']; const bad = []; for (const k of Object.keys(SFX)) { try { SFX[k](); } catch (e) { bad.push(`${k}: ${e.message}`); } }
      for (const k of Object.keys(WEAPON_SFX)) for (const h of [false, true]) { try { WEAPON_SFX[k](h); } catch (e) { bad.push(`weapon ${k}: ${e.message}`); } }
      for (const [id, set] of Object.entries(MYTH)) for (const [kind, fn] of Object.entries(set)) { try { fn(); } catch (e) { bad.push(`mythic ${id} ${kind}: ${e.message}`); } }
      for (const [id, set] of Object.entries(MASTERY_SFX)) for (const [kind, fn] of Object.entries(set)) { try { fn(); } catch (e) { bad.push(`mastery ${id} ${kind}: ${e.message}`); } } return bad; },
    /** a weapon's own sound layer: kind from movesets.js; hit = it connected */
    weapon(kind, hit) { if (!ctx || ctx.state !== 'running' || !WEAPON_SFX[kind]) return; try { WEAPON_SFX[kind](hit); } catch { /* ignore */ } },
    /** is there a sound with this name */
    has: name => !!SFX[name],
    play(name) { if (!ctx || ctx.state !== 'running' || !SFX[name]) return; try { SFX[name](); } catch (err) { lastErr = String(err); } },
    /** the last error a sound threw (sounds never break the game, but tests can see them) */
    lastError: () => lastErr,
    /** a Cadence hit in the equipped hit sound (cosmetics.js): id, grade ('perfect', 'great', 'good'), the combo so far */
    playHit(id, grade, combo = 0) {
      if (!ctx || ctx.state !== 'running') return;
      const top = grade === 'perfect' || grade === 'great';
      try {
        if (id === 'woodblock') { xylo(top ? 1240 : 1050, 0, top ? 0.3 : 0.22); click(top ? 0.45 : 0.3, 4200); }
        else if (id === 'drumskin') {   // a deep hand drum; a slap on top for Perfect
          thump(R(118, 124), 62, 0.22, 0.9); tone('sine', 96, 70, 0.25, 0.25);
          if (grade === 'perfect') hiss('bandpass', 2400, 1600, 0.06, 0.35, 1.4);
        } else if (id === 'chimes') {   // a glass chime that climbs the scale with the combo
          const SC = [0, 2, 4, 7, 9], st = combo % 15, f = 880 * Math.pow(2, (SC[st % 5] + 12 * Math.floor(st / 5)) / 12) / 2;
          tone('sine', f, f, 0.9, top ? 0.2 : 0.14); tone('sine', f * 2.76, f * 2.76, 0.35, 0.05); tone('triangle', f * 5.4, f * 5.4, 0.12, 0.03);
        } else SFX[top ? 'cadHit' : 'cadGood']();
      } catch { /* ignore */ }
    },
    /** a Mythic set's own sound: kind 'kill' on every kill, 'finish' for its finisher at the gate */
    /**
     * each Mythic's own sounds. kind: 'swing' (a miss), 'hit' (the blade connects), 'kill', 'finish' (crossing the line).
     * Built from realistic parts: a formant-filtered roar, a thunder crack and rolling rumble, the roar and crackle
     * of fire, glassy chimes and a collapsing sub, all through the room.
     */
    mythic(id, kind = 'kill') {
      if (!ctx || ctx.state !== 'running') return;
      // fast chains: a kill hard on the heels of the last one plays the short hit instead, and hits don't stack
      // a kill that lands with a hit (the usual case) only adds its own tail, so the two don't stack up
      const now = ctx.currentTime, afterHit = now - mythT.hit < 0.2;
      if (kind === 'kill' && now - mythT.kill < 0.45) { if (afterHit) return; kind = 'hit'; }
      if (kind === 'hit' && now - mythT.hit < 0.12) return;
      if (kind === 'kill' || kind === 'hit') mythT[kind] = now;
      try { (MYTH[id]?.[kind] || MYTH[id]?.kill)?.(afterHit); } catch (err) { lastErr = String(err); }
    },
    /** a Mastery's own sound: kind 'swing' on a slash, 'kill' on a kill; fast chains don't stack up */
    mastery(id, kind = 'swing') {
      if (!ctx || ctx.state !== 'running' || !MASTERY_SFX[id]) return;
      const now = ctx.currentTime;
      if (now - mastT[kind] < (kind === 'kill' ? 0.12 : 0.06)) return;
      mastT[kind] = now;
      try { MASTERY_SFX[id][kind](); } catch (err) { lastErr = String(err); }
    },
    bell() { if (!ctx || ctx.state !== 'running') return; try { for (const [k, v] of [[1, 0.2], [2.4, 0.09], [3.9, 0.05], [5.4, 0.03]]) tone('sine', 392 * k, 392 * k * 0.998, 1.4 / Math.sqrt(k), v); click(0.3, 2600); } catch { /* ignore */ } },
  };
}
