// The online leaderboard: a thin client for a Supabase table `runs` (see supabase.sql). No SDK, just fetch.
// Every call resolves to { ok, ... } and never throws, so the game plays the same when it is offline.
import { LEVELS } from './sim/levels.js';

const IDS = new Set(LEVELS.map(l => l.id));
/** Player names: letters, digits, space, _ and -, at most 16, collapsed spaces. '' = not usable. */
export function cleanName(raw) {
  return String(raw ?? '').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
}

export function createBoard(cfg, fetchImpl = globalThis.fetch) {
  const url = (cfg && cfg.supabaseUrl || '').replace(/\/+$/, ''), key = cfg && cfg.supabaseKey || '';
  const enabled = !!(url && key && fetchImpl);
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  return {
    enabled,
    /** fastest runs on a level, one row per name */
    async top(level, limit = 10) {
      if (!enabled) return { ok: false, rows: [], reason: 'off' };
      const q = new URLSearchParams({ select: 'name,time,medal,rank,combo', level: `eq.${level}`, order: 'time.asc', limit: String(limit * 5) });
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs?${q}`, { headers });
        if (!res.ok) return { ok: false, rows: [], reason: 'offline' };
        const seen = new Set(), rows = [];
        for (const r of (await res.json()) || []) {
          if (typeof r.time !== 'number' || seen.has(r.name)) continue;
          seen.add(r.name); rows.push(r);
          if (rows.length >= limit) break;
        }
        return { ok: true, rows };
      } catch { return { ok: false, rows: [], reason: 'offline' }; }
    },
    /** post a finished run */
    async submit({ level, name, time, medal = null, rank = null, combo = 0 }) {
      if (!enabled) return { ok: false, reason: 'off' };
      const n = cleanName(name);
      if (!n || !IDS.has(level) || !(time > 0 && time < 3600)) return { ok: false, reason: 'invalid' };
      const row = { level, name: n, time: Math.round(time * 1000) / 1000, medal, rank, combo: Math.max(0, Math.min(999, combo | 0)) };
      try {
        const res = await fetchImpl(`${url}/rest/v1/runs`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
        return res.ok ? { ok: true } : { ok: false, reason: 'rejected' };
      } catch { return { ok: false, reason: 'offline' }; }
    },
  };
}
