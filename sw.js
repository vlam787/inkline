// INKLINE's service worker: it only makes sure every game file is checked with the server.
// GitHub Pages lets a browser keep files for 10 minutes, so right after a push a browser could run
// the new page with old copies of some modules (and fail to start, or ignore the tester link).
// Here each request for the game's own files asks the server first; an unchanged file is a quick
// "not modified", so it costs a round trip, not a download. Nothing is stored for offline use.
// The leaderboard, other sites and anything that isn't a GET pass straight through.
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(Promise.resolve(self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.location.origin + '/')) return;
  e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'follow' }));
});
