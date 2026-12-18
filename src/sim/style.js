// The style meter: a rank (D..SSS) built by killing fast and chaining kills, drained by slowing down.
export const RANKS = [
  { letter: 'D', word: 'Drift', at: 0 },
  { letter: 'C', word: 'Crisp', at: 150 },
  { letter: 'B', word: 'Bold', at: 400 },
  { letter: 'A', word: 'Wild', at: 750 },
  { letter: 'S', word: 'Savage', at: 1150 },
  { letter: 'SS', word: 'Sublime', at: 1600 },
  { letter: 'SSS', word: 'Inkstorm', at: 2150 },
];
export const COMBO_WINDOW = 2.5;   // s after a kill to land the next one and keep the combo
const MAX = 2600;

export function createStyle() { return { points: 0, rank: 0, fill: 0, combo: 0, comboT: 0, bestCombo: 0, topRank: 0 }; }

/** One sim step. `speed` = horizontal m/s. Returns events: { type: 'rankUp', rank }. */
export function updateStyle(s, evs, speed, dt) {
  const out = [];
  for (const e of evs) {
    if (e.type === 'death') { Object.assign(s, createStyle(), { bestCombo: s.bestCombo, topRank: s.topRank }); continue; }
    if (e.type === 'kill') {
      s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = COMBO_WINDOW;
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      let pts = 45 + 12 * Math.min(s.combo, 12);
      if (e.via === 'dash' || e.via === 'slam' || e.via === 'stomp') pts += 25;
      if (e.via === 'deflect') pts += 60;   // sending a shot back is the flashiest kill
      if (e.enemy && e.enemy.bonus) pts += 150;   // the risky ones are what gets you to the top
      s.points += pts;
    }
    if (e.type === 'pierce') s.points += 30;
    if (e.type === 'mantle') s.points += 20;
    if (e.type === 'grapple') s.points += 12;
  }
  if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) { s.comboT = 0; s.combo = 0; } }
  // slow play drains the meter; real speed tops it up
  const drain = speed < 6 ? 260 : speed < 13 ? 70 : speed < 18 ? 20 : 8;
  s.points += (Math.max(0, speed - 18) * 1.5 - drain) * dt;
  s.points = Math.max(0, Math.min(MAX, s.points));
  let r = 0; while (r + 1 < RANKS.length && s.points >= RANKS[r + 1].at) r++;
  if (r > s.rank) out.push({ type: 'rankUp', rank: r });
  s.rank = r; s.topRank = Math.max(s.topRank, r);
  const lo = RANKS[r].at, hi = r + 1 < RANKS.length ? RANKS[r + 1].at : MAX;
  s.fill = Math.max(0, Math.min(1, (s.points - lo) / (hi - lo)));
  return out;
}
