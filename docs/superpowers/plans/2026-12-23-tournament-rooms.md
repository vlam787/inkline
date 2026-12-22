# Tournament Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Private tournament rooms: join by code, vote and spin for a stage, race for a set time, then watch
the podium and style replays together and vote for the most stylish run.

**Architecture:** Pure room logic (codes, reel, tallies, a host-driven phase machine) in `src/room/`, tested
in node. A tiny Supabase Realtime client (Phoenix websocket protocol, no SDK) carries presence and broadcasts;
a `BroadcastChannel` stand-in with the same interface lets headless checks run several tabs with no network.
The two shared replays per player go in a new `room_runs` table. The views reuse the existing first-person
replay (`watch()` in `src/main.js`), which already shows each run in its runner's look (v4.63).

**Tech Stack:** Plain ES modules, Three.js (existing), WebAudio (existing `audio.js` / `music.js`),
Supabase REST + Realtime websocket, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-23-tournament-rooms-design.md`

## Global Constraints

- No server of our own; Supabase only, with the anon key from `src/online-config.js` (`ONLINE.supabaseUrl`, `ONLINE.supabaseKey`).
- The user runs every SQL snippet; nothing here changes the database.
- Tests and headless checks never write to the real Supabase project: fetch is mocked (GET allowed, never POST)
  and rooms use the local stand-in. No headless or preview run reaches the game's `finish()` (it posts runs);
  headless checks add synthetic runs through the room's test hook instead.
- Don't drive the Browser pane (the user plays there); verify with headless Edge on port 5181
  (`python tools/serve.py 5181`, stopped by task id afterwards) and the scratchpad drivers.
- Stage ids and medal values unchanged. No names, art, sounds or music from other games (no Counter-Strike look).
- Keep the project's secrecy rules for `docs/`, the plan page and VERSIONS.md (see the project notes).
- Keep each file's own line endings (CRLF files: `src/online.js`, `src/view/audio.js`, `src/view/hud.js`,
  `src/sim/ghost.js` and the others listed in the project notes); edit with python `newline=''`.
- Room limits: 8 players; code 5 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`; race 5/10/15 min (default 10);
  stage vote and style vote 30 s each, ending early when all have voted; finish-up banner at 5 min left;
  rules card 5 s; clip countdown 3-2-1; reel about 40 slots, quick spin about 1 s when the vote is unanimous.
- Rules text exactly: "Your fastest time is submitted automatically" and "Try to make a stylish, creative run".
- Each version bump: index.html seal, a VERSIONS.md line, tag, push only when the user says so.

## Review Focus

1. **The host leaves mid-race or mid-show.** The earliest remaining joiner takes over, the clock carries on
   from the broadcast end time (not restarted), and the show resumes at the current step.
2. **A player drops during the show.** Their replay is missing or late: wait up to 8 s, then skip their clip
   with a "replay missing" card; the vote still works without them.
3. **A tab sleeps or the clock drifts.** All timing is from absolute end times (`endsAt` in ms since epoch,
   from the host) compared with `Date.now()`, so a woken tab catches up instead of running long.
4. **Two players with the same board name.** Presence keys are name plus a random 4-char suffix; the second
   join with an existing name is refused with "That name is already in this room".
5. **Late messages.** A vote or lock-in that arrives after its phase ended is ignored by every client the same way.

---

### Task 1: Room rules (pure)

**Files:**
- Create: `src/room/rules.js`
- Test: `tests/room-rules.test.js`

**Interfaces:**
- Produces:
  - `CODE_CHARS: string`, `makeCode(rng = Math.random): string` (5 chars), `isCode(s): boolean` (case-insensitive, returns false for anything else)
  - `ROOM = { max: 8, raceMins: [5, 10, 15], raceDefault: 10, voteMs: 30000, styleVoteMs: 30000, rulesMs: 5000, finishUpMs: 300000, clipWaitMs: 8000 }`
  - `RULES: [string, string]` (the exact rules text)
  - `buildReel(votes: Record<name, stageId>, rng): { slots: stageId[], land: number, winner: stageId, quick: boolean }`
  - `podium(entries: {name, time|null}[]): {name, time, place|null, dnf}[]` (fastest first, DNF last, ties share a place)
  - `styleWinners(votes: Record<voter, name>, players: string[]): { tally: {name, votes}[], winners: string[] }` (own votes and votes for non-players dropped)
  - `randomStage(ids: string[], rng): stageId`

