// The live link for a tournament room: who is in it (presence) and the messages its players send (broadcast).
// createLive talks to Supabase Realtime directly over its websocket (the Phoenix protocol, no SDK); createLocalLive
// is a stand-in with the same shape over BroadcastChannel, so several tabs of one browser can play a room with no
// network (used by the headless checks, and with ?roomlocal).
//
// A channel: join(meta) -> { ok, reason? }; send(event, data); on(event, fn(data, fromKey)); onPresence(fn(list));
// presence() -> [{ key, meta }] in join order (meta.at, then key); leave().

const byJoin = map => [...map].map(([key, meta]) => ({ key, meta })).sort((a, b) => (a.meta.at ?? 0) - (b.meta.at ?? 0) || (a.key < b.key ? -1 : 1));

function channelCore(presenceKey) {
  const handlers = new Map(), presWatch = [], members = new Map();
  return {
    members, presenceKey,
    deliver(event, data, from) { for (const fn of handlers.get(event) || []) { try { fn(data, from); } catch (e) { console.error(e); } } },
    presenceChanged() { const l = byJoin(members); for (const fn of presWatch) { try { fn(l); } catch (e) { console.error(e); } } },
    api: {
      on(event, fn) { if (!handlers.has(event)) handlers.set(event, []); handlers.get(event).push(fn); },
      onPresence(fn) { presWatch.push(fn); },
      presence: () => byJoin(members),
    },
  };
}

export function createLive({ url, key, WebSocket: WS = globalThis.WebSocket, setInterval: si = globalThis.setInterval.bind(globalThis), clearInterval: ci = globalThis.clearInterval.bind(globalThis),
  setTimeout: st = globalThis.setTimeout.bind(globalThis), clearTimeout: ct = globalThis.clearTimeout.bind(globalThis) } = {}) {
  const wsUrl = `${String(url).replace(/^http/, 'ws').replace(/\/$/, '')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`;
  return {
    channel(name, { presenceKey }) {
      const topic = `realtime:${name}`, core = channelCore(presenceKey);
      let ws = null, ref = 0, joinRef = null, hb = null, joined = false, settle = null, giveUp = null;
      const out = (event, payload, t = topic) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: joinRef })); return String(ref); };
      const metaOf = m => { const { phx_ref, phx_ref_prev, ...rest } = m || {}; return rest; };
      function onMessage(msg) {
        if (msg.event === 'phx_reply' && msg.ref === joinRef && settle) {
          const ok = msg.payload?.status === 'ok'; const s = settle; settle = null; ct(giveUp);
          if (ok) { joined = true; out('presence', { type: 'presence', event: 'track', payload: core.meta }); }
          s(ok ? { ok: true } : { ok: false, reason: 'refused' });
          return;
        }
        if (msg.topic !== topic) return;
        if (msg.event === 'broadcast' && msg.payload?.type === 'broadcast') { const p = msg.payload.payload || {}; core.deliver(msg.payload.event, p.data, p.from); }
        else if (msg.event === 'presence_state') { core.members.clear(); for (const [k, v] of Object.entries(msg.payload || {})) core.members.set(k, metaOf(v.metas?.[0])); core.presenceChanged(); }
        else if (msg.event === 'presence_diff') {
          for (const [k, v] of Object.entries(msg.payload?.joins || {})) core.members.set(k, metaOf(v.metas?.[0]));
          for (const k of Object.keys(msg.payload?.leaves || {})) core.members.delete(k);
          core.presenceChanged();
        }
      }
      return {
        ...core.api,
        join(meta) {
          core.meta = meta;
          return new Promise(resolve => {
            settle = resolve;
            try { ws = new WS(wsUrl); } catch { settle = null; resolve({ ok: false, reason: 'offline' }); return; }
            ws.onopen = () => { joinRef = String(++ref); ws.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { self: true, ack: false }, presence: { key: presenceKey }, private: false }, access_token: key }, ref: joinRef, join_ref: joinRef })); };
            ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } onMessage(m); };
            ws.onclose = () => { ci(hb); hb = null; if (settle) { const s = settle; settle = null; s({ ok: false, reason: 'offline' }); } if (joined) { joined = false; core.deliver('_closed', {}, null); } };
            ws.onerror = () => {};
            hb = si(() => out('heartbeat', {}, 'phoenix'), 25000);
            // no answer in 10 s: give up rather than hang
            giveUp = st(() => { if (settle) { const s = settle; settle = null; ci(hb); hb = null; try { ws.close(); } catch { /* gone */ } s({ ok: false, reason: 'offline' }); } }, 10000);
          });
        },
        send(event, data) { out('broadcast', { type: 'broadcast', event, payload: { from: presenceKey, data } }); },
        leave() { out('phx_leave', {}); joined = false; ci(hb); hb = null; try { ws?.close(); } catch { /* gone */ } },
      };
    },
  };
}

export function createLocalLive({ BroadcastChannel: BC = globalThis.BroadcastChannel } = {}) {
  return {
    channel(name, { presenceKey }) {
      const core = channelCore(presenceKey); let bc = null;
      const post = m => { try { bc?.postMessage(m); } catch { /* closed */ } };
      return {
        ...core.api,
        async join(meta) {
          core.meta = meta; bc = new BC(`inkline-room:${name}`);
          bc.onmessage = ({ data: m }) => {
            if (!m || m.key === presenceKey) return;
            if (m.kind === 'send') core.deliver(m.event, m.data, m.key);
            else if (m.kind === 'hello' || m.kind === 'here') { core.members.set(m.key, m.meta); core.presenceChanged(); if (m.kind === 'hello') post({ kind: 'here', key: presenceKey, meta: core.meta }); }
            else if (m.kind === 'bye') { core.members.delete(m.key); core.presenceChanged(); }
          };
          core.members.set(presenceKey, meta); core.presenceChanged();
          post({ kind: 'hello', key: presenceKey, meta });
          return { ok: true };
        },
        send(event, data) { post({ kind: 'send', key: presenceKey, event, data }); setTimeout(() => core.deliver(event, data, presenceKey), 0); },
        leave() { post({ kind: 'bye', key: presenceKey }); try { bc?.close(); } catch { /* closed */ } bc = null; },
      };
    },
  };
}
