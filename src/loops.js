// The loop library (v3.9): 23 original tracks of 30 to 60 seconds that loop, in six moods, for the puzzle,
// survival and Inkstorm modes and the bosses (any of them can also be picked on the jukebox).
// Each is a short intro and then a three-section loop of 24 bars. The engine re-rolls fills, hats, bass
// patterns and melody variations on every pass, so a loop never plays back exactly the same twice.
// Melodies are written here from each track's own chords and scale by a small seeded melody writer:
// strong beats land on chord tones, the rest step through the scale, phrases end on a held chord tone.

const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = n => { const m = /^([A-G])([b#]?)(m?)$/.exec(n); return { pc: (PC[m[1]] + (m[2] === 'b' ? 11 : m[2] === '#' ? 1 : 0)) % 12, minor: !!m[3] }; };
const chordPcs = n => { const { pc, minor } = pcOf(n); return [pc, (pc + (minor ? 3 : 4)) % 12, (pc + 7) % 12]; };
function seeded(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let a = h >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// rhythms per mood: [step, length] in 16ths, each filling one bar
const RHYTHM = {
  calm: [[[0, 4], [4, 4], [8, 6], [14, 2]], [[0, 6], [6, 2], [8, 8]], [[0, 3], [3, 3], [6, 2], [8, 8]], [[0, 8], [8, 4], [12, 4]]],
  happy: [[[0, 2], [2, 2], [4, 3], [7, 1], [8, 2], [10, 2], [12, 4]], [[0, 1], [2, 1], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 2], [10, 2], [12, 4]]],
  upbeat: [[[0, 2], [2, 2], [4, 2], [6, 2], [8, 3], [11, 1], [12, 4]], [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 1], [1, 1], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]]],
  dark: [[[0, 6], [6, 2], [8, 6], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 8]], [[0, 2], [3, 2], [6, 2], [8, 4], [12, 4]]],
  heavy: [[[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 6], [6, 2], [8, 6], [14, 2]]],
  boss: [[[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 1], [9, 1], [10, 2], [12, 4]], [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]], [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]]],
};

/** Three melodies (motif, motif2, bridge: a bar per chord of progression A) for a track. */
export function writeMelodies({ id, key, mode, mood, prog }) {
  const r = seeded(id), tonic = pcOf(key).pc, scale = SCALE[mode].map(x => (x + tonic) % 12);
  const inScale = m => scale.includes(((m % 12) + 12) % 12);
  const pick = a => a[Math.floor(r() * a.length)];
  const write = (lo, hi, rhythms, held) => {
    let prev = Math.round((lo + hi) / 2);
    return prog.A.map((ch, bar) => {
      const tones = chordPcs(ch), rh = held ? pick([[[0, 8], [8, 8]], [[0, 6], [6, 2], [8, 8]], [[0, 12], [12, 4]]]) : pick(rhythms);
      const last = bar === 3;
      return rh.map(([st, len], k) => {
        const strong = st % 8 === 0 || len >= 4 || (last && k === rh.length - 1);
        let m = prev;
        if (strong) {   // the chord tone nearest the line, inside the range
          let best = null;
          for (let c = lo; c <= hi; c++) if (tones.includes(c % 12) && (!best || Math.abs(c - prev) < Math.abs(best - prev) || (Math.abs(c - prev) === Math.abs(best - prev) && r() < 0.5))) best = c;
          m = best;
          if (m === prev && r() < 0.6) { for (let c = m + 1; c <= hi; c++) if (tones.includes(c % 12)) { m = c; break; } }
        } else {        // step through the scale, leaning back toward the middle
          const dir = prev > (lo + hi) / 2 + 3 ? -1 : prev < (lo + hi) / 2 - 3 ? 1 : (r() < 0.5 ? -1 : 1);
          const steps = r() < 0.75 ? 1 : 2;
          m = prev; let n = 0;
          while (n < steps) { m += dir; if (inScale(m)) n++; }
          m = Math.max(lo, Math.min(hi, m)); while (!inScale(m)) m += m > lo ? -1 : 1;
        }
        prev = m; return [st, m, len];
      });
    });
  };
  const R = RHYTHM[mood];
  return { motif: write(62, 76, R, false), motif2: write(69, 84, R, false), bridge: write(64, 79, R, true) };
}

