import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/tracks.js';
import { makeChart, makeCadenceLevel, CAD, gradeFor, ringRadius, pathAt, progressOf, gradeOf, accuracyOf, loadCadenceBest, saveCadenceBest, difficultyOf } from '../src/sim/cadence.js';
import { createWorld, stepWorld } from '../src/sim/world.js';
import { validateLevel } from '../src/sim/levels.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const track = TRACKS.find(t => !t.loop) || TRACKS[0];
const idle = (o = {}) => ({ move: { x: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 }, jumpPressed: false, jumpHeld: false, strikePressed: false, strikeHeld: false, dashPressed: false, slamPressed: false, grapplePressed: false, grappleHeld: false, deflectPressed: false, ...o });

/**
 * A bot that follows the path: it looks along the path at the point a little ahead of where the song says it should be,
 * and slashes or deflects each note (as it asks, or with `wrong` the other button) `offset` seconds from its beat.
 */
function play(level, { offset = 0, slash = true, steer = true, upTo = Infinity, wrong = false, jump = false, skip = 0, release = 1, tough = false } = {}) {
  const w = createWorld(level, null), C = level.cadence, h = 1 / 120, evs = [];
  if (tough) w.cad.hp = 1e9;   // never fails, so a test can count misses past where a run would end
  let ni = 0, held = null;   // held: { key, until } while the bot keeps a hold's button down
  for (let k = 0; k < (C.length + 3) * 120 && w.state !== 'finished' && k * h < upTo; k++) {
    const t = w.state === 'running' ? w.elapsed : 0, p = w.player.body.pos;
    const ahead = pathAt(C, C.sOff + CAD.run * (t + 0.35));
    let fx = ahead.x - p.x, fz = ahead.z - p.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    if (!steer) { fx = 0; fz = -1; }
    const inp = idle({ forward: { x: fx, y: 0, z: fz }, move: { x: fx, z: fz } });
    if (jump && k % 60 === 0) { inp.jumpPressed = true; inp.jumpHeld = true; inp.dashPressed = true; }
    while (ni < C.notes.length && C.notes[ni].t + offset <= t + 1e-9) {
      const n = C.notes[ni];
      if (slash && ni >= skip) {
        const key = (n.kind === 'deflect') !== wrong ? 'deflect' : 'strike';
        inp[key + 'Pressed'] = true;
        if (n.hold) held = { key, until: n.t + offset + n.hold * release };
      }
      ni++;
    }
    if (held && t <= held.until) inp[held.key + 'Held'] = true; else held = null;
    evs.push(...stepWorld(w, inp, h));
  }
  return { w, evs };
}

test('the judge: how far the ring is from the edge when you slash sets the grade', () => {
  assert.equal(gradeFor(0), 'perfect');
  assert.equal(gradeFor(CAD.judge.perfect - 0.001), 'perfect');
  assert.equal(gradeFor(-(CAD.judge.great - 0.001)), 'great');
  assert.equal(gradeFor(CAD.judge.good - 0.001), 'good');
  assert.equal(gradeFor(-(CAD.judge.bad - 0.001)), 'bad');
  assert.equal(gradeFor(CAD.judge.bad + 0.01), null);
});

test('the ring closes onto the edge of the enemy on the beat, and keeps closing past it', () => {
  const lead = 1;
  assert.equal(ringRadius(10, 8.5, lead), null, 'not shown before its lead');
  const far = ringRadius(10, 9, lead), near = ringRadius(10, 9.5, lead), on = ringRadius(10, 10, lead), past = ringRadius(10, 10.1, lead);
  assert.ok(far > near && near > on && on > past, `${far} ${near} ${on} ${past}`);
  assert.ok(Math.abs(on - CAD.edge) < 1e-9, 'just around the enemy on the beat');
  assert.ok(past < CAD.edge && past > 0);
});

