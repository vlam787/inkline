// Coins from play, capped so a short course can't be farmed: a run pays by the course's length, repeats of the
// same course (or song) pay less each day, and everything from play stops at DAY_CAP a day (the Ink Well).
// First clears, medals and puzzle clears are one-time rewards instead (goals.js); they don't count toward the cap.
// The day's counters live in the wallet (w.earn) and start over each local day.
import { dayKey } from './rewards.js';

export const DAY_CAP = 250;
export const PB_BONUS = 15, PB_MIN = 0.1, PB_PER_DAY = 3;
export const CADENCE_PAY = { D: 10, C: 20, B: 30, A: 45, S: 60 };

/** today's counters, fresh if the day changed */
function today(w, date) {
  const day = dayKey(date);
  if (!w.earn || w.earn.day !== day) w.earn = { day, total: 0, runs: {}, pbs: {}, songs: {}, modes: {} };
  return w.earn;
}
/** coins left in today's well */
export const wellLeft = (w, date = new Date()) => Math.max(0, DAY_CAP - today(w, date).total);
/** pay parts ([{ what, coins }]) into the wallet, up to the cap: { coins, parts, capped, left } */
function pay(w, E, parts) {
  const want = parts.reduce((n, p) => n + p.coins, 0), room = Math.max(0, DAY_CAP - E.total), coins = Math.min(want, room);
  E.total += coins; w.coins = (w.coins | 0) + coins;
  return { coins, parts: parts.filter(p => p.coins > 0), capped: want > room || room === 0, left: DAY_CAP - E.total };
}
// the nth repeat of the day: full for the first `full`, half for the next `half`, then nothing
const repeatShare = (n, full, half) => n < full ? 1 : n < full + half ? 0.5 : 0;
// each replay of a course the same day pays this much of the one before, so a course gives about 5x its first run a day
export const RUN_FADE = 0.8;

/** a finished stage run: { course, gold (the gold time), time, prev (the best before this run, or null) } */
export function earnRun(w, { course, gold, time, prev }, date = new Date()) {
  const E = today(w, date), n = E.runs[course] | 0;
  E.runs[course] = n + 1;
  const parts = [{ what: 'run', coins: Math.floor(Math.floor(gold / 2) * RUN_FADE ** n) }];
  if (prev != null && time <= prev - PB_MIN + 1e-9 && (E.pbs[course] | 0) < PB_PER_DAY) { E.pbs[course] = (E.pbs[course] | 0) + 1; parts.push({ what: 'best', coins: PB_BONUS }); }
  return pay(w, E, parts);
}

/** a finished Cadence song: { song, grade, assist, failed } */
export function earnCadence(w, { song, grade, assist = false, failed = false }, date = new Date()) {
  const E = today(w, date);
  if (failed || !CADENCE_PAY[grade]) return pay(w, E, []);
  const n = E.songs[song] | 0; E.songs[song] = n + 1;
  return pay(w, E, [{ what: 'song', coins: Math.floor(CADENCE_PAY[grade] * repeatShare(n, 1, 1) * (assist ? 0.5 : 1)) }]);
}

/** a Survival or Inkstorm run of secs: 1 coin per 5 s after the first 30, and only the day's best run in each mode pays */
export function earnSurvive(w, { mode, secs }, date = new Date()) {
  const E = today(w, date), worth = s => Math.max(0, Math.floor((s - 30) / 5));
  const had = E.modes[mode] || 0;
  if (secs <= had) return pay(w, E, []);
  E.modes[mode] = secs;
  return pay(w, E, [{ what: 'time', coins: worth(secs) - worth(had) }]);
}
