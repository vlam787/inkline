// Tournament rooms: the fixed rules and the pure sums behind them (room codes, the stage reel, the podium and
// the style vote). No network, no screen: the room's phases (match.js) and views use these.

/** room code letters: no 0/O, 1/I/L, so a code read out loud or off a screen can't be mistyped */
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeCode = (rng = Math.random) => Array.from({ length: 5 }, () => CODE_CHARS[Math.min(CODE_CHARS.length - 1, Math.floor(rng() * CODE_CHARS.length))]).join('');
export const isCode = s => typeof s === 'string' && s.length === 5 && [...s.toUpperCase()].every(c => CODE_CHARS.includes(c));

export const ROOM = { max: 8, raceMins: [5, 10, 15], raceDefault: 10, voteMs: 30000, styleVoteMs: 30000, rulesMs: 5000, finishUpMs: 300000, clipWaitMs: 8000, backMs: 12000 };   // backMs: the pause on 'done' before everyone moves to the next room
/** the two rules shown before the race */
export const RULES = ['Your fastest time is submitted automatically', 'Try to make a stylish, creative run'];

const SLOTS = 40, LAND_FROM = 30, LAND_SPAN = 8;
const pick = (n, rng) => Math.min(n - 1, Math.floor(rng() * n));

/** a random stage from the list (the Random button, and anyone who doesn't vote) */
export const randomStage = (ids, rng = Math.random) => ids[pick(ids.length, rng)];

/**
 * The stage reel. votes: { name: stageId }. Each voted stage gets slots in proportion to its votes (at least one),
 * 40 in all, shuffled; the winner is drawn by vote weight and the reel lands on one of its slots, 30 to 37 in, so
 * it visibly travels. A unanimous vote is a quick spin. { slots, land, winner, quick }
 */
export function buildReel(votes, rng = Math.random) {
  const count = new Map();
  for (const s of Object.values(votes)) if (s) count.set(s, (count.get(s) || 0) + 1);
  const stages = [...count.keys()], total = [...count.values()].reduce((a, b) => a + b, 0);
  if (!stages.length) return null;
  if (stages.length === 1) return { slots: Array(SLOTS).fill(stages[0]), land: LAND_FROM + 4, winner: stages[0], quick: true };
  const n = new Map(stages.map(s => [s, Math.max(1, Math.round(SLOTS * count.get(s) / total))]));
  const top = () => stages.reduce((a, b) => (n.get(b) > n.get(a) ? b : a));
  let sum = [...n.values()].reduce((a, b) => a + b, 0);
  while (sum > SLOTS) { const t = top(); n.set(t, n.get(t) - 1); sum--; }
  while (sum < SLOTS) { const t = stages.reduce((a, b) => (count.get(b) > count.get(a) ? b : a)); n.set(t, n.get(t) + 1); sum++; }
  const slots = stages.flatMap(s => Array(n.get(s)).fill(s));
  for (let i = slots.length - 1; i > 0; i--) { const j = pick(i + 1, rng); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  let r = rng() * total, winner = stages[stages.length - 1];
  for (const s of stages) { r -= count.get(s); if (r < 0) { winner = s; break; } }
  const near = []; for (let i = LAND_FROM; i < LAND_FROM + LAND_SPAN; i++) if (slots[i] === winner) near.push(i);
  let land;
  if (near.length) land = near[pick(near.length, rng)];
  else {   // move one of the winner's slots into the landing zone
    land = LAND_FROM + pick(LAND_SPAN, rng);
    const from = slots.indexOf(winner); [slots[from], slots[land]] = [slots[land], slots[from]];
  }
  return { slots, land, winner, quick: false };
}

/** the race's standings: fastest first, ties share a place, anyone with no time is DNF at the bottom */
export function podium(entries) {
  const done = entries.filter(e => typeof e.time === 'number' && e.time > 0).sort((a, b) => a.time - b.time);
  const out = []; let place = 0, prev = null;
  done.forEach((e, i) => { if (prev === null || Math.abs(e.time - prev) > 1e-6) place = i + 1; prev = e.time; out.push({ name: e.name, time: e.time, place, dnf: false }); });
  for (const e of entries) if (!done.includes(e)) out.push({ name: e.name, time: null, place: null, dnf: true });
  return out;
}

/** the style vote: votes { voter: name } (anyone in the room may vote, DNF too), own votes and votes for anyone with no style run dropped. Only the top is named;
 *  on a tie every tied name. { tally: [{ name, votes }] (most first, then play order), winners } */
export function styleWinners(votes, players) {
  const n = new Map(players.map(p => [p, 0]));
  for (const [voter, who] of Object.entries(votes)) if (voter !== who && n.has(who)) n.set(who, n.get(who) + 1);
  const tally = players.map((name, i) => ({ name, votes: n.get(name), i })).sort((a, b) => b.votes - a.votes || a.i - b.i).map(({ name, votes }) => ({ name, votes }));
  const best = tally[0]?.votes || 0;
  return { tally, winners: best ? tally.filter(t => t.votes === best).map(t => t.name) : [] };
}

/** the two runs a player shares: the fastest the room counted (the host may have missed a faster one that finished as
 *  the clock ran out, so share the one it has), and the style pick; with no lock-in, the fastest for both */
export function pickShared(runs, lock) {
  if (!runs.length) return null;
  const fastest = runs.reduce((a, b) => (b.time < a.time ? b : a));
  const near = t => runs.find(r => Math.abs(r.time - t) < 1e-6);
  const fast = (lock && near(lock.fast)) || fastest;
  const style = (lock && !lock.auto && near(lock.styleTime)) || fast;
  return { fast, style };
}

/** the longest a clip can hold the show (its length plus a moment), so a hidden or frozen screen can't stall it */
export const clipCeilingMs = secs => Math.max(0, secs) * 1000 + 1500;

/** every stage and puzzle anyone may vote for, labelled the way the menu numbers them: tutorials T1, T2…,
 *  stages 1, 2…, the race by its name, practice puzzles Pr1…, puzzles P1… */
export function roomStages(levels, puzzles) {
  let t = 0, s = 0, pr = 0, p = 0;
  return [
    ...levels.map(l => ({ id: l.id, label: l.tutorial ? `T${++t} · ${l.name}` : l.race ? l.name : `${++s} · ${l.name}` })),
    ...puzzles.map(q => ({ id: q.id, label: q.puzzle?.practice ? `Pr${++pr} · ${q.name}` : `P${++p} · ${q.name}` })),
  ];
}
