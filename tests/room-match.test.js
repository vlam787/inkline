import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch } from '../src/room/match.js';
import { ROOM } from '../src/room/rules.js';

// a room in a test: matches joined to a relay that delivers every message to everyone (as Realtime does with self: true)
function room(keys, { stages = ['s1', 's2', 's3'] } = {}) {
  const clock = { t: 1000 }, now = () => clock.t;
  const M = {}; let online = [];
  const send = (from, msgs) => { for (const [ev, data] of msgs) for (const k of online.map(p => p.key)) if (M[k]) send(k, M[k].apply(ev, data, from)); };
  // everyone learns who is here before any message about it goes out
  const presence = list => { list = list.slice().sort((x, y) => x.meta.at - y.meta.at); online = list; const out = list.map(p => [p.key, M[p.key].setPlayers(list)]); for (const [k, msgs] of out) send(k, msgs); };
  const r = {
    clock, M,
    join(key, name = key.toUpperCase()) { M[key] = createMatch({ me: key, now, rng: Math.random, stages, creator: !online.length }); presence([...online, { key, meta: { name, at: clock.t++ } }]); },
    leave(key) { const l = online.filter(p => p.key !== key); delete M[key]; presence(l); },
    act(key, kind, data) { send(key, M[key].act(kind, data)); },
    tick() { for (const k of online.map(p => p.key)) send(k, M[k].tick()); },
    after(ms) { clock.t += ms; r.tick(); },
    phase: key => M[key].state.phase,
  };
  for (const k of keys) r.join(k);
  return r;
}
const toRace = r => { r.act('a', 'start'); for (const k of Object.keys(r.M)) r.act(k, 'vote', { stage: 's2' }); r.after(2000); r.after(ROOM.rulesMs + 10); };

test('the first to join is host; settings and start come only from the host', () => {
  const r = room(['a', 'b']);
  assert.ok(r.M.a.isHost()); assert.ok(!r.M.b.isHost());
  r.act('a', 'settings', { raceMins: 5 }); assert.equal(r.M.b.state.raceMins, 5);
  r.act('b', 'start'); assert.equal(r.phase('b'), 'lobby', 'a non-host cannot start');
  r.act('a', 'start'); assert.equal(r.phase('b'), 'vote'); assert.equal(r.M.b.state.endsAt, r.clock.t + ROOM.voteMs);
  assert.deepEqual(r.M.b.state.names, { a: 'A', b: 'B' });
});

test('a room needs two players to start', () => {
  const r = room(['a']); r.act('a', 'start'); assert.equal(r.phase('a'), 'lobby');
});

test('votes from everyone end the vote early, and every screen gets the same reel', () => {
  const r = room(['a', 'b', 'c']); r.act('a', 'start');
  r.act('b', 'vote', { stage: 's1' }); r.act('c', 'vote', { stage: 's2' }); assert.equal(r.phase('c'), 'vote');
  r.act('a', 'vote', { stage: 's1' });
  assert.equal(r.phase('c'), 'reel'); assert.deepEqual(r.M.c.state.reel, r.M.a.state.reel); assert.equal(r.M.c.state.reel.quick, false);
  assert.equal(r.M.c.state.stage, r.M.c.state.reel.winner);
});

test('a unanimous vote is a quick reel', () => {
  const r = room(['a', 'b']); r.act('a', 'start'); r.act('a', 'vote', { stage: 's3' }); r.act('b', 'vote', { stage: 's3' });
  assert.equal(r.M.b.state.reel.quick, true); assert.equal(r.M.b.state.stage, 's3');
});

test('anyone who does not vote gets a random stage when the vote clock ends; unknown stages are refused', () => {
  const r = room(['a', 'b']); r.act('a', 'start'); r.act('b', 'vote', { stage: 'nope' }); r.act('a', 'vote', { stage: 's1' });
  assert.equal(r.phase('a'), 'vote');
  r.after(ROOM.voteMs + 1);
  assert.equal(r.phase('a'), 'reel'); assert.ok(['s1', 's2', 's3'].includes(r.M.a.state.votes.b));
});

test('a vote after the vote phase is ignored', () => {
  const r = room(['a', 'b']); r.act('a', 'start'); r.act('a', 'vote', { stage: 's1' }); r.act('b', 'vote', { stage: 's1' });
  r.act('b', 'vote', { stage: 's2' }); assert.equal(r.M.a.state.votes.b, 's1');
});

test('reel, then rules, then the race with its clock', () => {
  const r = room(['a', 'b']); r.act('a', 'settings', { raceMins: 5 }); r.act('a', 'start'); r.act('a', 'vote', { stage: 's1' }); r.act('b', 'vote', { stage: 's2' });
  r.after(8000); assert.equal(r.phase('b'), 'rules');
  r.after(ROOM.rulesMs + 1); assert.equal(r.phase('b'), 'race'); assert.equal(r.M.b.state.endsAt, r.clock.t + 5 * 60000);
});

