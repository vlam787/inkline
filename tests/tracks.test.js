import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE_MUSIC, writeMelodies, modeTrack } from '../src/loops.js';
import { TRACKS, chordsOf, SECTIONS, stageTrack, resolveTrack, loadJukebox, saveJukebox, kitOf } from '../src/tracks.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

const SONGS = TRACKS.filter(t => !t.loop);
test('six full songs and 25 loops (2 of them for tournament rooms), each with its own name, tempo and feel', () => {
  assert.equal(SONGS.length, 6); assert.equal(TRACKS.length, 31);
  assert.equal(new Set(TRACKS.map(t => t.id)).size, 31);
  assert.equal(new Set(TRACKS.map(t => t.name)).size, 31);
  assert.ok(new Set(SONGS.map(t => t.bpm)).size >= 5, 'mostly different tempos');
  assert.ok(new Set(SONGS.map(t => t.groove)).size >= 4, 'at least four drum grooves');
  assert.ok(new Set(SONGS.map(t => t.lead)).size >= 3, 'at least three lead sounds');
});

test('every loop lasts 30 to 60 seconds before it repeats, and the moods are all covered', () => {
  const loops = TRACKS.filter(t => t.loop);
  assert.equal(loops.length, 25);
  for (const t of loops) {
    const secs = (t.song.length - t.loopFrom) * 8 * 4 * 60 / t.bpm;
    assert.ok(secs >= 30 && secs <= 60, `${t.id} loops every ${secs.toFixed(1)} s`);
  }
  const moods = new Set(loops.map(t => t.mood));
  for (const m of ['calm', 'happy', 'upbeat', 'dark', 'heavy', 'boss']) assert.ok(moods.has(m), m);
  assert.ok(loops.filter(t => t.mood === 'boss').length >= 3, 'three boss themes');
  for (const ids of Object.values(MODE_MUSIC)) for (const id of ids) assert.ok(loops.some(t => t.id === id), id);
});

test('each mode has its own music: calm puzzles, dark survival, upbeat Inkstorm, a boss theme for Brutes', () => {
  const mood = id => TRACKS.find(t => t.id === id).mood;
  assert.ok(['calm', 'happy'].includes(mood(modeTrack('puzzle', 0))));
  assert.equal(mood(modeTrack('survival', 0)), 'dark');
  assert.equal(mood(modeTrack('survivalLate', 0)), 'heavy');
  assert.ok(['upbeat', 'happy'].includes(mood(modeTrack('storm', 3))));
  assert.equal(mood(modeTrack('boss', 1)), 'boss');
  assert.notEqual(modeTrack('puzzle', 0), modeTrack('puzzle', 1), 'neighbouring puzzles sound different');
  assert.equal(modeTrack('boss', 3), modeTrack('boss', 0), 'wraps around');
  assert.ok(MODE_MUSIC.storm.includes(modeTrack('storm', 0.7 * 7)));
});

test('the melody writer puts chord tones on the strong beats and keeps to the key', () => {
  const t = TRACKS.find(x => x.id === 'still-water');
  const ch = chordsOf(t);
  t.motif.forEach((bar, k) => {
    const tones = ch[t.prog.A[k]].tri.map(m => m % 12);
    for (const [st, m] of bar) if (st % 8 === 0) assert.ok(tones.includes(m % 12), `bar ${k} step ${st}: ${m}`);
    for (const [, m] of bar) assert.ok([0, 2, 4, 5, 7, 9, 11].includes(m % 12), `C major: ${m}`);
  });
  assert.deepEqual(writeMelodies({ id: 'x', key: 'C', mode: 'major', mood: 'calm', prog: t.prog }), writeMelodies({ id: 'x', key: 'C', mode: 'major', mood: 'calm', prog: t.prog }), 'the same every time');
});

test('every track is well formed: its songs use known sections, its chords and melodies fit', () => {
  for (const t of TRACKS) {
    assert.ok(t.bpm >= 110 && t.bpm <= 190, t.id);
    assert.ok(t.song.length >= (t.loop ? 4 : 8) && t.song.every(s => SECTIONS.includes(s.name)), `${t.id} sections`);
    assert.ok(t.loopFrom > 0 && t.loopFrom < t.song.length, `${t.id} loopFrom`);
    const ch = chordsOf(t);
    for (const s of t.song) {
      assert.equal(t.prog[s.prog]?.length, 4, `${t.id} prog ${s.prog}`);
      for (const name of t.prog[s.prog]) {
        const c = ch[name];
        assert.ok(c, `${t.id} chord ${name}`);
        assert.ok(c.root >= 24 && c.root <= 35, `${t.id} ${name} bass root ${c.root}`);
        assert.equal(c.tri.length, 3);
        assert.ok(c.tri.every(m => m >= 58 && m <= 80), `${t.id} ${name} voicing ${c.tri}`);
      }
    }
    for (const key of ['motif', 'motif2', 'bridge']) {
      assert.equal(t[key].length, 4, `${t.id} ${key} has a bar per chord`);
      for (const bar of t[key]) for (const [st, m, l] of bar) {
        assert.ok(st >= 0 && st < 16 && l >= 1 && st + l <= 16, `${t.id} ${key} note fits the bar: ${st}+${l}`);
        assert.ok(m >= 55 && m <= 92, `${t.id} ${key} pitch ${m}`);
      }
    }
  }
});

