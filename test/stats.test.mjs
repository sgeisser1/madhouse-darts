import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= {getItem: () => null, setItem() {}, removeItem() {}};
const {bestLegs, compare} = await import('../www/js/stats.js');

const row = (start, bestLeg) => ({won: !!bestLeg, stats: {bestLeg, cfg: {start}, turns: [60], pts: 60, darts: 3, f9p: 60, f9d: 3, dblAtt: 0, co: 0, hiCo: 0}});

test('best leg per start score, unfinished ones left out', () => {
  assert.deepEqual(bestLegs([row(501, 24), row(201, 10), row(501, 19), row(301, 0)]), [['Best leg 201', '10<span class="u"> darts</span>'], ['Best leg 501', '19<span class="u"> darts</span>']]);
});

test('comparison lists every start score any player finished, in order', () => {
  const html = compare('x01', [{i: 0, name: 'A', rows: [row(101, 6), row(501, 20)]}, {i: 1, name: 'B', rows: [row(301, 15)]}]);
  assert.deepEqual([...html.matchAll(/Best leg (\d+)/g)].map(m => +m[1]), [101, 301, 501]);
});