test('each song gets its own path: a long winding road with notes on it, the same every time', () => {
  for (const tr of TRACKS.slice(0, 4)) {
    const a = makeCadenceLevel(tr), b = makeCadenceLevel(tr);
    assert.deepEqual(a.blocks, b.blocks);
    assert.equal(validateLevel({ ...a, race: true }).length, 0, validateLevel({ ...a, race: true }).join('; '));
    const C = a.cadence, chart = makeChart(tr);
    assert.equal(C.length, chart.length);
    assert.ok(C.notes.length > 60, `${tr.id}: ${C.notes.length} notes`);
    assert.equal(a.enemies.length, C.notes.length, 'one enemy per note');
    assert.ok(C.turns >= 6, `${tr.id} turns ${C.turns}`);
    // it never folds back over itself: no two floor blocks of different stretches overlap
    const floors = a.blocks.filter(x => x.kind === 'solid' && x.max[1] - x.min[1] <= 1.01);
    let overlaps = 0;
    for (let i = 0; i < floors.length; i++) for (let j = i + 1; j < floors.length; j++) {
      const p = floors[i], q = floors[j];
      if (Math.abs(p.max[1] - q.max[1]) > 4) continue;
      const ox = Math.min(p.max[0], q.max[0]) - Math.max(p.min[0], q.min[0]), oz = Math.min(p.max[2], q.max[2]) - Math.max(p.min[2], q.min[2]);
      if (ox > 0.5 && oz > 0.5 && Math.abs(C.segOf[p.id] - C.segOf[q.id]) > 2) overlaps++;
    }
    assert.equal(overlaps, 0, `${tr.id} folds over itself`);
  }
});

test('you run on your own at a steady pace and steer: following the path, a perfect player gets every note Perfect', () => {
  const lvl = makeCadenceLevel(track), { w, evs } = play(lvl);
  const C = w.cad;
  assert.equal(w.state, 'finished');
  assert.equal(evs.filter(e => e.type === 'cadFall').length, 0, 'never fell off');
  assert.equal(C.counts.miss, 0, JSON.stringify(C.counts));
  assert.ok(C.counts.perfect >= lvl.cadence.notes.length * 0.97, JSON.stringify(C.counts));
  assert.ok(evs.some(e => e.type === 'cadFinish'));
  assert.equal(gradeOf(C), 'S');
});

test('slashes never dash you: no lunge, and your speed stays near the run speed', () => {
  const lvl = makeCadenceLevel(track), { w, evs } = play(lvl, { upTo: 20 });
  assert.ok(evs.some(e => e.type === 'cadHit'));
  assert.ok(!evs.some(e => e.type === 'strike' || e.type === 'dash'), 'no lunge or dash events');
  const v = w.player.body.vel;
  assert.ok(Math.abs(Math.hypot(v.x, v.z) - CAD.run) <= CAD.catchUp + 0.01, `speed ${Math.hypot(v.x, v.z)}`);
});

test('late slashes grade lower, and notes you never slash are misses that cost health and combo', () => {
  const lvl = makeCadenceLevel(track);
  const late = play(lvl, { offset: 0.13, upTo: 30 }).w.cad;
  const holdEnds = lvl.cadence.notes.filter(n => n.hold && n.t < 30).length;   // a hold held to its end counts Perfect, however late it was pressed
  assert.ok(late.counts.good > 5 && late.counts.perfect <= holdEnds, JSON.stringify(late.counts));
  const none = play(lvl, { slash: false, upTo: 30 }).w.cad;
  assert.ok(none.counts.miss > 5 && none.combo === 0 && none.hp < CAD.hp, JSON.stringify(none.counts));
});

test('running straight off the path drops you back onto it where the song is, at a cost', () => {
  const lvl = makeCadenceLevel(track), { w, evs } = play(lvl, { steer: false, upTo: 25 });
  const falls = evs.filter(e => e.type === 'cadFall');
  assert.ok(falls.length >= 1);
  assert.ok(w.cad.hp < CAD.hp);
  assert.equal(typeof falls[0].yaw, 'number', 'tells the view which way the path goes');
});

test('two buttons: notes are slashes or deflects, the wrong button does nothing, and jumping and dashing are off', () => {
  const lvl = makeCadenceLevel(track), C = lvl.cadence;
  assert.ok(C.notes.some(n => n.kind === 'slash') && C.notes.some(n => n.kind === 'deflect'));
  assert.equal(C.gaps.length, 0, 'no gaps: nothing to jump');
  const wrong = play(lvl, { wrong: true, upTo: 20 }).w.cad;
  assert.equal(wrong.counts.perfect + wrong.counts.great + wrong.counts.good + wrong.counts.bad, 0, JSON.stringify(wrong.counts));
  const { w, evs } = play(lvl, { jump: true, upTo: 20 });
  assert.ok(!evs.some(e => ['jump', 'dash', 'airJump', 'slam', 'grapple'].includes(e.type)));
  assert.ok(w.cad.counts.perfect > 5 && w.cad.counts.miss === 0, JSON.stringify(w.cad.counts));
});

