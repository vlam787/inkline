import test from 'node:test';
import assert from 'node:assert/strict';
import { createLive, createLocalLive } from '../src/room/live.js';

// a WebSocket stand-in: records what the client sends; the test plays the server
function fakeNet() {
  const net = { sockets: [], timers: [] };
  net.WebSocket = class {
    constructor(u) { this.url = u; this.sent = []; this.readyState = 0; net.sockets.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.(); }); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.readyState = 3; this.closed = true; this.onclose?.(); }
    push(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    last(ev) { return [...this.sent].reverse().find(m => m.event === ev); }
  };
  net.setInterval = (fn, ms) => { net.timers.push({ fn, ms }); return net.timers.length; };
  net.clearInterval = id => { net.timers[id - 1].cleared = true; };
  return net;
}
const tick = () => new Promise(r => setTimeout(r, 0));
async function joined(net, key = 'amy#1a2b', meta = { name: 'amy', at: 1 }) {
  const live = createLive({ url: 'https://abc.supabase.co', key: 'KEY', ...net });
  const ch = live.channel('room-ABCDE', { presenceKey: key });
  const p = ch.join(meta); await tick();
  const ws = net.sockets.at(-1), j = ws.last('phx_join');
  ws.push({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'ok', response: {} } });
  return { ch, ws, res: await p };
}

test('join opens the Realtime socket and sends phx_join with the presence key, then tracks presence', async () => {
  const net = fakeNet(); const { ws, res } = await joined(net);
  assert.equal(res.ok, true);
  assert.equal(ws.url, 'wss://abc.supabase.co/realtime/v1/websocket?apikey=KEY&vsn=1.0.0');
  const j = ws.last('phx_join');
  assert.equal(j.topic, 'realtime:room-ABCDE'); assert.equal(j.payload.config.presence.key, 'amy#1a2b'); assert.equal(j.payload.config.broadcast.self, true);
  const t = ws.last('presence');
  assert.deepEqual(t.payload, { type: 'presence', event: 'track', payload: { name: 'amy', at: 1 } });
});

test('send wraps a broadcast with the sender; on() receives the data and who sent it', async () => {
  const net = fakeNet(); const { ch, ws } = await joined(net);
  ch.send('vote', { stage: 's1' });
  const b = ws.last('broadcast');
  assert.deepEqual(b.payload, { type: 'broadcast', event: 'vote', payload: { from: 'amy#1a2b', data: { stage: 's1' } } });
  const got = []; ch.on('vote', (d, from) => got.push([d, from]));
  ws.push({ topic: 'realtime:room-ABCDE', event: 'broadcast', payload: { type: 'broadcast', event: 'vote', payload: { from: 'bo#9f9f', data: { stage: 's2' } } } });
  assert.deepEqual(got, [[{ stage: 's2' }, 'bo#9f9f']]);
});

test('presence_state then presence_diff give a join-ordered list', async () => {
  const net = fakeNet(); const { ch, ws } = await joined(net);
  const seen = []; ch.onPresence(l => seen.push(l.map(p => p.key)));
  ws.push({ topic: 'realtime:room-ABCDE', event: 'presence_state', payload: { 'bo#2': { metas: [{ name: 'bo', at: 5 }] }, 'amy#1a2b': { metas: [{ name: 'amy', at: 1 }] } } });
  ws.push({ topic: 'realtime:room-ABCDE', event: 'presence_diff', payload: { joins: { 'cy#3': { metas: [{ name: 'cy', at: 9 }] } }, leaves: { 'bo#2': { metas: [{ name: 'bo', at: 5 }] } } } });
  assert.deepEqual(seen, [['amy#1a2b', 'bo#2'], ['amy#1a2b', 'cy#3']]);
  assert.equal(ch.presence()[1].meta.name, 'cy');
});

test('heartbeat every 25 s; leave closes cleanly and stops it', async () => {
  const net = fakeNet(); const { ch, ws } = await joined(net);
  const hb = net.timers.find(t => t.ms === 25000); assert.ok(hb);
  hb.fn(); assert.equal(ws.last('heartbeat').topic, 'phoenix');
  ch.leave();
  assert.ok(ws.last('phx_leave')); assert.ok(ws.closed); assert.ok(hb.cleared);
});

test('a refused join resolves { ok: false }; a socket that closes first is offline', async () => {
  const net = fakeNet();
  const ch = createLive({ url: 'https://abc.supabase.co', key: 'KEY', ...net }).channel('room-ABCDE', { presenceKey: 'a#1' });
  const p = ch.join({ name: 'a', at: 1 }); await tick();
  const ws = net.sockets[0], j = ws.last('phx_join');
  ws.push({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'error', response: { reason: 'nope' } } });
  assert.deepEqual(await p, { ok: false, reason: 'refused' });
  const ch2 = createLive({ url: 'https://abc.supabase.co', key: 'KEY', ...net }).channel('room-ABCDE', { presenceKey: 'a#1' });
  const p2 = ch2.join({ name: 'a', at: 1 }); await tick();
  net.sockets[1].close();
  assert.deepEqual(await p2, { ok: false, reason: 'offline' });
});

test('two local channels see each other\'s sends and presence, and their own sends too', async () => {
  const a = createLocalLive().channel('room-TEST1', { presenceKey: 'a#1' }), b = createLocalLive().channel('room-TEST1', { presenceKey: 'b#2' });
  const got = [], pres = [];
  a.on('hi', (d, from) => got.push(['a', d.n, from])); b.on('hi', (d, from) => got.push(['b', d.n, from]));
  b.onPresence(l => pres.push(l.map(p => p.key).join()));
  assert.equal((await a.join({ name: 'a', at: 1 })).ok, true);
  await b.join({ name: 'b', at: 2 }); await new Promise(r => setTimeout(r, 150));
  assert.equal(pres.at(-1), 'a#1,b#2');
  a.send('hi', { n: 1 }); await new Promise(r => setTimeout(r, 150));
  assert.deepEqual(got.sort(), [['a', 1, 'a#1'], ['b', 1, 'a#1']]);
  a.leave(); await new Promise(r => setTimeout(r, 150));
  assert.equal(pres.at(-1), 'b#2');
  b.leave();
});

test('a join with no answer gives up after 10 s instead of hanging', async () => {
  const net = fakeNet(); const timers = [];
  const ch = createLive({ url: 'https://abc.supabase.co', key: 'KEY', ...net, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {} }).channel('room-ABCDE', { presenceKey: 'a#1' });
  const p = ch.join({ name: 'a', at: 1 }); await tick();
  const t = timers.find(x => x.ms === 10000); assert.ok(t); t.fn();
  assert.deepEqual(await p, { ok: false, reason: 'offline' });
});