const SONG = {
  calm: ['intro groove groove2 bridge', 'AABC'],
  happy: ['intro dropA groove dropB', 'AABC'],
  upbeat: ['intro dropA groove dropB', 'AABC'],
  dark: ['intro groove dropA bridge', 'AABC'],
  heavy: ['intro dropA dropA2 dropB', 'AABC'],
  boss: ['build dropA final dropB', 'AABC'],
};
const BASSES = {
  calm: { drop: ['offbeat'], alt: ['offbeat', 'stab'], groove: ['offbeat'] },
  happy: { drop: ['rolling', 'offbeat'], alt: ['stab', 'rolling'], groove: ['offbeat', 'rolling'] },
  upbeat: { drop: ['gallop', 'rolling'], alt: ['rolling', 'stab'], groove: ['rolling'] },
  dark: { drop: ['stab', 'gallop'], alt: ['stab'], groove: ['offbeat', 'stab'] },
  heavy: { drop: ['gallop', 'stab'], alt: ['gallop', 'rolling'], groove: ['stab'] },
  boss: { drop: ['gallop', 'stab'], alt: ['gallop', 'rolling'], groove: ['stab'] },
};

const L = (id, name, mood, bpm, key, A, B, C, groove, lead, kit) => {
  const mode = /m$/.test(key) ? 'minor' : 'major';
  const prog = { A, B, C };
  const [names, progs] = SONG[mood];
  const song = names.split(' ').map((n, k) => ({ name: n, prog: progs[k] }));
  const bass = groove === 'dnb' ? { drop: ['reese', 'rolling'], alt: ['reese', 'offbeat'], groove: ['rolling'] } : BASSES[mood];
  return { id, name, mood, loop: true, blurb: `${bpm} BPM ${mood} loop in ${key.replace(/m$/, ' minor').replace(/^([A-G][b#]?)$/, '$1 major')}`,
    bpm, groove, lead, kit, prog, song, loopFrom: 1, bass, ...writeMelodies({ id, key, mode, mood, prog }) };
};

