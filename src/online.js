// The online leaderboard: a thin client for a Supabase table `runs` (see supabase.sql). No SDK, just fetch.
// Every call resolves to { ok, ... } and never throws, so the game plays the same when it is offline.
import { LEVELS } from './sim/levels.js';
import { parseGhost } from './sim/ghost.js';
import { PUZZLES } from './sim/puzzles.js';
import { ARENAS } from './sim/survival.js';
import { STORMS } from './sim/inkstorm.js';
import { TRACKS } from './tracks.js';
import { isCode } from './room/rules.js';

const IDS = new Set(LEVELS.map(l => l.id));

// Survival and Inkstorm boards rank the longest time survived; Cadence boards rank the score (kept in the time column
// as score / 100, so it fits the table as it is). Neither carries a replay.
const SURVIVE_IDS = new Set([...ARENAS, ...STORMS].map(l => l.id)), SCORE_IDS = new Set(TRACKS.filter(t => !t.room).map(t => `cadence-${t.id}`));   // room music isn't a Cadence song
/** 'time' (fastest first), 'survive' (longest first) or 'score' (highest first) */
export const boardKind = id => SURVIVE_IDS.has(id) ? 'survive' : SCORE_IDS.has(id) ? 'score' : 'time';
const ASSIST = 'bronze';   // a Cadence run with the assist on is marked in the (otherwise unused) medal column
const IDS_ALL = new Set([...IDS, ...PUZZLES.map(p => p.id), ...SURVIVE_IDS, ...SCORE_IDS]);
/** A stage whose board was started afresh (after a fix that changed what times are possible) posts under a new name;
 *  the old runs stay in the table, just no longer shown. The stage id itself never changes. */
const BOARD_OF = { switchback: 'switchback.2', 'one-line': 'one-line.2' };   // .2: a fresh board after the course changed
export const boardOf = id => BOARD_OF[id] || id;
/** Player names: letters, digits, space, _ and -, at most 16, collapsed spaces. '' = not usable. */
export function cleanName(raw) {
  return String(raw ?? '').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
}

/** whole days since an ISO date (how long a 1st place time has held), never below 0; null for a missing or bad date */
export function heldDays(iso, now = new Date()) {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86400000));
}

/** the words on the 1st place row: 'held today', 'held 1 day', 'held 12 days'; '' with no count */
export function heldLabel(days) {
  if (days == null) return '';
  return days === 0 ? 'held today' : `held ${days} day${days === 1 ? '' : 's'}`;
}

/** the buttons a leaderboard row gets (pos counts from 0): any run with a replay can be raced, and watched in first person
 *  unless it is 1st place, so the record's exact play can't simply be copied (its ghost can still be raced) */
export function rowActions(pos, row, kind) {
  if (kind !== 'time' || !row.hasGhost) return [];
  return pos === 0 ? ['race'] : ['race', 'watch'];
}