test('chord names turn into a bass root and a close triad', () => {
  const t = TRACKS.find(x => !x.chords);
  const c = chordsOf({ ...t, prog: { A: ['Dm', 'Bb', 'F#', 'C'] } });
  assert.equal(c.Dm.root, 26); assert.deepEqual(c.Dm.tri.map(m => m % 12).sort((a, b) => a - b), [2, 5, 9]);
  assert.deepEqual(c['F#'].tri.map(m => m % 12).sort((a, b) => a - b), [1, 6, 10]);
});

test('the first track is the original soundtrack, unchanged', () => {
  const t = TRACKS[0];
  assert.equal(t.bpm, 150);
  assert.deepEqual(chordsOf(t).Fm, { root: 29, tri: [65, 68, 72] });
  assert.deepEqual(chordsOf(t).Ab, { root: 32, tri: [68, 72, 75] });
});

test('tutorials keep the original track; stages rotate through all six with no repeats back to back', () => {
  for (const i of [0, 1, 2, 3, 4, 5]) assert.equal(stageTrack(i), TRACKS[0].id);
  const stages = Array.from({ length: 15 }, (_, k) => stageTrack(k + 6));
  assert.equal(new Set(stages).size, 6);
  for (let k = 1; k < stages.length; k++) assert.notEqual(stages[k], stages[k - 1]);
});

test('the jukebox: the stage’s own track, or one track for every stage; saved between visits', () => {
  assert.equal(resolveTrack('stage', 4), stageTrack(4));
  assert.equal(resolveTrack(TRACKS[3].id, 0), TRACKS[3].id);
  assert.equal(resolveTrack('nonsense', 5), stageTrack(5));
  const s = mem();
  assert.equal(loadJukebox(s), 'stage');
  saveJukebox(TRACKS[2].id, s); assert.equal(loadJukebox(s), TRACKS[2].id);
  s.setItem('inkline.jukebox', 'gone-track'); assert.equal(loadJukebox(s), 'stage');
});

test('each track has its own sound: no two share a kick, bass, pad and snare, and every sound is one the engine plays', () => {
  const KNOWN = { kick: ['punch', 'boom', 'tight', 'gabber'], bass: ['saw', 'reese', 'sub', 'acid', 'square'], pad: ['drone', 'choir', 'strings', 'none'],
    snare: ['clap', 'gated', 'metal'], hat: ['noise', 'metal'], arp: ['updown', 'up', 'octave', 'none'], arpWave: ['square', 'sawtooth', 'triangle'], perc: ['none', 'shaker', 'cowbell'] };
  const sig = new Set();
  for (const t of TRACKS) {
    const k = kitOf(t);
    for (const [f, ok] of Object.entries(KNOWN)) assert.ok(ok.includes(k[f]), `${t.id}: ${f} ${k[f]}`);
    assert.ok(k.swing >= 0 && k.swing < 0.3 && k.space > 0 && k.space < 0.4 && [2, 3, 4, 6].includes(k.echo), t.id);
    const s = [k.kick, k.bass, k.pad, k.snare].join(' ');
    sig.add(s);
    // and each differs from every other in at least three of its sounds
    for (const o of TRACKS) if (o !== t) {
      const ko = kitOf(o), diff = Object.keys(KNOWN).filter(f => ko[f] !== k[f]).length;
      assert.ok(diff >= 3, `${t.id} and ${o.id} differ in only ${diff} sounds`);
    }
  }
  assert.equal(sig.size, TRACKS.length);
  assert.deepEqual(kitOf(TRACKS[0]), kitOf({}), 'the original track keeps the original sounds');
});

test('songs sound different: every lead voice is used, no two songs side by side share one, in either theme', async () => {
  const { TRACKS, VOICES, FOREST_VOICES, voiceOf } = await import('../src/tracks.js');
  for (const forest of [false, true]) {
    const vs = TRACKS.map(t => voiceOf(t, forest)), all = forest ? FOREST_VOICES : VOICES;
    for (const v of all) assert.ok(vs.includes(v), `${forest ? 'forest' : 'synth'} voice ${v} unused`);
    for (let i = 1; i < vs.length; i++) assert.notEqual(vs[i], vs[i - 1], `${TRACKS[i - 1].id} and ${TRACKS[i].id} share ${vs[i]}`);
  }
  // the six full tracks keep the lead they were written for
  for (const t of TRACKS.slice(0, 6)) assert.equal(voiceOf(t), t.lead);
});
