import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = {getItem: () => null, setItem() {}};
const {rows, matches, side, ratings} = await import('../www/js/kicker.js');

const names = {a: 'A', b: 'B', c: 'C', d: 'D'};
const log = (slots, goals, at) => rows(slots, goals, names, at);

test('kicker: rows, matches and one player\'s view', () => {
  const r = log(['a', 'b', 'c', null], [10, 7], '2026-12-18T10:00:00Z');
  assert.equal(r.length, 3);
  assert.deepEqual(r.map(x => x.won), [true, true, false]);
  const [m] = matches(r);
  assert.deepEqual(m.teams, [['a', 'b'], ['c']]);
  assert.equal(m.team, undefined);
  assert.deepEqual(side(m, 'b'), {m, won: true, gf: 10, ga: 7, mates: ['a'], opps: ['c'], pos: 'Front', fmt: '2 v 1'});
  assert.equal(side(m, 'c').pos, 'Solo vs 2');
  assert.equal(side(m, 'd'), null);
  assert.deepEqual(matches(log([null, 'a', 'c', null], [3, 10]))[0].teams, [['a'], ['c']]);   // front slot alone is solo
});

test('kicker: ratings', () => {
  const ms = matches([...log(['a', null, 'b', null], [10, 0], '2026-12-18T10:00:00Z'), ...log(['a', null, 'b', null], [9, 10], '2026-12-18T11:00:00Z')]);
  const {R, hist} = ratings(ms);
  assert.equal(R.a + R.b, 2000);                           // zero sum
  assert.ok(R.a > 1000);                                   // the 10–0 counts more than the 9–10
  assert.equal(hist.a.length, 3);
  const even = ratings(matches(log(['a', 'b', 'c', 'd'], [10, 9]))).R;
  assert.equal(even.a, even.b); assert.equal(even.c, 2000 - even.a);
});
