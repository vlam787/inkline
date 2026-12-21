// Tester mode: everything can be worn, every theme is open, and test stars and coins can be added.
// It is always on when the game is served from this computer (localhost). On the live site it is
// turned on per browser with the tester link (?tester), which asks for the tester phrase, and
// turned off again with ?tester=off.
// Only a hash of the phrase is kept here, so it isn't sitting in the code as plain text. This keeps
// casual players out; it is not real security (anyone can change their own browser's saves).

const KEY = 'inkline.tester';
const PROOF = '62ea7dd5503963c2b414ce1bbb4dce7a10f57ea5edf5f99aec437e3e7d2ccbed';   // sha-256 of 'inkline-tester:' + the phrase
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

async function sha256(text) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}

/** is tester mode on: served from this computer, or unlocked in this browser with the phrase */
export function isTesterOn(hostname = globalThis.location?.hostname, storage = globalThis.localStorage) {
  if (LOCAL.includes(hostname)) return true;
  try { return storage?.getItem(KEY) === PROOF; } catch { return false; }
}

export async function checkPhrase(phrase) {
  try { return await sha256('inkline-tester:' + String(phrase ?? '').trim()) === PROOF; } catch { return false; }
}

/** turns tester mode on in this browser if the phrase is right; says whether it was */
export async function unlockTester(phrase, storage = globalThis.localStorage) {
  if (!(await checkPhrase(phrase))) return false;
  try { storage.setItem(KEY, PROOF); } catch { return false; }
  return true;
}

export function lockTester(storage = globalThis.localStorage) {
  try { storage.removeItem(KEY); } catch { /* nothing saved */ }
}

/** what the address asks for: 'ask' (the tester link), 'off' (?tester=off), or null */
export function testerAsk(search = globalThis.location?.search || '') {
  const q = new URLSearchParams(search);
  if (!q.has('tester')) return null;
  return q.get('tester') === 'off' ? 'off' : 'ask';
}
