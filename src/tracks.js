// The soundtrack library: six original tracks the music engine (view/music.js) plays live.
// A track is data: tempo, chords and progressions, the song (a list of 8-bar sections), melodies,
// the drum groove for its drops, its bass patterns and its lead sound. Pure: no audio here.
//
// melodies: one bar per chord slot, notes as [16th step, midi, length in 16ths]
// grooves:  'four' four-on-the-floor · 'dnb' two-step breakbeat · 'halftime' heavy half-time · 'hard' driving hardcore
// leads:    'saw' detuned square+saw · 'pluck' short and bright · 'acid' resonant squelch

// kit: the track's own instruments, so the six don't all sound alike (anything left out is the original sound)
//   kick 'punch' · 'boom' long 808 tail · 'tight' short 909 · 'gabber' distorted and pitched
//   bass 'saw' driven saws · 'reese' wide detuned growl · 'sub' 808 sine glide · 'acid' squelch · 'square' warm filtered
//   pad 'drone' · 'choir' breathy vowels · 'strings' slow lush chorus · 'none'
//   snare 'clap' · 'gated' big 80s gated snare · 'metal' industrial clank;  hat 'noise' · 'metal'
//   arp 'updown' · 'up' · 'octave' bounce · 'none';  arpWave: its oscillator;  perc 'none' · 'shaker' · 'cowbell'
//   swing (0..0.3 of a 16th on the off 16ths), echo (16ths), space (reverb send), braam (the big drop hit)
const KIT = { kick: 'punch', bass: 'saw', pad: 'drone', snare: 'clap', hat: 'noise', arp: 'updown', arpWave: 'square', perc: 'none', swing: 0, echo: 3, space: 0.14, braam: true };
/** A track's sound kit, with the original sounds filling anything it leaves out. */
export const kitOf = track => ({ ...KIT, ...(track.kit || {}) });

/** Section names the engine knows how to play. */
export const SECTIONS = ['intro', 'build', 'dropA', 'dropA2', 'break', 'dropB', 'groove', 'groove2', 'bridge', 'final', 'final2', 'strip'];

import { LOOPS } from './loops.js';
const S = (names, prog) => names.split(' ').map((name, k) => ({ name, prog: prog[k] }));