test('the best score per song is kept', () => {
  const s = mem();
  assert.equal(loadCadenceBest('x', s), null);
  assert.equal(saveCadenceBest('x', { score: 100, acc: 0.5, grade: 'C' }, s), true);
  assert.equal(saveCadenceBest('x', { score: 50, acc: 0.5, grade: 'C' }, s), false);
  assert.equal(loadCadenceBest('x', s).score, 100);
  assert.equal(accuracyOf({ counts: { perfect: 1, great: 0, good: 0, bad: 0, miss: 1 } }), 0.5);
});

test('the assist walks the road for you, but the hitting is still yours', () => {
  for (const tr of TRACKS.slice(0, 3)) {
    const level = makeCadenceLevel(tr), C = level.cadence, h = 1 / 120;
    // looking the wrong way and steering nowhere, but pressing each note's button on its beat: every note Perfect, no falls
    const w = createWorld(level, null), evs = []; w.cad.assist = true;
    let ni = 0;
    for (let k = 0; k < (C.length + 3) * 120 && w.state !== 'finished'; k++) {
      const inp = idle({ forward: { x: 1, y: 0, z: 0 } }), t = w.state === 'running' ? w.elapsed : 0;
      while (ni < C.notes.length && C.notes[ni].t <= t + 1e-9) { inp[C.notes[ni].kind === 'deflect' ? 'deflectPressed' : 'strikePressed'] = true; ni++; }
      evs.push(...stepWorld(w, inp, h));
    }
    assert.equal(w.cad.counts.perfect, C.notes.length, `${tr.id}: ${JSON.stringify(w.cad.counts)}`);
    assert.ok(!evs.some(e => e.type === 'cadFall'), `${tr.id}: fell off`);
    // pressing nothing: it still walks you along the road, but every note it passes is a miss
    const idleW = createWorld(level, null); idleW.cad.assist = true;
    for (let k = 0; k < 20 * 120 && idleW.state !== 'finished'; k++) stepWorld(idleW, idle(), h);
    assert.ok(idleW.state === 'running' || idleW.cad.failed, 'the song starts on its own');
    assert.equal(idleW.cad.counts.perfect + idleW.cad.counts.great + idleW.cad.counts.good, 0, 'the assist never hits for you');
    assert.ok(idleW.cad.counts.miss > 0);
  }
});

test('the health bar works like a life meter: misses in a row drain it faster and faster until you fail, hits fill it back', () => {
  const level = makeCadenceLevel(track), C = level.cadence;
  // six misses in a row from full ends the run
  let hp = CAD.hp, run = 0, n = 0;
  while (hp > 0) { hp -= CAD.hurt.miss + CAD.hurt.missStep * run; run++; n++; }
  assert.ok(n >= 5 && n <= 7, `${n} misses in a row to fail`);
  // a player who never presses fails partway through the song
  const none = play(level, { slash: false });
  assert.ok(none.w.cad.failed, 'never hitting fails');
  assert.ok(none.w.elapsed < C.length * 0.6, `failed at ${none.w.elapsed.toFixed(1)} of ${C.length.toFixed(0)} s`);
  // a perfect player ends on a full bar
  const good = play(level);
  assert.equal(good.w.cad.hp, CAD.hp);
  // miss the first four, then hit everything: the bar dips, then fills back up
  const lowAt = C.notes[3].t + CAD.judge.bad + 0.05;
  const dip = play(level, { skip: 4, upTo: lowAt }).w.cad.hp, end = play(level, { skip: 4 }).w.cad;
  assert.ok(dip < CAD.hp - 30, `after four misses ${dip}`);
  assert.ok(!end.failed && end.hp === CAD.hp, `refilled to ${end.hp}`);
});

test('every song has a difficulty from its tempo: slower is easier, faster harder, and every level is used', () => {
  assert.equal(difficultyOf({ bpm: 112 }), 'Easy');
  assert.equal(difficultyOf({ bpm: 128 }), 'Normal');
  assert.equal(difficultyOf({ bpm: 150 }), 'Hard');
  assert.equal(difficultyOf({ bpm: 180 }), 'Expert');
  assert.deepEqual([...new Set(TRACKS.map(difficultyOf))].sort(), ['Easy', 'Expert', 'Hard', 'Normal']);
});

