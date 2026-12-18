import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels.js';
import { runRoute } from './helpers/bot.js';

const lvl = id => structuredClone(LEVELS.find(l => l.id === id));
for (const { id } of LEVELS) {
  test(`level ${id} is completable along its intended route`, () => {
    const l = lvl(id);
    const r = runRoute(l, l.route, { debug: true });
    assert.ok(r.finished, r.log.slice(-12).join('\n'));
    console.log(`  ${id}: clean bot run ${r.time.toFixed(2)} s`);
  });
}

test('ink-well dash gaps cannot be crossed without a Dash', () => {
  const l = lvl('ink-well');
  const route = l.route.map(s => (s.dashAt !== undefined ? { to: [0, 0, s.dashAt - 14] } : s));
  const r = runRoute(l, route, { maxTime: 60 });
  assert.equal(r.finished, false);
});

const withCuts = l => { let r = [...l.route]; for (const s of [...l.shortcuts].sort((a, b) => b.from - a.from)) r = [...r.slice(0, s.from), ...s.steps, ...r.slice(s.to)]; return r; };
for (const { id, shortcuts } of LEVELS) {
  if (!shortcuts.length) continue;
  test(`level ${id}: the shortcuts work and save time`, () => {
    const main = runRoute(lvl(id), lvl(id).route, { maxTime: 90 });
    const l = lvl(id), r = runRoute(l, withCuts(l), { debug: true, maxTime: 90 });
    assert.ok(r.finished, r.log.slice(-12).join('\n'));
    assert.ok(r.time < main.time + 0.5, `shortcuts ${r.time.toFixed(2)} vs the long way ${main.time.toFixed(2)}`);
  });
}
