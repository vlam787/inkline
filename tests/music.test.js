import test from 'node:test';
import assert from 'node:assert/strict';
import { createMusic } from '../src/view/music.js';
import { TRACKS } from '../src/tracks.js';

// a do-nothing Web Audio stand-in that counts the voices the sequencer starts
function fakeAudio() {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = extra => ({ connect: n => n, gain: param(), frequency: param(), Q: param(), detune: param(), delayTime: param(), ...extra });
  const ctx = {
    state: 'running', currentTime: 0, sampleRate: 8000, started: 0,
    createGain: () => node(), createBiquadFilter: () => node(), createWaveShaper: () => node(), createConvolver: () => node(),
    createDelay: () => node(), createDynamicsCompressor: () => node(),
    createOscillator: () => node({ type: 'sine', start() { ctx.started++; }, stop() {} }),
    createBufferSource: () => node({ start() { ctx.started++; }, stop() {} }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
  };
  return { ctx, audio: { onReady: fn => fn(ctx, node()) } };
}

test('every track plays its whole song, every section, with no errors', () => {
  for (const t of TRACKS) {
    const { ctx, audio } = fakeAudio();
    const music = createMusic(audio);
    music.setTrack(t.id, true); music.setMode('play'); music.setIntensity(0.8);
    const secs = (t.song.length + 2) * 8 * 4 * 60 / t.bpm;   // one full pass and a bit of the loop
    for (let tm = 0; tm < secs; tm += 0.1) { ctx.currentTime = tm; music._tick(); }
    const d = music.debug();
    music.stop();
    assert.equal(d.errors, 0, `${t.id} errors`);
    assert.equal(d.track, t.id);
    assert.ok(d.bar >= t.loopFrom * 8, `${t.id} looped back (bar ${d.bar})`);
    assert.ok(ctx.started > 2000, `${t.id} made sound (${ctx.started} voices)`);
  }
});

test('tempo follows the track', () => {
  const steps = id => {
    const { ctx, audio } = fakeAudio(); const m = createMusic(audio);
    m.setTrack(id, true); m.setMode('play');
    for (let tm = 0; tm <= 10; tm += 0.05) { ctx.currentTime = tm; m._tick(); }
    const s = m.debug().step; m.stop(); return s;
  };
  const fast = TRACKS.reduce((a, b) => (b.bpm > a.bpm ? b : a)), slow = TRACKS.reduce((a, b) => (b.bpm < a.bpm ? b : a));
  const ratio = steps(fast.id) / steps(slow.id);
  assert.ok(Math.abs(ratio - fast.bpm / slow.bpm) < 0.05, `ratio ${ratio}`);
});
