import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, ROOM_SFX } from '../src/view/audio.js';
import { LOOPS, MODE_MUSIC, ROOM_MUSIC, modeTrack } from '../src/loops.js';
import { trackById, TRACKS } from '../src/tracks.js';
import { boardKind } from '../src/online.js';

test('every room sound exists', () => {
  const a = createAudio();
  assert.deepEqual(ROOM_SFX, ['uiTap', 'uiBack', 'roomJoin', 'roomLeave', 'voteCast', 'voteRandom', 'reelTick', 'reelLock', 'countBeep', 'countGo', 'cardReveal', 'podium', 'cheer', 'lockIn', 'finishUp']);
  for (const n of ROOM_SFX) assert.ok(a.has(n), n);
  assert.ok(!a.has('nope'));
});

test('the room has its own lobby and race loops, which are not Cadence songs', () => {
  assert.deepEqual(ROOM_MUSIC, { lobby: 'room-lobby', race: 'room-race' });
  assert.deepEqual(MODE_MUSIC.room, ['room-lobby', 'room-race']); assert.equal(modeTrack('room', 1), 'room-race');
  for (const id of Object.values(ROOM_MUSIC)) {
    const t = trackById(id);
    assert.ok(t && t.loop && t.room, id); assert.ok(LOOPS.includes(t));
    assert.equal(boardKind(`cadence-${id}`), 'time', 'no Cadence board');
  }
  assert.ok(trackById('room-lobby').bpm < trackById('room-race').bpm, 'the lobby is calmer than the race');
  assert.ok(TRACKS.filter(t => !t.room).length >= 29, 'the other songs are all still there');
});