export const LOOPS = [
  // ---- calm: the puzzles ----
  L('still-water', 'Still Water', 'calm', 112, 'C', ['C', 'Am', 'F', 'G'], ['F', 'G', 'Em', 'Am'], ['Dm', 'F', 'C', 'G'], 'halftime', 'pluck',
    { kick: 'tight', bass: 'square', pad: 'strings', snare: 'clap', arp: 'up', arpWave: 'triangle', perc: 'shaker', echo: 4, space: 0.3, braam: false }),
  L('margin-notes', 'Margin Notes', 'calm', 118, 'G', ['G', 'Em', 'C', 'D'], ['C', 'D', 'Bm', 'Em'], ['Am', 'C', 'G', 'D'], 'four', 'pluck',
    { kick: 'tight', bass: 'sub', pad: 'choir', snare: 'gated', arp: 'octave', arpWave: 'triangle', echo: 3, space: 0.28, braam: false }),
  L('quiet-proof', 'Quiet Proof', 'calm', 114, 'Am', ['Am', 'F', 'C', 'G'], ['Dm', 'Am', 'E', 'Am'], ['F', 'G', 'Am', 'Am'], 'halftime', 'pluck',
    { kick: 'boom', bass: 'square', pad: 'strings', snare: 'gated', arp: 'updown', arpWave: 'triangle', echo: 6, space: 0.32, braam: false }),
  L('paper-lantern', 'Paper Lantern', 'calm', 120, 'F', ['F', 'Dm', 'Bb', 'C'], ['Gm', 'Bb', 'F', 'C'], ['Dm', 'Bb', 'F', 'C'], 'four', 'pluck',
    { kick: 'punch', bass: 'square', pad: 'choir', snare: 'gated', arp: 'updown', arpWave: 'triangle', perc: 'shaker', echo: 4, space: 0.3, braam: false }),
  // ---- tournament rooms: the lobby (calm) and the race (driving); not Cadence songs ----
  { ...L('room-lobby', 'Waiting Room', 'calm', 110, 'Bb', ['Bb', 'Gm', 'Eb', 'F'], ['Eb', 'F', 'Dm', 'Gm'], ['Cm', 'Eb', 'Bb', 'F'], 'halftime', 'pluck',
    { kick: 'boom', bass: 'sub', pad: 'choir', snare: 'clap', arp: 'up', arpWave: 'triangle', perc: 'shaker', echo: 4, space: 0.32, braam: false }), room: true },
  { ...L('room-race', 'Starting Grid', 'upbeat', 160, 'Em', ['Em', 'C', 'G', 'D'], ['Am', 'C', 'Em', 'B'], ['C', 'D', 'Em', 'Em'], 'hard', 'saw',
    { kick: 'punch', bass: 'reese', pad: 'none', snare: 'gated', arp: 'octave', arpWave: 'square', echo: 3, space: 0.16, braam: true }), room: true },
  // ---- happy ----
  L('sunny-serif', 'Sunny Serif', 'happy', 128, 'D', ['D', 'Bm', 'G', 'A'], ['G', 'A', 'F#m', 'Bm'], ['Em', 'G', 'D', 'A'], 'four', 'pluck',
    { kick: 'punch', bass: 'square', pad: 'strings', snare: 'clap', arp: 'up', perc: 'cowbell', swing: 0.1, space: 0.18, braam: false }),
  L('fresh-print', 'Fresh Print', 'happy', 134, 'E', ['E', 'C#m', 'A', 'B'], ['A', 'B', 'G#m', 'C#m'], ['F#m', 'A', 'E', 'B'], 'four', 'saw',
    { kick: 'tight', bass: 'saw', pad: 'choir', snare: 'clap', arp: 'octave', arpWave: 'sawtooth', perc: 'shaker', space: 0.16, braam: false }),
  L('bright-margin', 'Bright Margin', 'happy', 124, 'Bb', ['Bb', 'Gm', 'Eb', 'F'], ['Eb', 'F', 'Dm', 'Gm'], ['Cm', 'Eb', 'Bb', 'F'], 'four', 'pluck',
    { kick: 'boom', bass: 'sub', pad: 'strings', snare: 'gated', arp: 'updown', perc: 'cowbell', swing: 0.15, space: 0.2, braam: false }),
  L('kite-string', 'Kite String', 'happy', 140, 'A', ['A', 'F#m', 'D', 'E'], ['D', 'E', 'C#m', 'F#m'], ['Bm', 'D', 'A', 'E'], 'dnb', 'pluck',
    { kick: 'tight', bass: 'reese', pad: 'strings', snare: 'gated', hat: 'metal', arp: 'up', arpWave: 'triangle', perc: 'shaker', echo: 4, space: 0.22, braam: false }),
  // ---- upbeat: Inkstorm ----
  L('rush-hour', 'Rush Hour', 'upbeat', 165, 'Em', ['Em', 'C', 'G', 'D'], ['Am', 'C', 'Em', 'B'], ['C', 'D', 'Em', 'Em'], 'dnb', 'saw',
    { kick: 'punch', bass: 'reese', pad: 'drone', snare: 'clap', arp: 'updown', arpWave: 'sawtooth', perc: 'shaker', space: 0.16 }),
  L('speed-read', 'Speed Read', 'upbeat', 174, 'F#m', ['F#m', 'D', 'A', 'E'], ['Bm', 'D', 'F#m', 'C#'], ['D', 'E', 'F#m', 'F#m'], 'dnb', 'pluck',
    { kick: 'tight', bass: 'sub', pad: 'strings', snare: 'metal', arp: 'octave', perc: 'none', echo: 4, space: 0.2, braam: false }),
  L('neon-nib', 'Neon Nib', 'upbeat', 132, 'Cm', ['Cm', 'Ab', 'Eb', 'Bb'], ['Fm', 'Ab', 'Cm', 'G'], ['Ab', 'Bb', 'Cm', 'Cm'], 'four', 'acid',
    { kick: 'punch', bass: 'acid', pad: 'choir', snare: 'clap', hat: 'metal', arp: 'up', arpWave: 'sawtooth', perc: 'cowbell', space: 0.12 }),
  L('fast-forward', 'Fast Forward', 'upbeat', 145, 'Gm', ['Gm', 'Eb', 'Bb', 'F'], ['Cm', 'Eb', 'Gm', 'D'], ['Eb', 'F', 'Gm', 'Gm'], 'four', 'saw',
    { kick: 'tight', bass: 'saw', pad: 'strings', snare: 'gated', arp: 'updown', perc: 'shaker', swing: 0.05, space: 0.14 }),
  L('loose-leaf', 'Loose Leaf', 'upbeat', 128, 'Dm', ['Dm', 'Bb', 'F', 'C'], ['Gm', 'Bb', 'Dm', 'A'], ['Bb', 'C', 'Dm', 'Dm'], 'four', 'acid',
    { kick: 'boom', bass: 'acid', pad: 'none', snare: 'clap', arp: 'updown', arpWave: 'triangle', perc: 'shaker', swing: 0.2, space: 0.1, braam: false }),
  // ---- dark: Survival ----
  L('undertow', 'Undertow', 'dark', 120, 'Bm', ['Bm', 'G', 'D', 'F#'], ['Em', 'G', 'Bm', 'F#'], ['G', 'A', 'Bm', 'Bm'], 'halftime', 'saw',
    { kick: 'boom', bass: 'reese', pad: 'drone', snare: 'metal', hat: 'noise', arp: 'none', perc: 'shaker', echo: 6, space: 0.3 }),
  L('blot-out', 'Blot Out', 'dark', 136, 'Fm', ['Fm', 'Db', 'Ab', 'Eb'], ['Bbm', 'Db', 'Fm', 'C'], ['Db', 'Eb', 'Fm', 'Fm'], 'four', 'acid',
    { kick: 'punch', bass: 'sub', pad: 'drone', snare: 'gated', hat: 'metal', arp: 'updown', arpWave: 'sawtooth', space: 0.24 }),
  L('night-press', 'Night Press', 'dark', 150, 'Ebm', ['Ebm', 'B', 'Gb', 'Bb'], ['Abm', 'B', 'Ebm', 'Bb'], ['B', 'Db', 'Ebm', 'Ebm'], 'four', 'saw',
    { kick: 'boom', bass: 'reese', pad: 'choir', snare: 'gated', hat: 'metal', arp: 'octave', perc: 'cowbell', space: 0.22 }),
  L('cold-type', 'Cold Type', 'dark', 126, 'Am', ['Am', 'F', 'Dm', 'E'], ['F', 'G', 'Am', 'E'], ['Dm', 'F', 'Am', 'E'], 'halftime', 'pluck',
    { kick: 'boom', bass: 'square', pad: 'drone', snare: 'gated', hat: 'metal', arp: 'octave', arpWave: 'triangle', echo: 6, space: 0.3, braam: false }),
  // ---- heavy ----
  L('heavy-stock', 'Heavy Stock', 'heavy', 140, 'Dm', ['Dm', 'Bb', 'Gm', 'A'], ['Gm', 'Bb', 'Dm', 'A'], ['Bb', 'C', 'Dm', 'Dm'], 'halftime', 'saw',
    { kick: 'gabber', bass: 'saw', pad: 'drone', snare: 'metal', hat: 'metal', arp: 'up', perc: 'cowbell', echo: 2, space: 0.16 }),
  L('press-break', 'Press Break', 'heavy', 150, 'Em', ['Em', 'C', 'Am', 'B'], ['Am', 'C', 'Em', 'B'], ['C', 'D', 'Em', 'Em'], 'hard', 'acid',
    { kick: 'gabber', bass: 'acid', pad: 'none', snare: 'clap', hat: 'metal', arp: 'up', arpWave: 'sawtooth', perc: 'shaker', echo: 2, space: 0.1 }),
  L('iron-gall', 'Iron Gall', 'heavy', 128, 'Cm', ['Cm', 'Ab', 'Fm', 'G'], ['Fm', 'Ab', 'Cm', 'G'], ['Ab', 'Bb', 'Cm', 'Cm'], 'halftime', 'saw',
    { kick: 'punch', bass: 'reese', pad: 'strings', snare: 'metal', hat: 'metal', arp: 'none', perc: 'cowbell', echo: 3, space: 0.2 }),
  // ---- boss ----
  L('the-brute', 'The Brute', 'boss', 165, 'Fm', ['Fm', 'Db', 'Bbm', 'C'], ['Fm', 'Gb', 'Bbm', 'C'], ['Db', 'Eb', 'Fm', 'C'], 'hard', 'saw',
    { kick: 'gabber', bass: 'reese', pad: 'choir', snare: 'gated', hat: 'metal', arp: 'updown', arpWave: 'sawtooth', echo: 2, space: 0.12 }),
  L('final-proof', 'Final Proof', 'boss', 175, 'Bbm', ['Bbm', 'Gb', 'Db', 'F'], ['Ebm', 'Gb', 'Bbm', 'F'], ['Gb', 'Ab', 'Bbm', 'F'], 'hard', 'acid',
    { kick: 'gabber', bass: 'sub', pad: 'strings', snare: 'metal', hat: 'metal', arp: 'up', perc: 'shaker', echo: 2, space: 0.1 }),
  L('swarm-front', 'Swarm Front', 'boss', 158, 'Gm', ['Gm', 'Eb', 'Cm', 'D'], ['Gm', 'Ab', 'Cm', 'D'], ['Eb', 'F', 'Gm', 'D'], 'dnb', 'saw',
    { kick: 'punch', bass: 'acid', pad: 'drone', snare: 'metal', hat: 'metal', arp: 'octave', arpWave: 'sawtooth', perc: 'none', space: 0.14 }),
];