test('at the end of the song you come to rest just short of the gate: no running into it, no falling off the end', () => {
  for (const tr of TRACKS.slice(0, 4)) {
    const level = makeCadenceLevel(tr), C = level.cadence, h = 1 / 120;
    for (const assist of [false, true]) {
      const w = createWorld(level, null); w.cad.assist = assist;
      let ni = 0, falls = 0, endSpeeds = [] /* how far along, near the end */, last = [0, -1];
      for (let k = 0; k < (C.length + 3) * 120 && w.state !== 'finished'; k++) {
        const t = w.state === 'running' ? w.elapsed : 0, p = w.player.body.pos;
        // a player who follows the road and, at its end, keeps looking and pushing straight on
        const ahead = pathAt(C, C.sOff + CAD.run * (t + 0.35));
        let fx = ahead.x - p.x, fz = ahead.z - p.z; const fl = Math.hypot(fx, fz);
        if (fl > 1.5) { fx /= fl; fz /= fl; last = [fx, fz]; } else [fx, fz] = last;
        const inp = idle({ forward: { x: fx, y: 0, z: fz }, move: { x: fx, z: fz } });
        while (ni < C.notes.length && C.notes[ni].t <= t + 1e-9) { inp[C.notes[ni].kind === 'deflect' ? 'deflectPressed' : 'strikePressed'] = true; ni++; }
        const evs = stepWorld(w, inp, h);
        falls += evs.filter(e => e.type === 'cadFall').length;
        if (t > C.length - 3) endSpeeds.push(progressOf(C, w.player.body.pos, C.stop));
      }
      assert.equal(w.state, 'finished', `${tr.id}: finished`);
      assert.equal(falls, 0, `${tr.id} assist ${assist}: fell ${falls} times`);
      const g = level.gate, p = w.player.body.pos;
      assert.ok(endSpeeds.length && Math.max(...endSpeeds) <= C.stop + 0.5, `${tr.id}: ran past the stop: ${Math.max(...endSpeeds).toFixed(1)} > ${C.stop.toFixed(1)}`);
      assert.ok(!(p.x > g.min[0] && p.x < g.max[0] && p.z > g.min[2] && p.z < g.max[2]), `${tr.id}: ran into the gate`);
    }
  }
});

const holdSong = () => TRACKS.map(makeCadenceLevel).find(l => l.cadence.notes.filter(n => n.hold).length >= 3);

test('hold notes: some notes are holds, slash or deflect, and nothing else comes until a hold is over', () => {
  const levels = TRACKS.slice(0, 8).map(makeCadenceLevel);
  const holds = levels.flatMap(l => l.cadence.notes.filter(n => n.hold));
  assert.ok(holds.length >= 10, `holds across 8 songs: ${holds.length}`);
  assert.ok(holds.some(n => n.kind === 'slash') && holds.some(n => n.kind === 'deflect'), 'both buttons have holds');
  for (const l of levels) {
    const N = l.cadence.notes, beat = 60 / l.cadence.bpm;
    for (let i = 0; i < N.length; i++) {
      if (!N[i].hold) continue;
      assert.ok(N[i].hold >= CAD.holdMin - 1e-6 && N[i].hold <= Math.max(2 * beat, CAD.holdMin) + 1e-6, `a hold lasts a beat or two, and never under ${CAD.holdMin} s: ${N[i].hold}`);
      if (N[i + 1]) assert.ok(N[i + 1].t >= N[i].t + N[i].hold + CAD.minGap - 1e-6, `${l.id}: note ${i + 1} comes during the hold`);
      assert.ok(N[i].t + N[i].hold <= l.cadence.length, 'a hold ends before the song does');
    }
  }
});

test('holding through a hold scores it twice (press and end); letting go early breaks the combo; missing it misses both', () => {
  const L = holdSong(), C = L.cadence, nh = C.notes.filter(n => n.hold).length, n = C.notes.length;
  const full = play(L).w.cad;
  assert.equal(full.counts.miss, 0, 'held right through: no misses');
  assert.equal(full.counts.perfect, n + nh, 'every press and every hold end is Perfect');
  assert.equal(full.maxCombo, n + nh, 'the combo counts hold ends too');
  const early = play(L, { release: 0.3 }).w.cad;
  assert.equal(early.counts.miss, nh, 'letting go a third of the way in misses each hold end');
  assert.equal(early.counts.perfect, n, 'the presses still count');
  assert.ok(early.maxCombo < full.maxCombo);
  // letting go just before the end is fine
  const nearly = play(L, { release: 0.97 }).w.cad;
  assert.equal(nearly.counts.miss, 0, 'letting go a moment early still finishes the hold');
  // pressing nothing up to the end of the first hold: each tap is one miss, the hold two (its press and its end)
  const firstHold = C.notes.findIndex(x => x.hold);
  const r = play(L, { upTo: C.notes[firstHold].t + C.notes[firstHold].hold + 0.4, slash: false, tough: true });
  assert.equal(r.w.cad.counts.miss, firstHold + 2);
});
