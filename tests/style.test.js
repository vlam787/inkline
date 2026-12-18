import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, COMBO_WINDOW, createStyle, updateStyle } from '../src/sim/style.js';

const kill = (o = {}) => ({ type: 'kill', enemy: { bonus: false }, via: 'strike', ...o });
const run = (s, secs, speed, evs = []) => { let out = []; const n = Math.round(secs * 120); for (let i = 0; i < n; i++) out.push(...updateStyle(s, i === 0 ? evs : [], speed, 1 / 120)); return out; };

test('ranks run from D to SSS with rising thresholds', () => {
  assert.equal(RANKS[0].letter, 'D');
  assert.equal(RANKS.at(-1).letter, 'SSS');
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i].at > RANKS[i - 1].at);
});

test('kills in quick succession build a combo; it drops after the window', () => {
  const s = createStyle();
  for (let i = 0; i < 4; i++) run(s, 0.5, 20, [kill()]);
  assert.equal(s.combo, 4);
  assert.equal(s.bestCombo, 4);
  run(s, COMBO_WINDOW + 0.1, 20);
  assert.equal(s.combo, 0);
  assert.equal(s.bestCombo, 4);
});

test('a fast killing streak climbs the ranks and announces each new rank', () => {
  const s = createStyle(); const ups = [];
  for (let i = 0; i < 14; i++) ups.push(...run(s, 0.4, 28, [kill()]));
  assert.ok(s.rank >= 4, `rank ${s.rank} points ${s.points}`);
  assert.ok(ups.some(e => e.type === 'rankUp'));
  assert.ok(s.topRank >= s.rank);
});

test('standing still drains the meter; moving fast holds it far longer', () => {
  const a = createStyle(), b = createStyle();
  for (const s of [a, b]) for (let i = 0; i < 8; i++) run(s, 0.3, 25, [kill()]);
  const start = a.points;
  run(a, 3, 0); run(b, 3, 26);
  assert.ok(a.points < start * 0.3, `still ${a.points}/${start}`);
  assert.ok(b.points > start * 0.7, `fast ${b.points}/${start}`);
});

test('bonus and flashy kills are worth more than plain ones; death resets everything', () => {
  const plain = createStyle(), flashy = createStyle();
  run(plain, 0.1, 15, [kill()]);
  run(flashy, 0.1, 15, [kill({ via: 'dash', enemy: { bonus: true } })]);
  assert.ok(flashy.points > plain.points * 1.5);
  run(flashy, 0.1, 15, [{ type: 'death' }]);
  assert.equal(flashy.points, 0); assert.equal(flashy.combo, 0); assert.equal(flashy.rank, 0);
});

test('fill shows progress inside the current rank', () => {
  const s = createStyle();
  run(s, 0.1, 15, [kill()]);
  assert.ok(s.fill > 0 && s.fill <= 1);
});