- [ ] **Step 1: Write the failing tests**

```js
test('codes are 5 unambiguous characters', () => { const c = makeCode(() => 0.5); assert.match(c, /^[A-HJKMNP-Z2-9]{5}$/); assert.ok(isCode(c.toLowerCase())); assert.ok(!isCode('AB0O1')); assert.ok(!isCode('ABCD')); });
test('the reel gives each voted stage slots by votes and lands on a slot of the winner', () => {
  const r = buildReel({ a: 's1', b: 's1', c: 's2' }, seq(0.1, 0.2, 0.3));
  assert.equal(r.slots.length, 40); assert.ok(r.slots.filter(s => s === 's1').length > r.slots.filter(s => s === 's2').length);
  assert.equal(r.slots[r.land], r.winner); assert.equal(r.quick, false);
});
test('a unanimous vote is a quick spin straight to that stage', () => { const r = buildReel({ a: 's3', b: 's3' }, Math.random); assert.equal(r.quick, true); assert.equal(r.winner, 's3'); });
test('podium: fastest first, ties share a place, DNF last', () => {
  assert.deepEqual(podium([{ name: 'a', time: 9 }, { name: 'b', time: null }, { name: 'c', time: 8 }, { name: 'd', time: 9 }]).map(e => [e.name, e.place, e.dnf]), [['c', 1, false], ['a', 2, false], ['d', 2, false], ['b', null, true]]);
});
test('style vote: own votes ignored, only 1st named unless tied', () => {
  assert.deepEqual(styleWinners({ a: 'b', b: 'b', c: 'b', d: 'a' }, ['a', 'b', 'c', 'd']).winners, ['b']);
  assert.deepEqual(styleWinners({ a: 'b', b: 'a' }, ['a', 'b']).winners, ['a', 'b']);
  assert.deepEqual(styleWinners({}, ['a', 'b']).winners, []);
});
```

- [ ] **Step 2: Run** `node --test tests/room-rules.test.js` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/room/rules.js`** — Reel: every voted stage gets `max(1, round(40 * votes / total))` slots, trimmed or padded (with the top stage) to 40, shuffled with `rng`; the winner is drawn by vote weight with `rng`; `land` is a slot index of the winner in the range 30–37 (so the reel visibly travels). Quick when one distinct stage.
- [ ] **Step 4: Run** `node --test tests/room-rules.test.js` — Expected: PASS. Then `npm test` — all pass.
- [ ] **Step 5: Commit** `git add src/room/rules.js tests/room-rules.test.js` — "Room rules: codes, reel, podium, style vote".

### Task 2: Live channel (Realtime client and local stand-in)

**Files:**
- Create: `src/room/live.js`
- Test: `tests/room-live.test.js`

**Interfaces:**
- Produces:
  - `createLive({ url, key, WebSocket = globalThis.WebSocket, setInterval, clearInterval })` → `{ channel(topic, { presenceKey }) }`
  - `createLocalLive({ BroadcastChannel = globalThis.BroadcastChannel })` → same shape, for headless multi-tab checks
  - a channel: `{ join(meta): Promise<{ok, reason?}>, send(event, payload), on(event, fn(payload, from)), onPresence(fn(list: {key, meta, at}[])), leave() }`; presence list is sorted by join time `at`.
- Phoenix v1 JSON over `wss://<project>.supabase.co/realtime/v1/websocket?apikey=<key>&vsn=1.0.0`:
  join `{topic:'realtime:room-<CODE>', event:'phx_join', payload:{config:{broadcast:{self:true}, presence:{key}}}, ref, join_ref}`;
  broadcast `{event:'broadcast', payload:{type:'broadcast', event, payload}}`; presence track
  `{event:'presence', payload:{type:'presence', event:'track', payload: meta}}`; incoming `presence_state`
  and `presence_diff` (`joins`/`leaves`); heartbeat `{topic:'phoenix', event:'heartbeat', payload:{}, ref}` every 25 s.