test('the race ends when everyone has locked in; standings and the show order follow', () => {
  const r = room(['a', 'b', 'c']); toRace(r);
  r.act('a', 'run', { time: 12 }); r.act('b', 'run', { time: 9 }); r.act('c', 'run', { time: 10 });
  r.act('a', 'lock', { fast: 12, styleTime: 12 }); r.act('b', 'lock', { fast: 9, styleTime: 14 }); assert.equal(r.phase('a'), 'race');
  r.act('c', 'lock', { fast: 10, styleTime: 10 });
  assert.equal(r.phase('a'), 'podium');
  assert.deepEqual(r.M.a.state.standings.map(s => [s.key, s.place]), [['b', 1], ['c', 2], ['a', 3]]);
  assert.deepEqual(r.M.a.state.clips, ['a', 'c', 'b'], '3rd, 2nd, 1st');
  assert.deepEqual(r.M.a.state.styles, ['a', 'b', 'c'], 'join order');
});

test('the race ends at its clock: finished players are locked in with their fastest as style, the rest DNF', () => {
  const r = room(['a', 'b', 'c']); toRace(r);
  r.act('a', 'run', { time: 12 }); r.act('a', 'run', { time: 11 }); r.act('b', 'lock', { fast: 9, styleTime: 9.5 });
  r.after(ROOM.raceDefault * 60000 + 1);
  assert.equal(r.phase('c'), 'podium');
  const s = r.M.c.state;
  assert.deepEqual(s.locks.a, { fast: 11, styleTime: 11, auto: true });
  assert.deepEqual(s.standings.map(x => [x.key, x.dnf]), [['b', false], ['a', false], ['c', true]]);
  assert.deepEqual(s.clips, ['a', 'b']); assert.deepEqual(s.styles, ['a', 'b']);
});

test('the show steps on only when the host says so: clips, congrats, style clips, style vote', () => {
  const r = room(['a', 'b']); toRace(r);
  r.act('a', 'lock', { fast: 10, styleTime: 10 }); r.act('b', 'lock', { fast: 9, styleTime: 13 });
  r.act('b', 'next'); assert.equal(r.phase('a'), 'podium', 'only the host moves the show');
  const seen = []; for (let k = 0; k < 6; k++) { r.act('a', 'next'); seen.push(`${r.phase('b')}:${r.M.b.state.i}`); }
  assert.deepEqual(seen, ['clips:0', 'clips:1', 'congrats:0', 'style:0', 'style:1', 'styleVote:0']);
  assert.equal(r.M.b.state.endsAt, r.clock.t + ROOM.styleVoteMs);
});

test('style vote: your own run is refused, it ends early when everyone has voted, and names the winner', () => {
  const r = room(['a', 'b', 'c']); toRace(r);
  for (const [k, t] of [['a', 10], ['b', 11], ['c', 12]]) r.act(k, 'lock', { fast: t, styleTime: t });
  while (r.phase('a') !== 'styleVote') r.act('a', 'next');
  r.act('a', 'styleVote', { for: 'a' }); assert.equal(r.M.b.state.styleVotes.a, undefined);
  r.act('a', 'styleVote', { for: 'c' }); r.act('b', 'styleVote', { for: 'c' }); assert.equal(r.phase('a'), 'styleVote');
  r.act('c', 'styleVote', { for: 'b' });
  assert.equal(r.phase('a'), 'styleResults'); assert.deepEqual(r.M.b.state.styleResult.winners, ['c']);
  r.act('a', 'next'); assert.equal(r.phase('b'), 'done');
});

test('messages claiming to be the host from anyone else are ignored', () => {
  const r = room(['a', 'b']);
  r.M.a.apply('snap', { ...r.M.a.state, phase: 'race', seq: 999 }, 'b');
  assert.equal(r.phase('a'), 'lobby');
});

test('the host leaving mid-race hands over and keeps the same clock', () => {
  const r = room(['a', 'b', 'c']); toRace(r);
  const ends = r.M.b.state.endsAt;
  r.leave('a');
  assert.ok(r.M.b.isHost()); assert.equal(r.phase('c'), 'race'); assert.equal(r.M.c.state.endsAt, ends);
  r.act('b', 'lock', { fast: 9, styleTime: 9 }); r.act('c', 'lock', { fast: 8, styleTime: 8 });
  assert.equal(r.phase('c'), 'podium', 'only players still here need to lock in');
  assert.ok(r.M.c.state.standings.find(s => s.key === 'a').dnf, 'the leaver is DNF');
});

test('a lost message is sent again when the host\'s copy lacks it', () => {
  const r = room(['a', 'b']); r.act('a', 'start');
  const msgs = r.M.b.act('vote', { stage: 's1' });   // never delivered
  assert.deepEqual(msgs, [['vote', { stage: 's1' }]]);
  r.after(3100);   // the host's regular copy arrives without b's vote, so b sends it again
  assert.equal(r.M.a.state.votes.b, 's1');
});

