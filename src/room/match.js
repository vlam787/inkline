// A tournament room's phases, as one player's copy sees them. Pure: no network, no clock of its own.
//
// The host (the earliest player still here) holds the room's state and sends everyone a full copy ('snap') on every
// change and every 3 seconds. Everyone else sends only their own vote, finished runs, lock-in and style vote, and
// sends them again if the host's copy lacks them, so a lost message heals itself. When the host leaves, the next
// player already has the latest copy and carries on from it: every clock is an absolute time (endsAt), so nothing
// restarts.
//
// Phases: lobby -> vote -> reel -> rules -> race -> podium -> clips (top 3, 3rd to 1st) -> congrats -> style
// (every style pick) -> styleVote -> styleResults -> done. A player who isn't in the room's roster sees 'full'
// (more than 8 in the lobby) or 'closed' (joined after the stage was locked).
import { ROOM, makeCode, buildReel, podium, styleWinners, randomStage } from './rules.js';

const SNAP_EVERY = 3000, REEL_MS = 7500, QUICK_MS = 1500, WAIT_MS = 4000;   // WAIT_MS: how long a newcomer waits for the host's copy
const OPEN = new Set(['lobby', 'vote']);
const blank = () => ({ seq: 0, host: null, phase: 'lobby', raceMins: ROOM.raceDefault, roster: [], names: {}, votes: {}, reel: null, stage: null, endsAt: null,
  bests: {}, locks: {}, standings: null, clips: [], styles: [], i: 0, styleVotes: {}, styleResult: null, next: null });
const copy = o => JSON.parse(JSON.stringify(o));