- [ ] **Step 1: Write the failing tests** with a fake WebSocket class that records sent frames and lets the test push frames:
  `test('join sends phx_join with the presence key and resolves on ok reply')`,
  `test('send wraps a broadcast and on() receives others\' broadcasts')`,
  `test('presence_state then presence_diff give a join-ordered list')`,
  `test('heartbeat every 25 s; leave closes cleanly')`,
  `test('a refused join resolves { ok: false }')`,
  and for `createLocalLive` with a fake BroadcastChannel: `test('two local channels see each other\'s sends and presence')`.
- [ ] **Step 2: Run** `node --test tests/room-live.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement both in `src/room/live.js`.** Presence `meta` carries `{ name, at: Date.now() }`. The local stand-in posts `{ topic, kind: 'send'|'hello'|'bye', ... }` on a BroadcastChannel named after the topic and answers `hello` with its own meta so late joiners see everyone.
- [ ] **Step 4: Run** the tests — PASS; `npm test` — all pass.
- [ ] **Step 5: Commit** "Live room channel: Realtime client and a local stand-in".

### Task 3: Room match (the phase machine)

**Files:**
- Create: `src/room/match.js`
- Test: `tests/room-match.test.js`

**Interfaces:**
- Consumes: Task 1 (`ROOM`, `buildReel`, `podium`, `styleWinners`, `randomStage`).
- Produces: `createMatch({ me, now = Date.now, rng = Math.random, stages: string[] })` →
  `{ state, apply(msg, from): string[] /* events for the view */, tick(): msg[] /* host-only messages to broadcast */, setPlayers(list), isHost(): boolean, act(kind, data): msg[] /* my own messages to broadcast */ }`
- `state`: `{ phase: 'lobby'|'vote'|'reel'|'rules'|'race'|'podium'|'clips'|'congrats'|'style'|'styleVote'|'styleResults'|'closed', players: string[], host, raceMins, votes, reel, stage, endsAt, locked: Record<name,{fast:number|null, style:boolean}>, show: { list, i }, styleVotes }`
- Messages (all broadcast; host-only ones are ignored unless `from` is the current host): host `settings {raceMins}`, host `phase {phase, endsAt, ...}`, host `reel {slots, land, winner, quick}`, host `show {step, i}`; anyone `vote {stage}`, `lock {fast, style}`, `styleVote {for}`.
- Host is `players[0]` by join order; `setPlayers` re-derives it, so a departure hands over automatically.

- [ ] **Step 1: Write the failing tests** driving three matches against each other through an in-test relay:
  `test('host starts the vote; votes from all end it early; host broadcasts the reel')`,
  `test('non-voters get a random stage when the vote clock ends')`,
  `test('a vote after the vote phase is ignored')`,
  `test('race ends when everyone has locked in')`,
  `test('race ends at endsAt; finished players auto-lock with their fastest as style; no finish is DNF')`,
  `test('messages claiming host from a non-host are ignored')`,
  `test('the host leaving mid-race hands over and keeps the same endsAt')`,
  `test('style vote: own vote refused, ends early when all voted, winners from styleWinners')`,
  `test('no joins after the stage is locked')`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement `src/room/match.js`.** Phase order: lobby → vote → reel → rules → race → podium → clips (top 3, 3rd→1st) → congrats → style (every style pick, join order) → styleVote → styleResults. The machine is pure: all time from `now()`; `tick()` lets the host advance phases whose `endsAt` has passed or whose early-end condition holds. The show steps are advanced by the host's view (Task 7) through `act('next')`, which only the host may send.
- [ ] **Step 4: Run** — PASS; `npm test` — all pass.
- [ ] **Step 5: Commit** "Room match: phases, host hand-over, votes and lock-ins".

### Task 4: Shared replays (`room_runs`)

**Files:**
- Create: `supabase/rooms.sql`
- Modify: `src/online.js` (CRLF) — add to the board object
- Test: `tests/online.test.js` (append)

**Interfaces:**
- Produces on `createBoard(...)`: `shareRun({ room, name, kind: 'fast'|'style', level, time, ghost }): Promise<{ok, reason?}>` and `roomRuns(room): Promise<{ ok, runs: {name, kind, level, time, ghost}[] }>` (ghosts through `parseGhost`; malformed dropped).
- SQL: `create table if not exists public.room_runs (room text not null check (room ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$'), name text not null check (name ~ '^[A-Za-z0-9 _-]{1,16}$'), kind text not null check (kind in ('fast','style')), level text not null check (level ~ '^[a-z0-9.-]{1,40}$'), time real not null check (time > 0 and time < 3600), ghost jsonb not null check (octet_length(ghost::text) < 600000), created_at timestamptz not null default now(), primary key (room, name, kind));` RLS on; anon/authenticated may insert and select; nobody may update or delete. A commented optional cleanup: `delete from public.room_runs where created_at < now() - interval '1 day';`

- [ ] **Step 1: Write the failing tests** with a mocked fetch: `test('shareRun posts one row to room_runs with the parsed ghost')`, `test('roomRuns reads only that room and drops malformed ghosts')`, `test('shareRun refuses a bad code or name without calling fetch')`.
- [ ] **Step 2: Run** `node --test tests/online.test.js` — FAIL.
- [ ] **Step 3: Implement** in `src/online.js` and write `supabase/rooms.sql`.
- [ ] **Step 4: Run** — PASS; `npm test` — all pass.
- [ ] **Step 5: Commit** "Shared room replays: table and client".

### Task 5: Sounds and music

**Files:**
- Modify: `src/view/audio.js` (CRLF), `src/loops.js`, `src/tracks.js`, `src/main.js` (Cadence list), `src/online.js` (Cadence boards), `src/goals.js`
- Test: `tests/music.test.js`, `tests/tracks.test.js` (append)

**Interfaces:**
- Produces SFX names usable with `audio.play(name)`: `uiTap`, `uiBack`, `roomJoin`, `roomLeave`, `voteCast`, `voteRandom`, `reelTick`, `reelLock`, `countBeep`, `countGo`, `cardReveal`, `podium`, `cheer`, `lockIn`, `finishUp`.
- Produces two loops in `LOOPS` with `room: true`: `room-lobby` (relaxed, ~96 BPM, mood `calm`) and `room-race` (driving, ~160 BPM, mood `upbeat`); `MODE_MUSIC.room = { lobby: 'room-lobby', race: 'room-race' }`. Tracks with `room: true` stay out of the Cadence list, Cadence boards and goals (filter where `TRACKS` feeds those three), but are on the jukebox.

- [ ] **Step 1: Write the failing tests:** `test('every room sound exists')` (each name is a function on the SFX table, via the audio module's exported list), `test('the room loops are valid loops and not Cadence tracks')` (in `trackById`, not in the Cadence board ids from `online.js`, not in goals).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Sounds built from the existing synth helpers (`click`, `ring`, `thump`, `sweep`, `tone`); `reelTick` is a short dry wooden tick with a little pitch drift so a fast run of them doesn't buzz. Loops follow the existing loop format and melody writer.
- [ ] **Step 4: Run** — PASS; `npm test` — all pass.
- [ ] **Step 5: Commit** "Room sounds, lobby and race music".

### Task 6: Lobby, vote, reel and rules screens

**Files:**
- Create: `src/view/roomui.js`, `src/view/reelview.js`
- Modify: `index.html` (a `#room` overlay with panes `#rmStart`, `#rmLobby`, `#rmVote`, `#rmReel`, `#rmRules`, and a Tournament button on the menu next to the mode tabs; CSS in the existing style block, matching the menus)
- Test: `tests/room-reel.test.js` (the reel's easing schedule: pure function `reelSchedule(slots, land, quick) → { durationMs, tickTimes: number[] }`, ticks spaced further apart as it slows; quick ≤ 1200 ms)

**Interfaces:**
- Consumes: Tasks 1–3, 5. `createRoomUI({ live, board, audio, music, levels, puzzles, puzzleLabel, getName, onRaceStart(stageId, endsAt), onShowStep(step) })` → `{ open(), close(), match, onRun(result), lockIn(styleIndex) }`.
- Name: the board name (`localStorage['inkline.name']` via boardUI's getter); without one, the Start pane asks for one and saves it the same way.
- Every button plays a sound (`uiTap`/`uiBack` at least); the lobby plays `MODE_MUSIC.room.lobby`.

- [ ] **Step 1: Write the failing reel schedule test** (`durationMs` 5–7 s normally; tick gaps non-decreasing; quick ≤ 1200 ms).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** the schedule, reel view (a horizontal strip of stage cards with a centre marker, transformed by the schedule, `reelTick` at each tick time, `reelLock` at the end), and the screens: Start (Create with race length / Join with code), Lobby (code big with a copy button, player list with host marked, Start for the host when 2+ players), Vote (every stage and puzzle, Random, 30 s clock, who has voted), Reel, Rules (the two rules, 5 s countdown).
- [ ] **Step 4: Run** the test — PASS; `npm test` — all pass. **Headless check:** two tabs on `http://localhost:5181/?roomlocal` (query flag makes `createRoomUI` use `createLocalLive`) with fakenet: create, join by code, both vote, reel lands, rules count down; screenshots of each pane; no console errors.
- [ ] **Step 5: Commit** "Tournament lobby, vote, reel and rules".

### Task 7: The race

**Files:**
- Modify: `src/main.js`, `src/view/roomui.js`, `index.html` (race clock and finish-up banner in the HUD; Lock in button and run picker on the results card when in a room)

**Interfaces:**
- Consumes: Task 6's `onRaceStart`, `onRun`, `lockIn`; `world.result` (`{ time, ghost, improved, ... }`) from the existing finish flow.
- Produces: in a room race, `begin(stageIndex)` with ghosts off (no ghost to race), the race music, the clock to `endsAt`, and `globalThis.inkline.room` with `{ addRun(result) }` as the headless test hook.

- [ ] **Step 1: Implement** the clock and banner (`finishUp` sound at 5 min left), keeping each finished run (`{ time, ghost }`) for this race, the Lock in picker (this race's runs, fastest marked; choosing one sends `lock` and shares both replays via `shareRun`), auto-lock at the end (fastest as style), and the end of race (back to the room screens; no more starts). Posting to the public board is the normal finish flow: a new personal best posts as it always does.
- [ ] **Step 2:** `npm test` — all pass. **Headless check:** two local tabs reach the race, synthetic runs added with `inkline.room.addRun` (never a real finish), one locks in, the other's clock runs out and auto-locks; the race ends for both; `room_runs` writes go to the mocked fetch only; screenshots of the clock, banner and picker.
- [ ] **Step 3: Commit** "Tournament race: clock, lock-in, shared replays".

### Task 8: The show

**Files:**
- Modify: `src/view/roomui.js`, `src/main.js`, `index.html` (`#rmShow` with leaderboard, card, countdown, congrats, style vote and results panes)

**Interfaces:**
- Consumes: `match.state.show`, `board.roomRuns(room)`, `watch(i, ghost, label)` (exposed as `inkline.watch`), Task 1's `podium`/`styleWinners`, Task 5 sounds.
- During the show the replay bar's speed and exit controls are hidden; the host's view advances with `act('next')` when a clip ends (`replay.t >= ghost.time`) or after `clipWaitMs` if a replay is missing.

- [ ] **Step 1: Implement** leaderboard (1st–3rd announced, DNFs last), card (name + time) → 3-2-1 (`countBeep`, `countGo`) → first-person clip, 3rd→2nd→1st, congratulations (`podium`, `cheer`), each style pick with the same card and countdown, the style vote (own run disabled, 30 s), style results (tally; only the winner named, all names on a tie). Show music is the lobby loop, ducked during clips.
- [ ] **Step 2:** `npm test` — all pass. **Headless check:** three local tabs with synthetic runs (one DNF) go through the whole show in step: same clip on every tab at the same time (within 1 s), a missing replay is skipped after 8 s, own-run vote refused, results correct; screenshots of each screen.
- [ ] **Step 3: Commit** "Tournament show: podium, replays, style vote".

### Task 9: Live check and release

- [ ] **Step 1:** Give the user `supabase/rooms.sql` to run, and ask them to check that Realtime is on for the project (Project Settings → Realtime: public channels allowed).
- [ ] **Step 2:** With the user's go-ahead, a two-device live test on localhost against the real project (Realtime channels leave no rows; the two shared replays per player are deleted afterwards with SQL the user runs). Watch for join, presence, the reel in step, and the show in step.
- [ ] **Step 3:** Version bump (seal + VERSIONS.md line, kept vague), `npm test`, commit, tag; push only when the user says "Push it".