export const TRACKS = [
  {
    id: 'wet-ink', name: 'Wet Ink', blurb: '150 BPM darksynth in F minor',
    bpm: 150, groove: 'four', lead: 'saw',
    chords: {
      Fm: { root: 29, tri: [65, 68, 72] }, Db: { root: 25, tri: [65, 68, 73] }, C: { root: 24, tri: [64, 67, 72] },
      Gb: { root: 30, tri: [66, 70, 73] }, Bbm: { root: 34, tri: [65, 70, 73] }, Eb: { root: 27, tri: [67, 70, 75] },
      Ab: { root: 32, tri: [68, 72, 75] },
    },
    prog: { A: ['Fm', 'Fm', 'Db', 'C'], B: ['Fm', 'Gb', 'Bbm', 'C'], C: ['Db', 'Eb', 'Fm', 'C'], D: ['Fm', 'Db', 'Bbm', 'C'], E: ['Ab', 'Eb', 'Db', 'C'] },
    song: S('intro build dropA dropA2 break build dropB groove groove2 bridge build final final2 strip', 'AAADBBADECCADA'),
    loopFrom: 2,
    bass: { drop: ['gallop', 'gallop', 'stab'], alt: ['gallop', 'rolling'], groove: ['rolling', 'stab'] },
    motif: [
      [[0, 65, 3], [3, 68, 3], [6, 67, 2], [8, 65, 4], [12, 63, 2], [14, 60, 2]],
      [[0, 65, 3], [3, 68, 3], [6, 70, 2], [8, 68, 4], [12, 67, 4]],
      [[0, 65, 3], [3, 61, 3], [6, 65, 2], [8, 68, 6], [14, 65, 2]],
      [[0, 67, 4], [4, 64, 4], [8, 60, 4], [12, 67, 2], [14, 66, 2]],
    ],
    motif2: [
      [[0, 72, 1], [2, 72, 1], [4, 75, 2], [6, 73, 2], [8, 72, 1], [10, 70, 1], [12, 68, 4]],
      [[0, 72, 1], [2, 72, 1], [4, 75, 2], [6, 77, 2], [8, 75, 4], [12, 73, 4]],
      [[0, 73, 2], [2, 72, 2], [4, 70, 2], [6, 68, 2], [8, 70, 4], [12, 65, 4]],
      [[0, 67, 2], [2, 68, 2], [4, 70, 2], [6, 72, 2], [8, 71, 8]],
    ],
    bridge: [
      [[0, 77, 6], [6, 75, 2], [8, 73, 8]],
      [[0, 75, 6], [6, 74, 2], [8, 70, 8]],
      [[0, 72, 6], [6, 73, 2], [8, 75, 6], [14, 77, 2]],
      [[0, 76, 8], [8, 79, 8]],
    ],
  },
  {
    id: 'paper-cut', name: 'Paper Cut', blurb: '172 BPM drum & bass in D minor',
    bpm: 172, groove: 'dnb', lead: 'pluck',
    kit: { kick: 'tight', bass: 'reese', pad: 'choir', arp: 'none', perc: 'shaker', echo: 4, space: 0.24, braam: false },
    prog: { A: ['Dm', 'Bb', 'F', 'C'], B: ['Gm', 'Bb', 'Dm', 'A'], C: ['Bb', 'C', 'Dm', 'Dm'], D: ['Dm', 'F', 'C', 'Bb'], E: ['Gm', 'A', 'Dm', 'C'] },
    song: S('intro build dropA dropA2 break build dropB groove bridge build final final2 strip', 'AAADBBADCCADA'),
    loopFrom: 2,
    bass: { drop: ['reese', 'reese', 'rolling'], alt: ['reese', 'offbeat'], groove: ['rolling', 'reese'] },
    motif: [
      [[0, 74, 2], [2, 72, 2], [4, 69, 4], [10, 72, 2], [12, 74, 4]],
      [[0, 77, 2], [2, 74, 2], [4, 70, 4], [10, 72, 2], [12, 74, 4]],
      [[0, 72, 3], [3, 69, 3], [6, 72, 2], [8, 77, 6], [14, 76, 2]],
      [[0, 76, 4], [4, 72, 4], [8, 67, 4], [12, 69, 4]],
    ],
    motif2: [
      [[0, 81, 1], [2, 81, 1], [4, 79, 2], [6, 77, 2], [8, 74, 4], [12, 77, 4]],
      [[0, 82, 1], [2, 81, 1], [4, 77, 2], [6, 74, 2], [8, 77, 8]],
      [[0, 79, 2], [2, 77, 2], [4, 76, 2], [6, 77, 2], [8, 72, 8]],
      [[0, 76, 2], [2, 77, 2], [4, 79, 2], [6, 76, 2], [8, 73, 8]],
    ],
    bridge: [
      [[0, 70, 8], [8, 72, 8]],
      [[0, 72, 6], [6, 74, 2], [8, 76, 8]],
      [[0, 77, 8], [8, 74, 8]],
      [[0, 74, 16]],
    ],
  },
  {
    id: 'blackletter', name: 'Blackletter', blurb: '126 BPM half-time industrial in C minor',
    bpm: 126, groove: 'halftime', lead: 'saw',
    kit: { kick: 'boom', bass: 'sub', pad: 'none', snare: 'metal', hat: 'metal', arp: 'none', echo: 2, space: 0.2 },
    prog: { A: ['Cm', 'Db', 'Cm', 'Bb'], B: ['Ab', 'Db', 'Cm', 'G'], C: ['Fm', 'Db', 'Cm', 'G'], D: ['Cm', 'Ab', 'Db', 'Cm'], E: ['Ab', 'Bb', 'Cm', 'G'] },
    song: S('intro build dropA break dropA2 build dropB bridge build final strip', 'AAABDBACCAD'),
    loopFrom: 2,
    bass: { drop: ['stab', 'offbeat'], alt: ['stab', 'gallop'], groove: ['stab'] },
    motif: [
      [[0, 60, 6], [6, 61, 2], [8, 63, 6], [14, 61, 2]],
      [[0, 65, 6], [6, 63, 2], [8, 61, 8]],
      [[0, 60, 4], [4, 63, 4], [8, 67, 4], [12, 68, 4]],
      [[0, 67, 8], [8, 71, 4], [12, 62, 4]],
    ],
    motif2: [
      [[0, 72, 2], [4, 73, 2], [8, 72, 2], [12, 70, 4]],
      [[0, 72, 2], [4, 77, 2], [8, 75, 4], [12, 73, 4]],
      [[0, 75, 2], [4, 72, 2], [8, 67, 4], [12, 75, 4]],
      [[0, 74, 4], [4, 71, 4], [8, 67, 8]],
    ],
    bridge: [
      [[0, 65, 8], [8, 68, 8]],
      [[0, 68, 8], [8, 65, 8]],
      [[0, 67, 8], [8, 63, 8]],
      [[0, 62, 8], [8, 59, 8]],
    ],
  },
  {
    id: 'margin-glow', name: 'Margin Glow', blurb: '140 BPM night-drive synth in A minor',
    bpm: 140, groove: 'four', lead: 'pluck',
    kit: { bass: 'square', pad: 'strings', snare: 'gated', arp: 'up', arpWave: 'sawtooth', space: 0.26, braam: false },
    prog: { A: ['Am', 'F', 'C', 'G'], B: ['F', 'G', 'Am', 'Em'], C: ['Dm', 'F', 'C', 'G'], D: ['Am', 'F', 'G', 'E'], E: ['F', 'G', 'C', 'Am'] },
    song: S('intro build dropA dropA2 break build dropB groove2 bridge final final2 strip', 'AAADBBAECADA'),
    loopFrom: 2,
    bass: { drop: ['offbeat', 'offbeat', 'rolling'], alt: ['offbeat', 'gallop'], groove: ['rolling'] },
    motif: [
      [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 71, 4]],
      [[0, 72, 2], [2, 69, 2], [4, 77, 4], [8, 76, 4], [12, 72, 4]],
      [[0, 76, 3], [3, 79, 3], [6, 76, 2], [8, 72, 6], [14, 74, 2]],
      [[0, 74, 4], [4, 71, 4], [8, 67, 4], [12, 71, 4]],
    ],
    motif2: [
      [[0, 81, 1], [1, 79, 1], [2, 76, 2], [4, 81, 2], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
      [[0, 77, 1], [1, 76, 1], [2, 72, 2], [4, 77, 2], [6, 79, 2], [8, 81, 8]],
      [[0, 79, 2], [2, 76, 2], [4, 72, 2], [6, 76, 2], [8, 79, 4], [12, 84, 4]],
      [[0, 83, 4], [4, 79, 4], [8, 74, 4], [12, 71, 4]],
    ],
    bridge: [
      [[0, 74, 6], [6, 72, 2], [8, 69, 8]],
      [[0, 72, 6], [6, 74, 2], [8, 77, 8]],
      [[0, 76, 6], [6, 74, 2], [8, 72, 8]],
      [[0, 71, 8], [8, 74, 8]],
    ],
  },
  {
    id: 'acid-overprint', name: 'Acid Overprint', blurb: '134 BPM acid techno in G minor',
    bpm: 134, groove: 'four', lead: 'acid',
    kit: { kick: 'tight', bass: 'acid', pad: 'none', arp: 'octave', perc: 'cowbell', swing: 0.14, space: 0.08, braam: false },
    prog: { A: ['Gm', 'Gm', 'Eb', 'F'], B: ['Gm', 'Bb', 'Eb', 'D'], C: ['Cm', 'Eb', 'Gm', 'D'], D: ['Gm', 'F', 'Eb', 'D'], E: ['Eb', 'F', 'Gm', 'Gm'] },
    song: S('intro build groove dropA groove2 break build dropB groove bridge build final strip', 'AADABBBADCCAD'),
    loopFrom: 2,
    bass: { drop: ['rolling', 'rolling', 'gallop'], alt: ['rolling'], groove: ['rolling', 'offbeat'] },
    motif: [
      [[0, 67, 1], [3, 67, 1], [6, 70, 1], [8, 67, 2], [12, 74, 2]],
      [[0, 67, 1], [3, 70, 1], [6, 74, 1], [8, 75, 4]],
      [[0, 75, 1], [3, 74, 1], [6, 70, 1], [8, 67, 4], [14, 70, 2]],
      [[0, 74, 2], [4, 69, 2], [8, 66, 4], [12, 62, 4]],
    ],
    motif2: [
      [[0, 79, 1], [2, 79, 1], [4, 82, 1], [6, 79, 1], [8, 86, 2], [12, 82, 2]],
      [[0, 79, 1], [2, 82, 1], [4, 84, 1], [6, 82, 1], [8, 79, 4]],
      [[0, 82, 1], [2, 79, 1], [4, 75, 1], [6, 79, 1], [8, 74, 4]],
      [[0, 78, 2], [4, 74, 2], [8, 69, 2], [12, 66, 4]],
    ],
    bridge: [
      [[0, 72, 4], [4, 75, 4], [8, 79, 8]],
      [[0, 75, 4], [4, 79, 4], [8, 82, 8]],
      [[0, 79, 8], [8, 74, 8]],
      [[0, 74, 8], [8, 78, 8]],
    ],
  },
  {
    id: 'deadline-rush', name: 'Deadline Rush', blurb: '180 BPM hard drive in E minor',
    bpm: 180, groove: 'hard', lead: 'saw',
    kit: { kick: 'gabber', pad: 'none', hat: 'metal', arp: 'octave', arpWave: 'sawtooth', echo: 2, space: 0.1 },
    prog: { A: ['Em', 'C', 'G', 'D'], B: ['Am', 'C', 'Em', 'B'], C: ['C', 'D', 'Em', 'Em'], D: ['Em', 'G', 'D', 'C'], E: ['Am', 'B', 'Em', 'D'] },
    song: S('intro build dropA dropA2 break build dropB groove bridge build final final2 strip', 'AAADBBADCCAEA'),
    loopFrom: 2,
    bass: { drop: ['gallop', 'gallop'], alt: ['gallop', 'stab'], groove: ['stab', 'rolling'] },
    motif: [
      [[0, 76, 2], [2, 79, 2], [4, 83, 2], [6, 79, 2], [8, 76, 4], [12, 74, 4]],
      [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 71, 4]],
      [[0, 74, 2], [2, 79, 2], [4, 83, 4], [8, 81, 4], [12, 79, 4]],
      [[0, 78, 4], [4, 74, 4], [8, 69, 4], [12, 66, 4]],
    ],
    motif2: [
      [[0, 88, 1], [2, 86, 1], [4, 83, 1], [6, 86, 1], [8, 88, 2], [10, 91, 2], [12, 88, 4]],
      [[0, 84, 1], [2, 83, 1], [4, 79, 1], [6, 83, 1], [8, 84, 4], [12, 88, 4]],
      [[0, 86, 1], [2, 83, 1], [4, 79, 1], [6, 83, 1], [8, 86, 8]],
      [[0, 86, 2], [2, 85, 2], [4, 81, 2], [6, 78, 2], [8, 75, 8]],
    ],
    bridge: [
      [[0, 72, 8], [8, 74, 8]],
      [[0, 74, 8], [8, 76, 8]],
      [[0, 79, 8], [8, 76, 8]],
      [[0, 76, 16]],
    ],
  },
];

