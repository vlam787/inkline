const ORDER = ['ace', 'gold', 'silver', 'bronze'];

export function medalFor(time, medals) {
  for (const m of ORDER) if (time <= medals[m] + 1e-9) return m;
  return null;
}

const key = id => `inkline.best.${id}`;

export function loadBest(id, storage) {
  try {
    const raw = storage && storage.getItem(key(id));
    if (!raw) return null;
    const o = JSON.parse(raw);
    return typeof o.time === 'number' ? { time: o.time, medal: o.medal ?? null } : null;
  } catch { return null; }
}

export function saveBest(id, time, medal, storage) {
  try {
    const cur = loadBest(id, storage);
    if (cur && cur.time <= time) return false;
    storage.setItem(key(id), JSON.stringify({ time, medal }));
    return true;
  } catch { return false; }
}
