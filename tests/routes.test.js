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
