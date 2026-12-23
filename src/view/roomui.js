// Tournament rooms on screen: making or joining a room, the lobby, the stage vote, the reel, the rules card, the
// race's lock-in, and the show at the end (podium, replays, style vote). The room's state lives in match.js; this
// file draws it and sends what the player does. The game itself is reached only through `hooks`:
//   raceStart(stageId, endsAt), raceEnd(), watchOwn(stageId, ghost, label) (one of your runs, from Lock in), playClip(stageId, ghost, label), clipLeft() -> seconds to its end | null, stopClip(),
//   leave() (back to the menu), backToRace() (the results card again, after Keep racing).
import { createLive, createLocalLive } from '../room/live.js';
import { createMatch } from '../room/match.js';
import { attachPeekById } from './stagepeek.js';
import { makeCode, isCode, ROOM, RULES, randomStage, pickShared, clipCeilingMs } from '../room/rules.js';
import { ROOM_MUSIC } from '../loops.js';
import { cleanName } from '../online.js';
import { parseGhost } from '../sim/ghost.js';
import { createReelView } from './reelview.js';

const REEL_MS = 7500, QUICK_MS = 1500;   // match.js's reel phase lengths: a screen that arrives late catches up
// PODIUM_MS: the results for STANDINGS_MS, then (when there are replays) the 'time to see the races' countdown
const STANDINGS_MS = 7000, CARD_MS = 1600, COUNT_MS = 3000, PODIUM_MS = 10000, CONGRATS_MS = 7000, RESULTS_MS = 9000;
const fmt = t => (t == null ? '—' : `${Math.floor(t / 60) ? `${Math.floor(t / 60)}:${String((t % 60).toFixed(3)).padStart(6, '0')}` : t.toFixed(3)}`);
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLACE = ['1st', '2nd', '3rd'];