export function createBoard(cfg, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const url = (cfg && cfg.supabaseUrl || '').replace(/\/+$/, ''), key = cfg && cfg.supabaseKey || '';
  const enabled = !!(url && key && fetchImpl);
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  return {
    enabled,
    /** fastest runs on a level, one row per name */
    async top(level, limit = 10) {
      if (!enabled) return { ok: false, rows: [], reason: 'off' };
      const kind = boardKind(level);
      const q = new URLSearchParams({ select: 'id,name,time,medal,rank,combo,created_at,gv:ghost->v', level: `eq.${boardOf(level)}`, order: kind === 'time' ? 'time.asc,created_at.asc' : 'time.desc,created_at.asc', limit: String(limit * 5) });
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs?${q}`, { headers });
        if (!res.ok) return { ok: false, rows: [], reason: 'offline' };
        const seen = new Map(), rows = [];
        for (const r of (await res.json()) || []) {
          if (typeof r.time !== 'number') continue;
          const had = seen.get(r.name);
          if (had) {   // the same run posted again with its replay (old runs filled in): show the copy that has it
            if (kind === 'time' && !had.hasGhost && r.gv != null && Math.abs(had.time - r.time) < 1e-3) { had.id = r.id; had.hasGhost = true; }
            if (Math.abs(had.time - r.time) < 1e-3 && r.created_at && (!had.at || r.created_at < had.at)) had.at = r.created_at;   // held since the first post of it
            continue;
          }
          const { gv, created_at, ...row } = r;
          if (kind === 'score') { row.score = Math.round(row.time * 100); row.assist = row.medal === ASSIST; row.medal = null; }
          const out = { ...row, at: created_at || null, hasGhost: kind === 'time' && gv != null };
          seen.set(r.name, out); rows.push(out);
        }
        return { ok: true, rows: rows.slice(0, limit) };
      } catch { return { ok: false, rows: [], reason: 'offline' }; }
    },
    /**
     * Fill in replays for runs posted without one (puzzle runs before v4.35): for each of `name`'s posted bests that
     * has no replay, re-post it with the replay this browser saved, but only when that replay is the same run (same time).
     * bestOf(id) -> { time, medal } | null and ghostOf(id) -> ghost | null read this browser's saves. Returns the level ids filled.
     */
    async backfill(name, ids, bestOf, ghostOf) {
      const n = cleanName(name || '');
      if (!enabled || !n) return [];
      const want = ids.filter(id => boardKind(id) === 'time' && IDS_ALL.has(id) && ghostOf(id) && bestOf(id));
      if (!want.length) return [];
      const idOf = new Map(want.map(id => [boardOf(id), id]));
      const q = new URLSearchParams({ select: 'level,time,gv:ghost->v', name: `eq.${n}`, level: `in.(${[...idOf.keys()].join(',')})`, order: 'time.asc', limit: '500' });
      let rows;
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs?${q}`, { headers });
        if (!res.ok) return [];
        rows = (await res.json()) || [];
      } catch { return []; }
      const top = new Map();   // board -> { time, ghost } of the fastest posted run
      for (const r of rows) {
        if (typeof r.time !== 'number') continue;
        const t = top.get(r.level);
        if (!t || r.time < t.time - 1e-3) top.set(r.level, { time: r.time, ghost: r.gv != null });
        else if (Math.abs(r.time - t.time) < 1e-3 && r.gv != null) t.ghost = true;
      }
      const filled = [];
      for (const [bd, t] of top) {
        const id = idOf.get(bd); if (!id || t.ghost) continue;
        const best = bestOf(id), g = ghostOf(id);
        if (!best || !g || Math.abs(best.time - t.time) > 0.01 || Math.abs(g.time - t.time) > 0.05) continue;   // the saved replay is another run
        const r = await this.submit({ level: id, name: n, time: t.time, medal: best.medal ?? null, ghost: g });
        if (r.ok) filled.push(id);
      }
      return filled;
    },
    /** post a finished run */
    async submit({ level, name, time, medal = null, rank = null, combo = 0, ghost = null, score = 0, assist = false }) {
      if (!enabled) return { ok: false, reason: 'off' };
      const n = cleanName(name), kind = boardKind(level);
      if (kind === 'score') { time = score / 100; medal = assist ? ASSIST : null; }
      if (kind === 'survive') time = Math.min(time, 3599.9);
      if (kind !== 'time') ghost = null;
      if (!n || !IDS_ALL.has(level) || !(time > 0 && time < 3600)) return { ok: false, reason: 'invalid' };
      const row = { level: boardOf(level), name: n, time: Math.round(time * 1000) / 1000, medal, rank, combo: Math.max(0, Math.min(999, combo | 0)) };
      const g = ghost && parseGhost(ghost);   // stages and puzzles post their replay, so others can race and watch it
      if (g) row.ghost = { v: g.v, time: g.time, f: g.f, hooks: g.hooks, ...(g.look ? { look: g.look } : {}) };   // the replay, and what the runner wore, so others can race it
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
        return res.ok ? { ok: true } : { ok: false, reason: 'rejected' };
      } catch { return { ok: false, reason: 'offline' }; }
    },
    /** share one of a tournament player's two replays (kind 'fast' or 'style') with the room; sharing again is fine */
    async shareRun({ room, name, kind, level, time, ghost }) {
      if (!enabled) return { ok: false, reason: 'off' };
      const n = cleanName(name), g = ghost && parseGhost(ghost);
      if (!isCode(room) || !n || !['fast', 'style'].includes(kind) || !IDS_ALL.has(level) || !(time > 0 && time < 3600) || !g) return { ok: false, reason: 'invalid' };
      const row = { room: room.toUpperCase(), name: n, kind, level, time: Math.round(time * 1000) / 1000, ghost: { v: g.v, time: g.time, f: g.f, hooks: g.hooks, ...(g.look ? { look: g.look } : {}) } };
      try {
        const res = await fetchImpl(`${url}/rest/v1/room_runs`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
        return res.ok || res.status === 409 ? { ok: true } : { ok: false, reason: 'rejected' };
      } catch { return { ok: false, reason: 'offline' }; }
    },
    /** every replay shared in a room: { ok, runs: [{ name, kind, level, time, ghost }] } (malformed replays dropped) */
    async roomRuns(room) {
      if (!enabled || !isCode(room)) return { ok: false, runs: [] };
      const q = new URLSearchParams({ select: 'name,kind,level,time,ghost', room: `eq.${room.toUpperCase()}`, limit: '40' });
      try {
        const res = await fetchImpl(`${url}/rest/v1/room_runs?${q}`, { headers });
        if (!res.ok) return { ok: false, runs: [] };
        const runs = [];
        for (const r of (await res.json()) || []) { const g = parseGhost(r.ghost); if (g && typeof r.time === 'number') runs.push({ name: r.name, kind: r.kind, level: r.level, time: r.time, ghost: g }); }
        return { ok: true, runs };
      } catch { return { ok: false, runs: [] }; }
    },
    /** has this name posted any run before the time `iso`? { ok, yes } */
    async postedBefore(name, iso) {
      const n = cleanName(name || '');
      if (!enabled || !n) return { ok: false, yes: false };
      const q = new URLSearchParams({ select: 'id', name: `eq.${n}`, created_at: `lt.${iso}`, limit: '1' });
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs?${q}`, { headers });
        if (!res.ok) return { ok: false, yes: false };
        return { ok: true, yes: ((await res.json()) || []).length > 0 };
      } catch { return { ok: false, yes: false }; }
    },
    /** record that name has taken a one-time reward; the claims table refuses a second row: { ok } or { ok: false, reason: 'taken' | 'offline' } */
    async claim(name, reward) {
      const n = cleanName(name || '');
      if (!enabled || !n) return { ok: false, reason: 'offline' };
      try {
        const res = await fetchImpl(`${url}/rest/v1/claims`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify({ name: n, reward }) });
        if (res.ok) return { ok: true };
        return { ok: false, reason: res.status === 409 ? 'taken' : 'offline' };
      } catch { return { ok: false, reason: 'offline' }; }
    },
    /** record several one-time rewards for name at once; the table keeps the ones it already had: { ok, fresh: [the rewards that were new] } */
    async claimMany(name, rewards) {
      const n = cleanName(name || '');
      if (!enabled || !n || !rewards.length) return { ok: false, fresh: [] };
      try {
        const res = await fetchImpl(`${url}/rest/v1/claims?${new URLSearchParams({ on_conflict: 'name,reward' })}`, {
          method: 'POST', headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify(rewards.map(reward => ({ name: n, reward }))),
        });
        if (!res.ok) return { ok: false, fresh: [] };
        return { ok: true, fresh: ((await res.json()) || []).map(r => r.reward) };
      } catch { return { ok: false, fresh: [] }; }
    },
    /** one posted run's ghost, checked and ready to race */
    async ghost(id) {
      if (!enabled) return { ok: false, reason: 'off' };
      if (!/^\d{1,15}$/.test(String(id))) return { ok: false, reason: 'invalid' };
      const q = new URLSearchParams({ select: 'ghost', id: `eq.${id}`, limit: '1' });
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs?${q}`, { headers });
        if (!res.ok) return { ok: false, reason: 'offline' };
        const g = parseGhost(((await res.json()) || [])[0]?.ghost);
        return g ? { ok: true, ghost: g } : { ok: false, reason: 'invalid' };
      } catch { return { ok: false, reason: 'offline' }; }
    },
  };
}