TRACKS.push(...LOOPS);   // the loop library: 23 more, for the other modes and the bosses

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'Dm' / 'Bb' / 'F#' → { root: bass midi 24..35, tri: a close triad voiced around F4–A4 }. */
function parseChord(name) {
  const m = /^([A-G])([b#]?)(m?)$/.exec(name);
  if (!m) throw new Error(`bad chord ${name}`);
  const pc = (PC[m[1]] + (m[2] === 'b' ? 11 : m[2] === '#' ? 1 : 0)) % 12;
  const iv = m[3] ? [0, 3, 7] : [0, 4, 7];
  let best = null;
  for (let base = 48; base <= 72; base += 12) for (let inv = 0; inv < 3; inv++) {
    const notes = iv.map((x, k) => base + pc + x + (k < inv ? 12 : 0)).sort((a, b) => a - b);
    const mean = notes.reduce((a, b) => a + b, 0) / 3;
    if (notes[0] < 60 || notes[2] > 78) continue;
    if (!best || Math.abs(mean - 69) < best.d) best = { d: Math.abs(mean - 69), notes };
  }
  return { root: 24 + pc, tri: best.notes };
}
const chordCache = new WeakMap();
/** Every chord a track's progressions use. */
export function chordsOf(track) {
  if (track.chords) return track.chords;
  if (chordCache.has(track)) return chordCache.get(track);
  const out = {};
  for (const prog of Object.values(track.prog)) for (const n of prog) out[n] ??= parseChord(n);
  chordCache.set(track, out);
  return out;
}

export const trackById = id => TRACKS.find(t => t.id === id) || null;

// lead voices, so songs don't share one sound: the six full tracks keep their own lead; the loops take the next voice
// round the list in order, so no two songs side by side share one. The forest theme has its own five.
export const VOICES = ['saw', 'pluck', 'acid', 'bell', 'brass', 'chip', 'organ', 'glide'];
export const FOREST_VOICES = ['woodwind', 'kalimba', 'guitar', 'ocarina', 'harp'];
/** a track's lead voice (forest: from FOREST_VOICES) */
export function voiceOf(track, forest = false) {
  const i = Math.max(0, TRACKS.indexOf(track));
  if (forest) return track.forestVoice || FOREST_VOICES[i % FOREST_VOICES.length];
  return track.voice || (i < 6 ? track.lead : VOICES[(i - 6 + 3) % VOICES.length]);
}

// stages rotate through every track (two stages each); the tutorials keep the original
const STAGE_ORDER = ['margin-glow', 'paper-cut', 'acid-overprint', 'blackletter', 'deadline-rush', 'wet-ink'];
/** The track that belongs to the level at this index (the first TUTORIALS are the tutorials). */
export const TUTORIALS = 6;
export const stageTrack = index => index < TUTORIALS ? TRACKS[0].id : STAGE_ORDER[(index - TUTORIALS) % STAGE_ORDER.length];

/** The jukebox choice ('stage', or a track id that plays on every stage) → the track to play. */
export const resolveTrack = (choice, index) => trackById(choice) ? choice : stageTrack(index);

const KEY = 'inkline.jukebox';
export function loadJukebox(storage) {
  let v = null;
  try { v = storage?.getItem(KEY) ?? null; } catch { v = null; }
  return v && trackById(v) ? v : 'stage';
}
export function saveJukebox(choice, storage) {
  try { storage?.setItem(KEY, choice); } catch { /* storage blocked */ }
}