test('no one joins after the stage is locked; a room holds at most 8', () => {
  const r = room(['a', 'b']); r.act('a', 'start'); r.act('a', 'vote', { stage: 's1' }); r.act('b', 'vote', { stage: 's1' });
  r.join('late'); assert.equal(r.phase('late'), 'closed'); assert.ok(!r.M.a.state.roster.includes('late'));
  const big = room(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']);
  assert.equal(big.M.p0.state.roster.length, 8); assert.equal(big.phase('p8'), 'full');
});

test('a newcomer whose clock is behind does not take over: the host stays while it is here', () => {
  const r = room(['a', 'b']); r.act('a', 'settings', { raceMins: 15 }); r.act('a', 'start'); r.act('b', 'vote', { stage: 's2' });
  r.clock.t -= 100000;   // the newcomer's join time sorts before everyone else's
  r.join('c');
  assert.ok(r.M.a.isHost(), 'a is still host'); assert.ok(!r.M.c.isHost());
  assert.equal(r.phase('c'), 'vote', 'the newcomer took the host\'s copy'); assert.equal(r.M.c.state.raceMins, 15);
  assert.equal(r.M.b.state.votes.b, 's2', 'nothing was wiped');
});

test('a second player with a name already in the room is not let in', () => {
  const r = room(['a1', 'b2']);
  r.join('a9', 'A1');   // the same name as a1
  assert.deepEqual(r.M.a1.state.roster, ['a1', 'b2']); assert.equal(r.phase('a9'), 'full');
  assert.ok(r.M.a9.state.dupName, 'the newcomer can tell why');
});

test('a player who drops and comes back with the same key keeps their place, even mid-race', () => {
  const r = room(['a', 'b', 'c']); toRace(r);
  r.act('c', 'run', { time: 9 });
  r.leave('c'); r.join('c');
  assert.equal(r.phase('c'), 'race'); assert.ok(r.M.a.state.roster.includes('c'));
});

test('a joiner who briefly sees only itself does not make itself host', () => {
  const now = () => 5000;
  const a = createMatch({ me: 'a', now, stages: ['s1'], creator: true }), b = createMatch({ me: 'b', now, stages: ['s1'] });
  const A = { key: 'a', meta: { name: 'A', at: 1 } }, B = { key: 'b', meta: { name: 'B', at: 2 } };
  assert.ok(a.setPlayers([A]).length, 'the creator, alone, is host');
  assert.deepEqual(b.setPlayers([B]), [], 'the joiner, alone for a moment, is not');
  const msgs = a.setPlayers([A, B]); b.setPlayers([A, B]);
  for (const [ev, d] of msgs) b.apply(ev, d, 'a');
  assert.ok(a.isHost() && !b.isHost()); assert.deepEqual(b.state.roster, ['a', 'b']);
});

test('if two players both think they are host, they settle on the same one', () => {
  const now = () => 5000;
  const a = createMatch({ me: 'a', now, stages: ['s1'], creator: true }), b = createMatch({ me: 'b', now, stages: ['s1'], creator: true });
  const A = { key: 'a', meta: { name: 'A', at: 1 } }, B = { key: 'b', meta: { name: 'B', at: 2 } };
  a.setPlayers([A]); b.setPlayers([B]);   // each alone: each made itself host
  const sa = a.setPlayers([A, B]), sb = b.setPlayers([A, B]);   // then they see each other, and send their copies
  for (const [ev, d] of sa) b.apply(ev, d, 'a');
  for (const [ev, d] of sb) a.apply(ev, d, 'b');
  assert.equal(a.hostKey(), b.hostKey()); assert.ok(a.isHost() !== b.isHost());
});

test('when the tournament ends, everyone is given the next room to move to together, after a short pause', async () => {
  const { isCode } = await import('../src/room/rules.js');
  const r = room(['a', 'b', 'c']); toRace(r);
  for (const [k, t] of [['a', 10], ['b', 11], ['c', 12]]) r.act(k, 'lock', { fast: t, styleTime: t });
  while (r.phase('a') !== 'styleVote') r.act('a', 'next');
  r.act('a', 'styleVote', { for: 'b' }); r.act('b', 'styleVote', { for: 'c' }); r.act('c', 'styleVote', { for: 'a' }); r.act('a', 'next');
  assert.equal(r.phase('b'), 'done');
  const n = r.M.b.state.next;
  assert.ok(n && isCode(n.code)); assert.equal(n.at, r.clock.t + ROOM.backMs); assert.equal(r.M.c.state.next.code, n.code);
  assert.equal(r.M.b.state.next.raceMins, r.M.b.state.raceMins, 'the race length carries over');
});