/** me: my presence key; stages: the stage ids anyone may vote for; creator: I made this room (so, alone, I am its host at once) */
export function createMatch({ me, now = Date.now, rng = Math.random, stages = [], creator = false }) {
  let S = blank(), online = [], lastSnap = -Infinity, joinedAt = null;
  const mine = { vote: null, best: null, lock: null, styleVote: null };
  const keys = () => online.map(p => p.key);
  const here = k => keys().includes(k);
  // The host stays host while it is here, whatever anyone's clock says. A newcomer with no copy of the room yet waits
  // for the host's (it comes within 3 s), unless it is alone. When the host leaves, the earliest roster member still
  // here takes over: every member has the room's copy.
  function hostKey() {
    const ks = keys();
    if (S.host && ks.includes(S.host)) return S.host;
    if (!S.host && S.seq === 0) return (creator && ks.length <= 1) || (joinedAt != null && now() - joinedAt >= WAIT_MS) ? ks[0] ?? null : null;
    return ks.find(k => S.roster.includes(k)) ?? ks[0] ?? null;
  }
  const isHost = () => hostKey() === me;
  const snap = () => { S.seq++; S.host = me; lastSnap = now(); return [['snap', copy(S)]]; };
  const rosterHere = () => S.roster.filter(here);

  function handle(kind, d, from) {
    d = d || {};
    const inRoom = S.roster.includes(from);
    if (kind === 'vote') { if (S.phase === 'vote' && inRoom && stages.includes(d.stage)) { S.votes[from] = d.stage; return true; } return false; }
    if (kind === 'run') { if (S.phase === 'race' && inRoom && d.time > 0 && !(S.bests[from] <= d.time)) { S.bests[from] = d.time; return true; } return false; }
    if (kind === 'lock') {
      if (S.phase !== 'race' || !inRoom || S.locks[from] || !(d.fast > 0) || !(d.styleTime > 0)) return false;
      S.locks[from] = { fast: d.fast, styleTime: d.styleTime };
      if (!(S.bests[from] <= d.fast)) S.bests[from] = d.fast;
      return true;
    }
    if (kind === 'styleVote') { if (S.phase === 'styleVote' && inRoom && S.styles.includes(d.for) && d.for !== from) { S.styleVotes[from] = d.for; return true; } return false; }
    if (from !== me) return false;   // what follows is the host's own
    if (kind === 'settings') { if (S.phase === 'lobby' && ROOM.raceMins.includes(d.raceMins)) { S.raceMins = d.raceMins; return true; } return false; }
    if (kind === 'start') { if (S.phase === 'lobby' && rosterHere().length >= 2) { S.phase = 'vote'; S.endsAt = now() + ROOM.voteMs; return true; } return false; }
    if (kind === 'next') return next();
    return false;
  }

  // the end: a new room for the next round (a room's shared replays are one round's), which everyone moves to together
  function done() { S.phase = 'done'; S.endsAt = null; S.next = { code: makeCode(rng), at: now() + ROOM.backMs, raceMins: S.raceMins }; }
  function next() {
    const p = S.phase;
    if (p === 'podium') { if (S.clips.length) { S.phase = 'clips'; S.i = 0; } else done(); return true; }
    if (p === 'clips') { if (S.i + 1 < S.clips.length) S.i++; else { S.phase = 'congrats'; S.i = 0; } return true; }
    if (p === 'congrats') { if (S.styles.length) { S.phase = 'style'; S.i = 0; } else done(); return true; }
    if (p === 'style') { if (S.i + 1 < S.styles.length) S.i++; else { S.phase = 'styleVote'; S.i = 0; S.endsAt = now() + ROOM.styleVoteMs; } return true; }
    if (p === 'styleResults') { done(); return true; }
    return false;
  }

  function endRace() {
    for (const k of S.roster) if (!S.locks[k] && S.bests[k] > 0) S.locks[k] = { fast: S.bests[k], styleTime: S.bests[k], auto: true };
    S.standings = podium(S.roster.map(k => ({ name: k, time: S.locks[k]?.fast ?? null }))).map(e => ({ key: e.name, time: e.time, place: e.place, dnf: e.dnf }));
    S.clips = S.standings.filter(e => !e.dnf).slice(0, 3).reverse().map(e => e.key);
    S.styles = S.roster.filter(k => S.locks[k]);
    S.phase = 'podium'; S.i = 0; S.endsAt = null;
  }

  /** the host moves on whatever is due; true if anything changed */
  function advance() {
    let changed = false;
    for (let guard = 0; guard < 8; guard++) {
      const t = now(), p = S.phase, due = S.endsAt != null && t >= S.endsAt, rh = rosterHere();
      if (p === 'vote' && (due || (rh.length && rh.every(k => S.votes[k])))) {
        for (const k of S.roster) if (!S.votes[k]) S.votes[k] = randomStage(stages, rng);
        S.reel = buildReel(S.votes, rng); S.stage = S.reel.winner;
        S.phase = 'reel'; S.endsAt = t + (S.reel.quick ? QUICK_MS : REEL_MS);
      } else if (p === 'reel' && due) { S.phase = 'rules'; S.endsAt = t + ROOM.rulesMs; }
      else if (p === 'rules' && due) { S.phase = 'race'; S.endsAt = t + S.raceMins * 60000; }
      else if (p === 'race' && (due || (rh.length && rh.every(k => S.locks[k])))) endRace();
      else if (p === 'styleVote') {
        const voters = rh.filter(k => S.styles.some(s => s !== k));
        if (!due && !(voters.length && voters.every(k => S.styleVotes[k]))) break;
        S.styleResult = styleWinners(S.styleVotes, S.styles); S.phase = 'styleResults'; S.endsAt = null;
      } else break;
      changed = true;
    }
    return changed;
  }

  /** what I sent that the host's copy doesn't have yet */
  function heal() {
    const out = [];
    if (S.phase === 'vote' && mine.vote && S.votes[me] !== mine.vote) out.push(['vote', { stage: mine.vote }]);
    if (S.phase === 'race') {
      if (mine.best && !(S.bests[me] <= mine.best)) out.push(['run', { time: mine.best }]);
      if (mine.lock && !S.locks[me]) out.push(['lock', mine.lock]);
    }
    if (S.phase === 'styleVote' && mine.styleVote && S.styleVotes[me] !== mine.styleVote) out.push(['styleVote', { for: mine.styleVote }]);
    return out;
  }

  return {
    get state() {
      const phase = !S.roster.includes(me) && S.roster.length ? (OPEN.has(S.phase) ? 'full' : 'closed') : S.phase;
      const myName = (online.find(p => p.key === me)?.meta?.name || '').toLowerCase();
      const dupName = !S.roster.includes(me) && !!myName && S.roster.some(k => (S.names[k] || '').toLowerCase() === myName);
      return { ...S, phase, dupName };
    },
    get online() { return online.slice(); },
    me, isHost, hostKey,
    /** the room's players changed (presence, in join order) */
    setPlayers(list) {
      online = list.slice();
      if (joinedAt == null) joinedAt = now();
      if (!isHost()) return [];
      if (OPEN.has(S.phase)) {
        // players already in keep their places; a newcomer joins the end, unless their name is already taken
        const nameOf = k => String(online.find(p => p.key === k)?.meta?.name || k);
        const taken = new Set(), roster = [];
        for (const k of [...S.roster.filter(here), ...keys().filter(k => !S.roster.includes(k))]) {
          const n = nameOf(k).toLowerCase();
          if (taken.has(n)) continue;
          taken.add(n); roster.push(k);
        }
        S.roster = roster.slice(0, ROOM.max);
        for (const k of S.roster) S.names[k] = nameOf(k);
      }
      advance();
      return snap();
    },
    /** a message from the room */
    apply(event, data, from) {
      if (event === 'snap') {
        const firstCopy = !S.host && S.seq === 0 && data?.host === from;   // a newcomer takes the first copy from the host it names
        // two hosts (each was alone for a moment): the bigger room wins, then the smaller key; both sides pick the same
        if (S.host === me && data?.host === from && from !== me && Array.isArray(data.roster)) {
          const theirs = data.roster.length > S.roster.length || (data.roster.length === S.roster.length && from < me);
          if (!theirs) return [];
          S = { ...blank(), ...copy(data) }; lastSnap = now();
          return heal();
        }
        if (from === me || (from !== hostKey() && !firstCopy) || !data || typeof data !== 'object') return [];
        S = { ...blank(), ...copy(data) }; lastSnap = now();
        return heal();
      }
      if (!isHost()) return [];
      return handle(event, data, from) ? (advance(), snap()) : [];
    },
    /** something I did: vote {stage}, run {time}, lock {fast, styleTime}, styleVote {for}; host only: settings {raceMins}, start, next */
    act(kind, data = {}) {
      if (kind === 'vote') mine.vote = data.stage;
      if (kind === 'run' && data.time > 0 && !(mine.best <= data.time)) mine.best = data.time;
      if (kind === 'lock') mine.lock = { fast: data.fast, styleTime: data.styleTime };
      if (kind === 'styleVote') mine.styleVote = data.for;
      if (isHost()) return handle(kind, data, me) ? (advance(), snap()) : [];
      return ['vote', 'run', 'lock', 'styleVote'].includes(kind) ? [[kind, data]] : [];
    },
    /** call often: the host moves on whatever is due, and sends its regular copy */
    tick() {
      if (!isHost()) return [];
      if (advance() || now() - lastSnap >= SNAP_EVERY) return snap();
      return [];
    },
  };
}
