// Tournament rooms on screen: making or joining a room, the lobby, the stage vote, the reel, the rules card, the
// race's lock-in, and the show at the end (a countdown, the top three's replays 3rd to 1st, the winner, the scoreboard). The room's state lives in match.js; this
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
// the show: each replay is a card (CARD_MS), a 3-2-1 (COUNT_MS) and the run; then the winner and the scoreboard
const CARD_MS = 1600, COUNT_MS = 3000, WINNER_MS = 6000, BOARD_MS = 10000;
const fmt = t => (t == null ? '—' : `${Math.floor(t / 60) ? `${Math.floor(t / 60)}:${String((t % 60).toFixed(3)).padStart(6, '0')}` : t.toFixed(3)}`);
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLACE = ['1st', '2nd', '3rd'];
const placeName = n => PLACE[n - 1] || `${n}th`;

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
    for (const ev of ['snap', 'vote', 'run', 'lock']) c.on(ev, (d, from) => { if (ch !== c) return; send(match.apply(ev, d, from)); refresh(); });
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
    if (match && !shared && runs.length && ['race', 'see'].includes(S().phase)) shareMine(pickShared(runs, S().locks?.[me]));   // your run still counts
    setLocked(false);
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
    if (was === 'pick' || (was === 'race' && p !== 'pick')) hooks.raceEnd();   // a replay of your own still open: closed
    if (['see', 'winner', 'board'].includes(p) && !shared && runs.length) shareMine(pickShared(runs, S().locks?.[me]));   // the run the room counted
    if (step?.playing && p !== 'clips') { hooks.stopClip(); step = null; }
    if (['lobby', 'vote', 'see', 'board'].includes(p) && was !== 'lobby' && was !== 'vote' && was !== 'see') { music.setTrack(ROOM_MUSIC.lobby, true); music.setMode('play'); music.setFocus(1); }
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
    } else if (p === 'pick') {
      timeUp();
    } else if (p === 'see') {
      audio.play('podium'); fetchRuns();   // nothing is revealed yet: a countdown into the replays
      body.append(el('h2', 'rmSee', 'Time to see the races!'), el('p', 'note rmSee', 'The top three, 3rd to 1st.'), el('div', 'rmCount rmSeeCount', ''));
    } else if (p === 'winner') {
      audio.play('cheer');
      const top = S().standings.filter(e => !e.dnf && e.place === 1).map(e => nameOf(e.key));
      const t = S().standings.find(e => e.place === 1)?.time;
      body.append(el('p', 'rmKind', 'The winner'), el('h2', 'rmWho', top.length > 1 ? `${top.join(' and ')}!` : `${top[0]}!`), el('p', 'rmTime', fmt(t)),
        el('p', 'note rmSee', top.length > 1 ? 'A tie for first. Congratulations!' : 'Congratulations!'));
      step = { key: 'winner', t0: Date.now() };
    } else if (p === 'board') {
      const st = S(), list = el('ol', 'rmStand');
      if (!st.clips.length) audio.play('podium');
      for (const e of st.standings) {
        const li = el('li', e.dnf ? 'dnf' : e.place <= 3 ? `top p${e.place}` : '');
        li.append(el('span', 'pl', e.dnf ? 'DNF' : placeName(e.place)), el('span', 'nm', nameOf(e.key)), el('span', 'tm', e.dnf ? 'did not finish' : fmt(e.time)));
        list.append(li);
      }
      body.append(el('h2', '', st.clips.length ? 'The scoreboard' : 'Nobody finished'), list);
      step = { key: 'board', t0: Date.now() };
    } else if (p === 'done') {
      body.append(el('h2', '', 'That\'s the tournament!'), el('p', 'note', 'Back to the lobby for another round in'), el('div', 'rmCount rmBack', ''),
        btn('Back to the lobby now', () => moveOn(), 'primary'), el('p', 'note', 'Or press Leave to go to the main menu.'));
    }
    // the replays: each is a card, a countdown and the run
    if (p === 'clips') { stepKey = null; body.append(el('div', 'rmClip')); }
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
    } else if (p === 'race' || p === 'pick') {
      updateRace(st, left);
    } else if (p === 'see') {
      const c = card.querySelector('.rmSeeCount'), n = Math.max(1, Math.ceil(left / 1000));
      if (c && c.textContent !== String(n)) { c.textContent = String(n); audio.play('countBeep'); }
    } else if (p === 'clips') {
      showStep(st);
    } else if (p === 'done' && st.next) {
      const n = Math.max(0, Math.ceil((st.next.at - Date.now()) / 1000)), c = card.querySelector('.rmBack');
      if (c && c.textContent !== String(n)) c.textContent = String(n);
      if (n <= 0) { moveOn(); return; }
    }
    // the host moves the show on when a screen has had its time
    if (match.isHost() && step && !step.playing) {
      const wait = { winner: WINNER_MS, board: BOARD_MS }[step.key];
      if (wait && Date.now() - step.t0 >= wait) { step = null; send(match.act('next')); }
    }
  }

  function vote(id, quiet = false) { if (!quiet) audio.play('voteCast'); send(match.act('vote', { stage: id })); refresh(); }

  // ---------- the race ----------
  function startRace() {
    lockOpen = false; shared = false;
    locked = !!S().locks?.[me];   // a rejoin after locking in: still free to play on
    setLocked(locked);
    raceOn = true;
    show(false);
    hooks.raceStart(S().stage, S().endsAt);
  }
  /** after locking in: the results card drops its Lock in button, and new runs are just for fun (and the stage's own leaderboard) */
  function setLocked(on) { document.body.classList.toggle('roomLocked', !!on); }
  function updateRace(st, left) {
    if (lockOpen || st.phase === 'pick') show(true);
    const w = card.querySelector('.rmWaitClock'); if (w) w.textContent = clock(left);
  }
  /** the game finished a run in the race (after locking in it still counts for the stage's leaderboard, not the room) */
  function onRun(result) {
    if (!match || S().phase !== 'race' || locked || !(result?.time > 0) || !result.ghost) return;
    runs.push({ time: result.time, ghost: result.ghost });
    keep(runsFor(code), [...runs].sort((a, b) => a.time - b.time).slice(0, 6));   // a refresh keeps them (the fastest six)
    send(match.act('run', { time: result.time }));
  }
  const fastest = () => runs.reduce((a, b) => (b.time < a.time ? b : a));
  /** the Lock in screen: pick the one run you submit (its time is your place, its replay is what everyone sees) */
  function openLock() {
    const pickTime = S()?.phase === 'pick';
    if (!match || !['race', 'pick'].includes(S().phase) || locked || !runs.length) return;
    lockOpen = true; show(true);
    const head = el('div', 'rmHead'); head.append(el('span', 'rmCode', `Room ${code}`), el('span', 'rmClock', ''));
    const list = el('div', 'rmRuns'), f = fastest();
    runs.forEach((r, i) => {
      const row = el('div', 'rmRunRow'), b = btn(`Run ${i + 1} · ${fmt(r.time)}${r === f ? ' · fastest' : ''}`, () => lockIn(i), 'rmRun');
      const w = btn('Watch', () => { lockOpen = false; show(false); hooks.watchOwn?.(S().stage, r.ghost, `Run ${i + 1} · ${fmt(r.time)}`); }, 'small rmWatch', true);
      row.append(b, w); list.append(row);
    });
    const back = btn('Keep racing', () => { lockOpen = false; show(false); hooks.backToRace?.(); }, '', true);
    const why = pickTime ? `Time's up! Pick the one run you submit before the clock above runs out, or your fastest (${fmt(f.time)}) is submitted for you. Its time is your place, and its replay is what everyone sees (a run over a minute has no replay).`
      : 'Pick the one run you submit: its time is your place, and its replay is what everyone sees (Watch shows it first; a run over a minute has no replay). After that you can keep playing until time is up, but you can\'t change it.';
    card.replaceChildren(head, el('h2', '', pickTime ? 'Pick your run' : 'Lock in'), el('p', 'note', why), list, el('div', 'row', null));
    if (!pickTime) card.querySelector('.row').append(back);
  }
  async function lockIn(i) {
    const run = runs[i]; if (!run) return;
    locked = true; lockOpen = false; audio.play('lockIn'); setLocked(true);
    send(match.act('lock', { time: run.time }));
    const go = btn('Keep playing', () => { show(false); hooks.backToRace?.(); }, 'primary', true), racing = S().phase === 'race';
    card.replaceChildren(el('div', 'rmHead', null), el('h2', '', 'Locked in'), el('p', 'note', racing ? `You submitted ${fmt(run.time)}. Play on until time is up if you like: those runs count on the stage's leaderboard, not in the tournament.` : `You submitted ${fmt(run.time)}. Waiting for everyone to pick…`), el('div', 'rmWaitClock rmCount', ''), ...(racing ? [go] : []));
    card.querySelector('.rmHead').append(el('span', 'rmCode', `Room ${code}`));
    show(true);
    await shareMine(run);
  }
  /** share the submitted run with the room; the room and stage are read now, so leaving mid-share can't mix them up */
  async function shareMine(run) {
    if (shared || !run) return; shared = true;
    const r = await store.share({ room: code, name: myName, kind: 'fast', level: S().stage, time: run.time, ghost: run.ghost });
    if (!r.ok) shared = false;   // try again at the end of the race
  }
  function endRace() { raceOn = false; setLocked(false); hooks.raceEnd(); }
  /** the clock ran out: 30 s to pick (straight to Lock in, from playing or watching); not picked in time, the host submits your fastest */
  function timeUp() {
    if (S().locks?.[me]) { card.replaceChildren(el('h2', '', 'Time\'s up'), el('p', 'note', 'Waiting for everyone to pick their run…'), el('div', 'rmWaitClock rmCount', '')); show(true); return; }
    if (!runs.length) { card.replaceChildren(el('h2', '', 'Time\'s up'), el('p', 'note', 'You didn\'t finish a run, so you\'re DNF this time. Waiting for the others to pick…'), el('div', 'rmWaitClock rmCount', '')); show(true); return; }
    openLock();
  }

  // ---------- the show ----------
  async function fetchRuns() {
    const id = ++fetching;
    for (let k = 0; k < 20 && id === fetching && match; k++) {
      const r = await store.list(code);
      if (r.ok) sharedRuns = r.runs;
      if (S().clips.every(c => runOf(c))) return;
      await new Promise(res => setTimeout(res, 1500));
    }
  }
  const runOf = key => sharedRuns.find(r => r.name === nameOf(key) && r.kind === 'fast' && r.level === S().stage) || null;

  function showStep(st) {
    const key = `${st.phase}:${st.i}`, box = card.querySelector('.rmClip');
    if (key !== stepKey) {
      if (step?.playing) hooks.stopClip();
      stepKey = key; show(true);
      const who = st.clips[st.i], time = st.locks[who]?.time, place = st.standings.find(e => e.key === who)?.place;
      // the last replay is the winner's: who it is stays secret until the winner card
      const secret = st.i === st.clips.length - 1 && place === 1;
      step = { key, who, time, secret, place, t0: Date.now(), playing: false, done: false, beeps: 0, missingAt: 0 };
      audio.play('cardReveal');
      box?.replaceChildren(el('p', 'rmKind', `${placeName(place)} place`), el('h2', 'rmWho', secret ? 'Who won?' : nameOf(who)), el('p', 'rmTime', secret ? '' : fmt(time)), el('div', 'rmCount', ''));
      if (!sharedRuns.length || !runOf(who)) fetchRuns();
    }
    if (!step || step.done) return;
    const t = Date.now() - step.t0, cnt = card.querySelector('.rmCount');
    if (!step.playing && t >= CARD_MS) {
      const n = 3 - Math.floor((t - CARD_MS) / 1000);
      if (n >= 1 && step.beeps < 4 - n) { step.beeps = 4 - n; if (cnt) cnt.textContent = String(n); audio.play('countBeep'); }
      if (t >= CARD_MS + COUNT_MS) {
        const run = runOf(step.who);
        if (run) {
          step.playing = true; step.ghost = run.ghost; step.playAt = Date.now(); if (cnt) cnt.textContent = 'GO'; audio.play('countGo');
          show(false); music.setFocus(0.45);
          hooks.playClip(S().stage, run.ghost, step.secret ? `${placeName(step.place)} place` : `${nameOf(step.who)} · ${placeName(step.place)}`);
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
  setInterval(() => { if (match?.isHost() && step?.done && step.skipAt && Date.now() - step.skipAt > 900 && S().phase === 'clips') { step.skipAt = 0; send(match.act('next')); } }, 200);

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
