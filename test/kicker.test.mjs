import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = {getItem: () => null, setItem() {}};
const {rows, matches, side, ratings, forecast, fair} = await import('../www/js/kicker.js');

const names = {a: 'A', b: 'B', c: 'C', d: 'D'};
const log = (slots, goals, at) => rows(slots, goals, names, {}, at);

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

test('kicker: logged details', () => {
  const r = rows([null, 'a', 'c', 'd'], [10, 4], names, {made: 'fair', to: 10}, '2026-12-19T10:00:00Z');
  assert.deepEqual(r.map(x => [x.player_id, x.stats.pos, x.stats.color]), [['a', 'solo', 'blue'], ['c', 'back', 'red'], ['d', 'front', 'red']]);
  assert.deepEqual(r[0].stats.slots, ['a', null, 'c', 'd']);   // solo: no back or front
  assert.equal(r[0].stats.made, 'fair'); assert.equal(r[0].stats.chance, .5); assert.equal(r[0].stats.rating, 1000);
  const m = matches(r)[0];
  assert.equal(m.pos, undefined); assert.equal(m.made, 'fair');   // per-player fields stay on the rows
});

test('kicker: forecast and fair teams', () => {
  const R = {a: 1200, b: 1000, c: 1000, d: 800};
  assert.ok(Math.abs(forecast(['a', 'b', 'c', 'd'], R).chance - .76) < .01);
  for (let i = 0; i < 20; i++) {
    const sl = fair(['a', 'b', 'c', 'd'], R), t0 = sl.slice(0, 2);
    assert.ok(t0.includes('a') === t0.includes('d'), sl.join());   // strongest plays with weakest
  }
  const two = fair(['a', 'b'], R);
  assert.deepEqual([two[1], two[3]], [null, null]);
});
