# Tournament rooms: design

## Why

A player suggested a way for friends to play INKLINE together: race the same stage in a private room, then
watch the best runs and vote on the most stylish one. The game is single-player today, and the leaderboard is
the only shared thing. This adds a social event that keeps the game's core loop (unlimited retries, chasing
your own time) and makes the end of a session something to watch together.

## Goals
- A host makes a room and gets a short code; friends join with it.
- Players vote on the stage, a reel spins to pick it, a rules card shows, then everyone races at once.
- Each player has unlimited runs for a set time; the fastest counts and also posts to the public board.
- Each player picks one of their runs as a style pick.
- A show at the end: podium with the top 3 replays, every style pick replayed, a vote, a style winner.
- Sound on every menu action, lobby music, and race music.

## Non-goals
- Seeing other players live in your world during the race (each plays their own session).
- Public matchmaking or a room browser: rooms are joined by code only.
- Accounts or anti-cheat beyond what the public board already does.
- Spectators who don't race.

## Anti-goals (a failure even if it works)
- Anything that looks or sounds like Counter-Strike's case opening (art, sounds, music). The spin-and-slow
  idea is generic; the look and every sound are our own.
- Test or fake rows left on the real leaderboard or the room tables.
- A room that dies or hangs because one person leaves or stops answering.
- A show so long nobody watches it (hence the room cap).

## Constraints
- Static site on GitHub Pages; no server of our own. Supabase is the only backend, used with the anon key.
- The user runs any SQL themselves; nothing changes the database from here.
- Headless and preview checks never post runs or write room rows to the real project (fetch and the live
  channel are mocked).
- Stage ids and medal values stay unchanged.
- Music is generated in code like the rest of `src/view/music.js`; sounds are synthesised in `src/view/audio.js`.
- No names, art or music from other games.

## Approaches

1. **Supabase Realtime channels (picked).** One channel per room code; presence for who's in the room,
   broadcast for votes, phase changes and lock-ins; a small `room_runs` table for the two replays each player
   shares (too large for a broadcast). Same project and key as the leaderboard, no server. Cost: a new
   dependency on Realtime and one SQL snippet; rooms are only as trustworthy as the clients.
2. **Peer-to-peer (WebRTC) with Supabase only to swap connection details.** No row storage for replays, but
   connections often fail behind home and school networks without a relay server, which we don't have.
   Ruled out.
3. **Polling a rooms table.** Simplest code, but laggy (votes and the reel need everyone in step) and many
   more requests. Ruled out.

The user handed the how to me; approach 1 is my call.

## How it works

### Lobby
- **Create room:** the host picks a race length (5, 10 or 15 minutes; default 10) and gets a 5-character code
  from letters and digits that can't be confused (no 0/O, 1/I/L). The code is shown big with a copy button.
- **Join room:** enter the code. Name is the player's board name (required, as posting is required).
- Up to **8 players**. Once the stage is locked, the room is closed to new joins.
- **Host:** the creator. If the host leaves, the earliest remaining joiner becomes host (presence order).
  The host's client runs the clock and phase changes; every client checks the times it's sent so a host can't
  fast-forward someone else's race.
- Lobby music plays while people wait.

### Vote
- 30-second timer, ending early when everyone has voted. A list of every stage and puzzle stage plus a Random
  button (which picks one for you, shown as your vote). Anyone who doesn't vote is given a random stage.

### Reel
- About 40 slots; each voted stage gets slots in proportion to its votes (at least one each). The host picks
  the landing slot at random by weight and broadcasts it with a seed, so every screen spins the same.
- Clicks as each slot passes, spacing out as it slows, then a lock-in sound.
- **If everyone voted the same stage:** a ~1 second spin and an instant lock.

### Rules card
- Shows the stage and two rules: "Your fastest time is submitted automatically" and "Try to make a stylish,
  creative run". 5-second countdown, then everyone starts together.

### Race
- Race music. Clock on screen; a "finish up" banner at 5 minutes left.
- Unlimited runs. Each finished run's replay is kept on the player's device for this race.
- **Lock in:** pick one of this race's finished runs as your style pick. Your fastest time is then posted to
  the public board as a normal run (with its replay), and the two replays go to `room_runs`.
- The race ends when everyone has locked in, or when the clock runs out. At the end, anyone who finished but
  didn't lock in is locked in automatically with their fastest run as the style pick. Anyone with no finished
  run is DNF.

### Show (everyone watches the same thing in step)
1. **Leaderboard:** everyone's fastest times, DNFs last, with 1st, 2nd and 3rd announced.
2. **Top 3 replays**, in order 3rd, 2nd, 1st. Before each: a card with name and time, then 3, 2, 1. Clips
   play at normal speed in first person, using the existing replay viewer (`src/sim/replay.js`). No speed
   controls.
3. **Congratulations** screen for the winners.
4. **Style clips:** every player's style pick, with the same name-and-time card and 3, 2, 1. First person.
5. **Style vote:** each player picks a favourite, not their own. 30-second timer, ending early when everyone
   has voted.
6. **Style results:** the vote tally, and the winner's name. Only 1st place is named; on a tie, all tied
   players are named.

### Every replay looks as its runner wore it
- Every clip in the show plays in the runner's own customisations (weapon finishes, Mastery finishes,
  kill bursts, speed trail, gate), never the watcher's. This is the same rule the whole game follows since
  v4.63: watching any replay, or racing anyone's ghost, shows it as its runner wore it, and watching never
  changes your own loadout.
- World themes are the exception: a theme reloads the whole page, so clips play in the watcher's theme.

### Sound and music
- A distinct sound for every menu action: join, leave, vote, Random, reel clicks, lock-in, countdown beeps,
  card reveals, podium, winner.
- Two new generated tracks: a relaxed lobby loop, and a driving race track. The show uses the lobby track,
  ducked under the clips.

### Data
- `room_runs` table: room code, name, kind (`fast` or `style`), time, replay, created time. Insert and read
  for anyone; rows older than a day are cleaned by a scheduled delete the user sets up (or ignored, as the
  app reads only its own room code). The user runs the SQL.
- Everything else lives in the Realtime channel and in each client; nothing about a room is kept after it ends.

## Left to the builder
- Exact slot count and spin timing, card and countdown look, sound design within the anti-goals.
- How long a client waits for a missing player's replay before skipping their clip.
- Layout of the lobby and the vote list (should match the game's existing menus).
- Mocking strategy for the Realtime channel in tests and headless checks.
