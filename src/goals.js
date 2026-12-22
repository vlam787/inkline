// One-time star goals: an Ace on each stage (tutorials, stages and the One Line race) and an S rank on each
// Cadence song with Assist off, a star each. They're read straight from the saves, so goals met before stars
// existed pay out too. Each goal has a name (ace:<stage>, srank:<song>) kept in the wallet's paid list and, for a
// board name, in the server's claims table, so no goal pays twice, on any device.
import { LEVELS } from './sim/levels.js';
import { TRACKS } from './tracks.js';
import { medalFor, loadBest } from './sim/run.js';
import { loadCadenceBest } from './sim/cadence.js';
import { PUZZLES } from './sim/puzzles.js';

const sRank = b => (b.grade || (Number.isFinite(b.acc) && b.acc >= 0.93 ? 'S' : null)) === 'S' && !b.assist;

/** every star goal met in these saves: [{ id, label, stars }] */
export function starGoals(storage) {
  const out = [];
  for (const l of LEVELS) {
    if (!l.medals) continue;
    const b = loadBest(l.id, storage);
    if (b && (b.medal === 'ace' || medalFor(b.time, l.medals) === 'ace')) out.push({ id: `ace:${l.id}`, label: `Ace on ${l.name}`, stars: 1 });
  }
  for (const t of TRACKS.filter(t => !t.room)) {
    const b = loadCadenceBest(t.id, storage);
    if (b && sRank(b)) out.push({ id: `srank:${t.id}`, label: `S rank on ${t.name}`, stars: 1 });
  }
  return out;
}
/**
 * one-time coins met in these saves: a first clear 40; a stage's best medal is worth 20 / 30 / 50 / 80 in all (Bronze to Ace),
 * paid a step at a time, so each step up pays only the difference (Gold to Ace: 30); a puzzle clear 60 (Practice 20)
 */
export const CLEAR_COINS = 40, MEDAL_COINS = { bronze: 20, silver: 30, gold: 50, ace: 80 }, PUZZLE_COINS = { challenge: 60, practice: 20 };
const MEDALS = ['bronze', 'silver', 'gold', 'ace'], MEDAL_NAME = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', ace: 'Ace' };
export function coinGoals(storage) {
  const out = [];
  for (const l of LEVELS) {
    if (!l.medals) continue;
    const b = loadBest(l.id, storage); if (!b) continue;
    out.push({ id: `clear:${l.id}`, label: `First clear of ${l.name}`, stars: 0, coins: CLEAR_COINS });
    const m = b.medal === 'ace' ? 'ace' : medalFor(b.time, l.medals) || b.medal;
    const reached = m ? MEDALS.slice(0, MEDALS.indexOf(m) + 1) : [];
    reached.forEach((k, i) => out.push({ id: `medal:${l.id}:${k}`, stage: l.id, medal: k, label: `${MEDAL_NAME[k]} on ${l.name}`, stars: 0, coins: MEDAL_COINS[k] - (i ? MEDAL_COINS[reached[i - 1]] : 0) }));
  }
  for (const p of PUZZLES) {
    if (!loadBest(p.id, storage)) continue;
    const practice = !!p.puzzle?.practice;
    out.push({ id: `pclear:${p.id}`, label: `${practice ? 'Practice' : 'Puzzle'} cleared: ${p.name}`, stars: 0, coins: practice ? PUZZLE_COINS.practice : PUZZLE_COINS.challenge });
  }
  return out;
}
/** the goals that belong to one stage or puzzle (its clear, medals and Ace star, or its puzzle clear), to pay on its results */
const LEVEL_KINDS = new Set(['clear', 'medal', 'ace', 'pclear']);
export const goalsFor = (goals, levelId) => goals.filter(g => { const [k, id] = g.id.split(':'); return LEVEL_KINDS.has(k) && id === levelId; });
const isPaid = (w, id) => Array.isArray(w.paid) && w.paid.includes(id);
/** the goals met but not yet paid */
export const unpaidGoals = (w, storage) => [...starGoals(storage).map(g => ({ coins: 0, ...g })), ...coinGoals(storage)].filter(g => !isPaid(w, g.id));

/**
 * pay goals into the wallet: { ok, stars, coins, paid: [goals that paid] }. With a board name the server is asked first:
 * goals it already had (paid on another device) are marked paid here but pay nothing. Offline: nothing changes.
 * local: a tester's computer, which never writes to the server.
 */
export async function payGoals(w, goals, { board, name, local = false }) {
  if (!goals.length) return { ok: true, stars: 0, coins: 0, paid: [] };
  let fresh = new Set(goals.map(g => g.id));
  if (name && !local && board?.enabled) {
    const r = await board.claimMany(name, goals.map(g => g.id));
    if (!r.ok) return { ok: false, stars: 0, coins: 0, paid: [] };
    fresh = new Set(r.fresh);
  }
  const paid = goals.filter(g => fresh.has(g.id)), stars = paid.reduce((n, g) => n + (g.stars || 0), 0), coins = paid.reduce((n, g) => n + (g.coins || 0), 0);
  w.paid = [...(w.paid || []), ...goals.map(g => g.id).filter(id => !isPaid(w, id))];
  w.stars = (w.stars | 0) + stars; w.coins = (w.coins | 0) + coins;
  return { ok: true, stars, coins, paid };
}