/** stages: [{ id, label }] (every stage and puzzle anyone may vote for) */
export function createRoomUI({ board, online, audio, music, stages, getName, setName, local = false, storage = globalThis.localStorage, hooks }) {
  const $ = id => document.getElementById(id);
  const overlay = $('room'), card = $('roomCard');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (text, fn, cls = '', back = false) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', () => { audio.play(back ? 'uiBack' : 'uiTap'); fn(); }); return b; };
  const labelOf = id => stages.find(s => s.id === id)?.label || id;
  const ids = stages.map(s => s.id);

  // shared replays: the room_runs table, or this browser's storage for a local test room
  const store = local ? {
    async share(r) { const k = `inkline.roomruns.${r.room}`; let all = []; try { all = JSON.parse(storage.getItem(k) || '[]'); } catch { all = []; } all = all.filter(x => !(x.name === r.name && x.kind === r.kind)); all.push(r); storage.setItem(k, JSON.stringify(all)); return { ok: true }; },
    async list(room) { let all = []; try { all = JSON.parse(storage.getItem(`inkline.roomruns.${room}`) || '[]'); } catch { all = []; } return { ok: true, runs: all.map(r => ({ ...r, ghost: parseGhost(r.ghost) })).filter(r => r.ghost) }; },
  } : { share: r => board.shareRun(r), list: room => board.roomRuns(room) };

  let live = null, ch = null, match = null, code = null, me = null, myName = '', myAt = 0, timer = 0;
  let shown = null, stepKey = null, step = null, error = '', joining = false, lastCount = 0;
  let runs = [], locked = false, shared = false, raceOn = false, sharedRuns = [], fetching = 0, lockOpen = false, noRoomT = 0, retries = 0;
  const session = globalThis.sessionStorage;
  const keyFor = c => `inkline.roomkey.${c}`, runsFor = c => `inkline.roomrace.${c}`;
  const keep = (k, v) => { try { session?.setItem(k, JSON.stringify(v)); } catch { /* full or blocked: only a refresh loses it */ } };
  const kept = k => { try { return JSON.parse(session?.getItem(k) || 'null'); } catch { return null; } };
  const S = () => match.state;
  const nameOf = k => S().names[k] || k?.split('#')[0] || '?';

  function send(msgs) { for (const [ev, d] of msgs || []) ch?.send(ev, d); }
  function show(on) { overlay.classList.toggle('show', on); }

  // ---------- joining and leaving ----------
  async function connect(roomCode, creating, { moving = false, raceMins = null } = {}) {
    myName = cleanName(getName());
    if (!myName) { error = 'Pick a name first.'; renderStart(); return; }
    if (!local && !(online?.supabaseUrl && online?.supabaseKey)) { error = 'Rooms need the online leaderboard, which is off.'; renderStart(); return; }
    code = roomCode.toUpperCase(); joining = true; error = ''; clearTimeout(noRoomT);
    const back = kept(keyFor(code));
    me = back?.me && back.me.startsWith(`${myName}#`) ? back.me : `${myName}#${Math.random().toString(36).slice(2, 6)}`;
    myAt = back?.at || Date.now();
    keep(keyFor(code), { me, at: myAt });
    match = createMatch({ me, stages: ids, creator: creating && !back });
    runs = (kept(runsFor(code)) || []).filter(r => r.time > 0 && r.ghost); locked = false; shared = false; raceOn = false; sharedRuns = []; shown = null; stepKey = null; lastCount = 0; retries = 0;
    const leaveBtn = btn('Leave', () => { joining = false; leave(true); }, 'small', true);
    card.replaceChildren(el('h2', '', `Room ${code}`), el('p', 'note', 'Joining…'), leaveBtn);
    const r = await openChannel();
    if (!joining) return;   // left while joining
    joining = false;
    if (!r.ok) { error = r.reason === 'refused' ? 'The room server refused the connection.' : 'Could not reach the room server.'; leave(false); return; }
    if (raceMins) carryMins = raceMins;
    if (!creating && !moving) noRoomT = setTimeout(() => { if (ch && match && match.online.length <= 1 && S().phase === 'lobby' && !S().roster.length) { error = `No room with the code ${code}.`; leave(false); } }, 3000);
    music.setTrack(ROOM_MUSIC.lobby, true); music.setMode('play');
    clearInterval(timer); timer = setInterval(frame, 200);
    refresh();
  }

  /** join (or rejoin) the room's channel as me */
  async function openChannel() {
    live = local ? createLocalLive() : createLive({ url: online.supabaseUrl, key: online.supabaseKey });
    const c = live.channel(`room-${code}`, { presenceKey: me }); ch = c;
    for (const ev of ['snap', 'vote', 'run', 'lock', 'styleVote']) c.on(ev, (d, from) => { if (ch !== c) return; send(match.apply(ev, d, from)); refresh(); });
    c.on('_closed', () => { if (ch === c) reconnect(); });
    c.onPresence(list => {
      if (ch !== c) return;
      if (S().phase === 'lobby' && lastCount && list.length !== lastCount) audio.play(list.length > lastCount ? 'roomJoin' : 'roomLeave');
      lastCount = list.length;
      send(match.setPlayers(list)); refresh();
    });
    return c.join({ name: myName, at: myAt });
  }
  /** the line dropped: try to come back as the same player a few times before giving up */
  async function reconnect() {
    if (!match) return;
    if (retries >= 4) { error = 'Lost the connection to the room.'; leave(false); return; }
    retries++;
    await new Promise(res => setTimeout(res, 1500 * retries));
    if (!match) return;
    const r = await openChannel();
    if (r.ok) retries = 0; else reconnect();
  }

  /** the round is over: everyone moves to the next room the host named, the old host making it, with the same race length */
  let carryMins = null;
  function moveOn() {
    const n = match && S().next; if (!n) return;
    const wasHost = match.isHost();
    leave(null);   // quietly: no menu, no start screen
    connect(n.code, wasHost, { moving: true, raceMins: n.raceMins });
  }

  function leave(toMenu = true) {
    clearInterval(timer); timer = 0; clearTimeout(noRoomT);
    if (match && !shared && runs.length && ['race', 'podium'].includes(S().phase)) shareMine(pickShared(runs, S().locks?.[me]));   // your runs still count
    if (code) { try { session?.removeItem(keyFor(code)); session?.removeItem(runsFor(code)); } catch { /* blocked */ } }
    if (raceOn) { raceOn = false; hooks.raceEnd(); }
    if (step?.playing) hooks.stopClip();
    reel.stop();
    try { ch?.leave(); } catch { /* gone */ }
    ch = null; live = null; match = null; code = null; step = null; stepKey = null;
    if (toMenu === null) return;   // moving to the next room
    if (toMenu && !error) { show(false); hooks.leave(); return; }
    renderStart();
  }

  // ---------- every 200 ms: the host's timers, clocks on screen, the show's steps ----------
  function frame() {
    if (!match) return;
    send(match.tick());
    refresh();
  }

  function refresh() {
    if (!match) return;
    const st = S(), p = st.phase;
    if (st.dupName) { error = 'That name is already in this room.'; leave(false); return; }
    if (carryMins && p === 'lobby' && match.isHost()) { if (st.raceMins !== carryMins) send(match.act('settings', { raceMins: carryMins })); carryMins = null; }
    else if (carryMins && p === 'lobby' && match.hostKey() && !match.isHost()) carryMins = null;   // someone else hosts: theirs stands
    if (p !== shown) { const was = shown; shown = p; enter(p, was); }
    update(st);
  }

  // ---------- the screens ----------
  const reelBox = el('div', 'reelBox'), reel = createReelView(reelBox, audio);

  function renderStart() {
    show(true);
    const name = el('input'); name.maxLength = 16; name.placeholder = 'Your name'; name.value = cleanName(getName()); name.autocomplete = 'off'; name.spellcheck = false;
    const codeIn = el('input', 'codeIn'); codeIn.maxLength = 5; codeIn.placeholder = 'CODE'; codeIn.autocomplete = 'off'; codeIn.spellcheck = false;
    codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    const keepName = () => { const n = cleanName(name.value); if (!n) { error = 'Use letters, numbers, spaces, - or _ for your name.'; renderStart(); return false; } setName(n); return true; };
    const go = () => { if (!keepName()) return; if (!isCode(codeIn.value)) { error = 'A room code is 5 letters and numbers.'; renderStart(); return; } connect(codeIn.value, false); };
    codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    card.replaceChildren(
      el('h2', '', 'Tournament'),
      el('p', 'sub', 'Race friends on one stage, then watch the best runs and vote for the most stylish.'),
      el('label', 'rmLabel', 'Your name (it goes on the leaderboard too)'), name,
      el('div', 'rmSplit', null),
      el('p', 'note rmErr', error),
      el('div', 'row', null),
    );
    const split = card.querySelector('.rmSplit');
    const make = el('div', 'rmBox'); make.append(el('h3', '', 'Make a room'), el('p', 'note', 'You get a code to send your friends.'), btn('Create room', () => { if (keepName()) connect(makeCode(), true); }, 'primary'));
    const join = el('div', 'rmBox'); join.append(el('h3', '', 'Join a room'), codeIn, btn('Join', go, 'primary'));
    split.append(make, join);
    card.querySelector('.row').append(btn('Close', () => { error = ''; show(false); hooks.leave(); }, '', true));
    error = '';
  }

  function enter(p, was) {
    show(true);
    if (was === 'race' && raceOn) endRace();
    if (step?.playing && !['clips', 'style'].includes(p)) { hooks.stopClip(); step = null; }
    if (['lobby', 'vote', 'podium'].includes(p) && was !== 'lobby' && was !== 'vote') { music.setTrack(ROOM_MUSIC.lobby, true); music.setMode('play'); music.setFocus(1); }
    const head = el('div', 'rmHead'); head.append(el('span', 'rmCode', `Room ${code}`), btn('Leave', () => leave(true), 'small', true));
    const body = el('div', 'rmBody');
    card.replaceChildren(head, body);
    if (p === 'full' || p === 'closed') {
      body.append(el('h2', '', p === 'full' ? 'This room is full' : 'This tournament has already started'), el('p', 'note', p === 'full' ? `A room holds ${ROOM.max} players.` : 'Wait for the next one, or make your own room.'));
    } else if (p === 'lobby') {
      const big = el('div', 'rmBig'); big.append(el('span', 'rmBigCode', code), btn('Copy', () => { navigator.clipboard?.writeText(code).catch(() => {}); }, 'small'));
      body.append(el('h2', '', 'Lobby'), el('p', 'note', 'Send your friends this code:'), big, el('div', 'rmPlayers'), el('div', 'rmHost'));
    } else if (p === 'vote') {
      const grid = el('div', 'rmStages');
      for (const s of stages) { const b = btn(s.label, () => vote(s.id), 'rmStage'); b.dataset.id = s.id; attachPeekById(b, s.id); grid.append(b); }   // hover or focus a stage to see it (stagepeek.js)
      body.append(el('div', 'rmTitle', null), grid, el('div', 'row', null), el('div', 'rmVoters'));
      body.querySelector('.rmTitle').append(el('h2', '', 'Vote for the stage'), el('span', 'rmClock', ''));
      const rnd = el('button', 'primary', 'Random'); rnd.type = 'button'; rnd.addEventListener('click', () => { audio.play('voteRandom'); vote(randomStage(ids), true); });
      body.querySelector('.row').append(rnd);
    } else if (p === 'reel') {
      const st = S(), start = st.endsAt - (st.reel.quick ? QUICK_MS : REEL_MS);
      body.append(el('h2', '', st.reel.quick ? 'Everyone picked the same stage' : 'Picking the stage…'), reelBox, el('p', 'rmWinner', ''));
      reel.spin(st.reel, labelOf, Math.max(0, Date.now() - start)).then(() => { const w = card.querySelector('.rmWinner'); if (w && S().stage) w.textContent = labelOf(S().stage); });
    } else if (p === 'rules') {
      const ol = el('ol', 'rmRules'); for (const r of RULES) ol.append(el('li', '', r));
      body.append(el('p', 'rmStageName', labelOf(S().stage)), el('h2', '', 'The rules'), ol, el('div', 'rmCount', ''));
    } else if (p === 'race') {
      startRace();
    } else if (p === 'podium') {
      audio.play('podium'); fetchRuns();
      const list = el('ol', 'rmStand');
      for (const e of S().standings) {
        const li = el('li', e.dnf ? 'dnf' : e.place <= 3 ? `top p${e.place}` : '');
        li.append(el('span', 'pl', e.dnf ? 'DNF' : PLACE[e.place - 1] || `${e.place}th`), el('span', 'nm', nameOf(e.key)), el('span', 'tm', e.dnf ? 'did not finish' : fmt(e.time)));
        list.append(li);
      }
      body.append(el('h2', '', 'Results'), list);
      step = { key: 'podium', t0: Date.now() };
    } else if (p === 'congrats') {
      audio.play('cheer');
      const top = S().standings.filter(e => !e.dnf && e.place <= 3);
      const box = el('div', 'rmCongrats');
      for (const e of top) { const d = el('div', `rmMedal p${e.place}`); d.append(el('b', '', PLACE[e.place - 1]), el('span', '', nameOf(e.key)), el('i', '', fmt(e.time))); box.append(d); }
      body.append(el('h2', '', 'Congratulations!'), box, el('p', 'note', 'Next: everyone\'s style pick.'));
      step = { key: 'congrats', t0: Date.now() };
    } else if (p === 'styleVote') {
      const grid = el('div', 'rmStages');
      for (const k of S().styles) { const b = btn(nameOf(k), () => styleVote(k), 'rmStage'); b.dataset.id = k; if (k === me) { b.disabled = true; b.title = 'Your own run'; } grid.append(b); }
      body.append(el('div', 'rmTitle', null), el('p', 'note', 'Pick your favourite style run (not your own).'), grid, el('div', 'rmVoters'));
      body.querySelector('.rmTitle').append(el('h2', '', 'Vote for the most stylish run'), el('span', 'rmClock', ''));
    } else if (p === 'styleResults') {
      audio.play('cheer');
      const r = S().styleResult || { tally: [], winners: [] };
      const list = el('ol', 'rmStand');
      r.tally.forEach((t, k) => { const li = el('li', r.winners.includes(t.name) ? 'top p1' : ''); li.append(el('span', 'pl', r.winners.includes(t.name) ? '★' : `${k + 1}`), el('span', 'nm', nameOf(t.name)), el('span', 'tm', `${t.votes} vote${t.votes === 1 ? '' : 's'}`)); list.append(li); });
      const who = r.winners.map(nameOf);
      body.append(el('h2', '', 'Most stylish run'), el('p', 'rmWin', who.length ? (who.length === 1 ? `Congratulations, ${who[0]}!` : `A tie! Congratulations, ${who.join(' and ')}!`) : 'No votes this time.'), list);
      step = { key: 'styleResults', t0: Date.now() };
    } else if (p === 'done') {
      body.append(el('h2', '', 'That\'s the tournament!'), el('p', 'note', 'Back to the lobby for another round in'), el('div', 'rmCount rmBack', ''),
        btn('Back to the lobby now', () => moveOn(), 'primary'), el('p', 'note', 'Or press Leave to go to the main menu.'));
    }
    // clips and style: each step is a card, a countdown and the replay
    if (p === 'clips' || p === 'style') { stepKey = null; body.append(el('div', 'rmClip')); }
  }

  function update(st) {
    const p = st.phase, left = st.endsAt ? st.endsAt - Date.now() : 0;
    for (const c of card.querySelectorAll('.rmClock')) c.textContent = clock(left);
    if (p === 'lobby') {
      const list = card.querySelector('.rmPlayers'); if (!list) return;
      const host = match.hostKey();
      list.replaceChildren(...st.roster.map(k => { const d = el('div', 'rmP'); d.append(el('span', '', nameOf(k)), el('i', '', [k === host ? 'host' : '', k === me ? 'you' : ''].filter(Boolean).join(' · '))); return d; }));
      const h = card.querySelector('.rmHost');
      const sig = `${match.isHost()}|${st.raceMins}|${st.roster.length}`;
      if (h.dataset.sig !== sig) {
        h.dataset.sig = sig; h.replaceChildren();
        if (match.isHost()) {
          const mins = el('div', 'rmMins'); mins.append(el('span', '', 'Race length:'));
          for (const m of ROOM.raceMins) { const b = btn(`${m} min`, () => send(match.act('settings', { raceMins: m })), `small${st.raceMins === m ? ' on' : ''}`); mins.append(b); }
          const go = btn('Start', () => send(match.act('start')), 'primary'); go.disabled = st.roster.length < 2;
          h.append(mins, go, el('p', 'note', st.roster.length < 2 ? 'Waiting for at least one more player.' : `${st.roster.length} players. Start when everyone is here.`));
        } else h.append(el('p', 'note', `Race length: ${st.raceMins} min. Waiting for the host to start.`));
      }
    } else if (p === 'vote') {
      for (const b of card.querySelectorAll('.rmStage')) b.classList.toggle('on', st.votes[me] === b.dataset.id);
      const v = card.querySelector('.rmVoters'); if (v) v.replaceChildren(...st.roster.map(k => el('span', st.votes[k] ? 'yes' : '', `${nameOf(k)} ${st.votes[k] ? '✓' : '…'}`)));
    } else if (p === 'rules') {
      const c = card.querySelector('.rmCount'); const n = Math.ceil(left / 1000);
      if (c && c.textContent !== String(n)) { c.textContent = n > 0 ? String(n) : 'GO'; audio.play(n > 0 ? 'countBeep' : 'countGo'); }
    } else if (p === 'race') {
      updateRace(st, left);
    } else if (p === 'styleVote') {
      for (const b of card.querySelectorAll('.rmStage')) b.classList.toggle('on', st.styleVotes[me] === b.dataset.id);
      const v = card.querySelector('.rmVoters'); if (v) v.replaceChildren(...st.roster.filter(k => match.online.some(o => o.key === k)).map(k => el('span', st.styleVotes[k] ? 'yes' : '', `${nameOf(k)} ${st.styleVotes[k] ? '✓' : '…'}`)));
    } else if (p === 'podium' && step?.key === 'podium' && st.clips.length) {
      // after the results: a countdown into the replays
      const since = Date.now() - step.t0;
      if (since >= STANDINGS_MS) {
        let c = card.querySelector('.rmSeeCount');
        if (!c) { const b = card.querySelector('.rmBody'); c = el('div', 'rmCount rmSeeCount', ''); b.replaceChildren(el('h2', 'rmSee', 'Time to see the races!'), c); }
        const n = Math.max(1, Math.ceil((PODIUM_MS - since) / 1000));
        if (c.textContent !== String(n)) { c.textContent = String(n); audio.play('countBeep'); }
      }
    } else if (p === 'clips' || p === 'style') {
      showStep(st);
    } else if (p === 'done' && st.next) {
      const n = Math.max(0, Math.ceil((st.next.at - Date.now()) / 1000)), c = card.querySelector('.rmBack');
      if (c && c.textContent !== String(n)) c.textContent = String(n);
      if (n <= 0) { moveOn(); return; }
    }
    // the host moves the show on when a screen has had its time
    if (match.isHost() && step && !step.playing) {
      const wait = { podium: st.clips.length ? PODIUM_MS : STANDINGS_MS, congrats: CONGRATS_MS, styleResults: RESULTS_MS }[step.key];
      if (wait && Date.now() - step.t0 >= wait) { step = null; send(match.act('next')); }
    }
  }

  function vote(id, quiet = false) { if (!quiet) audio.play('voteCast'); send(match.act('vote', { stage: id })); refresh(); }
  function styleVote(k) { if (k === me) return; audio.play('voteCast'); send(match.act('styleVote', { for: k })); refresh(); }

  // ---------- the race ----------
  function startRace() {
    lockOpen = false; shared = false;
    if (S().locks?.[me]) { locked = true; card.replaceChildren(el('h2', '', 'Locked in'), el('p', 'note', 'Waiting for the others…'), el('div', 'rmWaitClock rmCount', '')); show(true); return; }
    raceOn = true; locked = false;
    show(false);
    hooks.raceStart(S().stage, S().endsAt);
  }
  function updateRace(st, left) {
    if (locked || lockOpen) show(true);
    const w = card.querySelector('.rmWaitClock'); if (w) w.textContent = clock(left);
  }
  /** the game finished a run in the race */
  function onRun(result) {
    if (!match || S().phase !== 'race' || locked || !(result?.time > 0) || !result.ghost) return;
    runs.push({ time: result.time, ghost: result.ghost });
    keep(runsFor(code), [...runs].sort((a, b) => a.time - b.time).slice(0, 6));   // a refresh keeps them (the fastest six)
    send(match.act('run', { time: result.time }));
  }
  const fastest = () => runs.reduce((a, b) => (b.time < a.time ? b : a));
  /** the Lock in screen: pick this race's style run */
  function openLock() {
    if (!match || S().phase !== 'race' || locked || !runs.length) return;
    lockOpen = true; show(true);
    const head = el('div', 'rmHead'); head.append(el('span', 'rmCode', `Room ${code}`), el('span', 'rmClock', ''));
    const list = el('div', 'rmRuns'), f = fastest();
    runs.forEach((r, i) => {
      const row = el('div', 'rmRunRow'), b = btn(`Run ${i + 1} · ${fmt(r.time)}${r === f ? ' · fastest' : ''}`, () => lockIn(i), 'rmRun');
      const w = btn('Watch', () => { lockOpen = false; show(false); hooks.watchOwn?.(S().stage, r.ghost, `Run ${i + 1} · ${fmt(r.time)}`); }, 'small rmWatch', true);
      row.append(b, w); list.append(row);
    });
    const back = btn('Keep racing', () => { lockOpen = false; show(false); hooks.backToRace?.(); }, '', true);
    card.replaceChildren(head, el('h2', '', 'Lock in'), el('p', 'note', `Your fastest, ${fmt(f.time)}, is your time. Pick the run you want everyone to see as your style run (Watch shows it first). You can't race again after locking in.`), list, el('div', 'row', null));
    card.querySelector('.row').append(back);
  }
  async function lockIn(i) {
    const f = fastest(), s = runs[i]; if (!s) return;
    locked = true; lockOpen = false; audio.play('lockIn');
    send(match.act('lock', { fast: f.time, styleTime: s.time }));
    hooks.raceEnd(); raceOn = false;
    card.replaceChildren(el('h2', '', 'Locked in'), el('p', 'note', `Your time: ${fmt(f.time)}. Waiting for the others…`), el('div', 'rmWaitClock rmCount', ''));
    show(true);
    await shareMine({ fast: f, style: s });
  }
  /** share the two runs (pickShared) with the room; the room and stage are read now, so leaving mid-share can't mix them up */
  async function shareMine(pick) {
    if (shared || !pick) return; shared = true;
    const room = code, level = S().stage, name = myName;
    const a = await store.share({ room, name, kind: 'fast', level, time: pick.fast.time, ghost: pick.fast.ghost });
    const b = await store.share({ room, name, kind: 'style', level, time: pick.style.time, ghost: pick.style.ghost });
    if (!a.ok || !b.ok) shared = false;   // try again at the end of the race
  }
  function endRace() {
    raceOn = false; hooks.raceEnd();
    if (!shared && runs.length) shareMine(pickShared(runs, S().locks?.[me]));   // the runs the room counted
  }

  // ---------- the show ----------
  async function fetchRuns() {
    const id = ++fetching;
    for (let k = 0; k < 20 && id === fetching && match; k++) {
      const r = await store.list(code);
      if (r.ok) sharedRuns = r.runs;
      const need = [...S().clips.map(c => [c, 'fast']), ...S().styles.map(c => [c, 'style'])];
      if (need.every(([c, kind]) => runOf(c, kind))) return;
      await new Promise(res => setTimeout(res, 1500));
    }
  }
  const runOf = (key, kind) => sharedRuns.find(r => r.name === nameOf(key) && r.kind === kind) || null;

  function showStep(st) {
    const key = `${st.phase}:${st.i}`, box = card.querySelector('.rmClip');
    if (key !== stepKey) {
      if (step?.playing) hooks.stopClip();
      stepKey = key; show(true);
      const who = st.phase === 'clips' ? st.clips[st.i] : st.styles[st.i];
      const time = st.phase === 'clips' ? st.locks[who]?.fast : st.locks[who]?.styleTime;
      const place = st.phase === 'clips' ? st.standings.find(e => e.key === who)?.place : null;
      step = { key, who, time, kind: st.phase === 'clips' ? 'fast' : 'style', t0: Date.now(), playing: false, done: false, beeps: 0, missingAt: 0 };
      audio.play('cardReveal');
      box?.replaceChildren(el('p', 'rmKind', st.phase === 'clips' ? `${PLACE[place - 1] || ''} place` : `Style pick ${st.i + 1} of ${st.styles.length}`), el('h2', 'rmWho', nameOf(who)), el('p', 'rmTime', fmt(time)), el('div', 'rmCount', ''));
      if (!sharedRuns.length || !runOf(who, step.kind)) fetchRuns();
    }
    if (!step || step.done) return;
    const t = Date.now() - step.t0, cnt = card.querySelector('.rmCount');
    if (!step.playing && t >= CARD_MS) {
      const n = 3 - Math.floor((t - CARD_MS) / 1000);
      if (n >= 1 && step.beeps < 4 - n) { step.beeps = 4 - n; if (cnt) cnt.textContent = String(n); audio.play('countBeep'); }
      if (t >= CARD_MS + COUNT_MS) {
        const run = runOf(step.who, step.kind);
        if (run) {
          step.playing = true; step.ghost = run.ghost; step.playAt = Date.now(); if (cnt) cnt.textContent = 'GO'; audio.play('countGo');
          show(false); music.setFocus(0.45);
          hooks.playClip(S().stage, run.ghost, `${nameOf(step.who)} · ${fmt(step.time)}`);
        } else if (!step.missingAt) { step.missingAt = Date.now(); if (cnt) cnt.textContent = '…'; }
        else if (Date.now() - step.missingAt > ROOM.clipWaitMs) { step.done = true; if (cnt) cnt.textContent = ''; const b = card.querySelector('.rmClip'); b?.append(el('p', 'note', 'Their replay didn\'t arrive, so it\'s skipped.')); step.skipAt = Date.now(); }
      }
    }
    if (step.playing) {
      const left = hooks.clipLeft();
      if (left != null && left <= 0 && !step.endAt) step.endAt = Date.now();   // hold the last frame a moment
      const g = step.ghost, ceiling = clipCeilingMs(g.f[(g.n - 1) * g.stride] || g.time);   // a hidden or frozen screen can't hold up the show
      if (left == null || (step.endAt && Date.now() - step.endAt > 600) || Date.now() - step.playAt > ceiling) { step.playing = false; step.done = true; hooks.stopClip(); music.setFocus(1); show(true); step.skipAt = Date.now(); }
    }
  }
  // after a clip (or a skipped one) the host moves on a moment later
  setInterval(() => { if (match?.isHost() && step?.done && step.skipAt && Date.now() - step.skipAt > 900 && ['clips', 'style'].includes(S().phase)) { step.skipAt = 0; send(match.act('next')); } }, 200);

  return {
    open() { if (match) { show(true); refresh(); return; } error = ''; renderStart(); music.setTrack(ROOM_MUSIC.lobby, true); music.setMode('play'); },
    onRun, openLock,
    /** leave the room (back to the menu) */
    leave: () => { if (match) leave(true); },
    /** true while a room's race is on (the game shows Lock in, a clock, and no ghost) */
    get racing() { return raceOn; },
    get endsAt() { return match ? S().endsAt : null; },
    get hasRuns() { return runs.length > 0; },
    get inRoom() { return !!match; },
    get match() { return match; },
  };
}