/** which loops play where */
export const MODE_MUSIC = {
  puzzle: ['still-water', 'margin-notes', 'quiet-proof', 'paper-lantern', 'sunny-serif', 'bright-margin'],
  survival: ['undertow', 'blot-out', 'night-press', 'cold-type'],
  survivalLate: ['heavy-stock', 'iron-gall', 'press-break'],   // the swarm has thickened
  storm: ['rush-hour', 'speed-read', 'neon-nib', 'fast-forward', 'loose-leaf', 'fresh-print', 'kite-string'],
  boss: ['the-brute', 'final-proof', 'swarm-front'],
  room: ['room-lobby', 'room-race'],   // tournament rooms: the lobby, then the race
};
/** tournament room music */
export const ROOM_MUSIC = { lobby: 'room-lobby', race: 'room-race' };

/**
 * The loop for a moment in a mode: 'puzzle' and 'survival' go by the level's place in its list,
 * 'storm' by the run (a fresh pick each run), 'boss' when a Brute walks in, 'survivalLate' once
 * the swarm has thickened.
 */
export function modeTrack(kind, n = 0) {
  const list = MODE_MUSIC[kind];
  return list[((Math.floor(n) % list.length) + list.length) % list.length];
}
/** after this long in a survival run the music turns heavy */
export const SURVIVAL_LATE = 90;
