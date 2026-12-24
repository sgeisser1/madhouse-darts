import test from 'node:test';
import assert from 'node:assert/strict';
import {ahead, games, ratings, chances, dartsToFinish} from '../www/js/elo.js';
import * as E from '../www/js/elo.js';

const cfg = {start: 501, out: 'double', legs: 1};
const x = (left, co = 0) => ({co, left, pts: 501 - left, cfg});
const row = (game, id, won, stats, at = '2026-12-01') => ({game_id: game, player_id: id, mode: 'x01', played_at: at, won, stats});

test('darts still needed, by out rule', () => {
  const t = (out, list) => list.forEach(([left, n]) => assert.equal(dartsToFinish(left, out), n, `${out} ${left}`));
  t('double', [[2, 1], [40, 1], [50, 1], [60, 2], [3, 2], [99, 3], [170, 3], [169, 4], [159, 4], [171, 4], [301, 6], [501, 9]]);
  t('straight', [[60, 1], [57, 1], [61, 2], [180, 3], [181, 4], [23, 2]]);
  t('master', [[60, 1], [3, 1], [1, Infinity], [180, 3], [100, 2]]);
});

test('x01 placings behind the winner', () => {
  assert.equal(ahead('x01', x(2), x(40)), .5);     // one dart each
  assert.equal(ahead('x01', x(40), x(60)), 1);     // 60 needs two
  assert.equal(ahead('x01', x(60), x(170)), 1);
  assert.equal(ahead('x01', x(169), x(40)), 0);    // 169 is no three-dart finish
  assert.equal(ahead('x01', x(300), x(301)), .5);  // six darts each
  assert.equal(ahead('x01', x(300, 1), x(2, 0)), 1);   // legs first
  assert.equal(ahead('x01', {co: 0, pts: 461, cfg}, {co: 0, pts: 200, cfg}), 1);   // older rows: left from points
  const so = {...cfg, out: 'straight'};
  assert.equal(ahead('x01', {co: 0, left: 57, cfg: so}, {co: 0, left: 2, cfg: so}), .5);
});

test('cricket placings', () => {
  const c = (got, marks, variant = 'standard') => ({got, marks, cfg: {variant}});
  assert.equal(ahead('cricket', c(40, 10), c(20, 15)), 1);
  assert.equal(ahead('cricket', c(40, 10, 'cutthroat'), c(20, 15, 'cutthroat')), 0);
  assert.equal(ahead('cricket', c(0, 12, 'noscore'), c(0, 12, 'noscore')), .5);
});

test('shanghai, around the clock and elimination placings', () => {
  assert.equal(ahead('shanghai', {score: 40}, {score: 31}), 1);
  assert.equal(ahead('atc', {at: 12}, {at: 15}), 0);
  assert.equal(ahead('atc', {num: {1: [1, 1], 11: [0, 8]}}, {num: {1: [1, 1], 9: [0, 3]}}), 1);   // older rows: last number aimed at
  assert.equal(ahead('elimination', {score: 0, deaths: 2, pts: 200}, {score: 90, pts: 90}), 0);
  assert.equal(ahead('elimination', {pts: 120, deaths: 0}, {pts: 200, deaths: 1}), .5);            // older rows: unknown after a kill
  assert.equal(games(['a', 'b'].map((id, i) => ({...row('g', id, !i, {score: 9}), mode: 'shanghai'}))).length, 1);
});

test('two players: equals move 12', () => {
  const rs = [];
  for (let i = 0; i < 11; i++) rs.push(row('g' + i, 'a', i % 2 === 0, x(i % 2 ? 0 : 40), `2026-12-${10 + i}`), row('g' + i, 'b', i % 2 === 1, x(i % 2 ? 40 : 0), `2026-12-${10 + i}`));
  const {R, delta, n} = ratings(games(rs));
  assert.equal(delta.get('g0').a, 12);
  assert.equal(n.a, 11);
  assert.ok(Math.abs(R.a + R.b - 2000) < 1e-9);   // nothing is created or lost
});

test('three players: winner gains, the one on a finish beats the one far back', () => {
  const rs = [row('g', 'a', true, x(0)), row('g', 'b', false, x(24)), row('g', 'c', false, x(301))];
  const d = ratings(games(rs)).delta.get('g');
  assert.ok(d.a > 0 && d.b < 0 && d.c < d.b);
  assert.ok(Math.abs(d.a + d.b + d.c) < 1e-9);
});

test('training, warm-up and solo games are not rated', () => {
  assert.equal(games([row('s', 'a', true, x(0)), {...row('w', 'a', true, {...x(0), warm: true})}, row('w', 'b', false, {...x(9), warm: true}), {...row('t', 'a', true, x(0)), mode: 'doubles'}, {...row('t', 'b', false, x(0)), mode: 'doubles'}]).length, 0);
});

test('chances add up to one', () => {
  assert.deepEqual(chances({}, ['a', 'b']), [.5, .5]);
  const [a, b] = chances({a: 1200, b: 1000}, ['a', 'b']);
  assert.ok(Math.abs(a - .76) < .01 && Math.abs(a + b - 1) < 1e-9);
});

test('levels: 50-point steps, start at 4, capped 1 to 10, ups only counts rises', () => {
  assert.deepEqual([700, 899, 900, 1000, 1049, 1050, 1299, 1300, 2000].map(E.level), [1, 1, 2, 4, 4, 5, 9, 10, 10]);
  assert.deepEqual(E.ups({a: 1040, b: 1060, c: 990}, {a: 1055, b: 1045, c: 995}, ['a', 'b', 'c', 'd']), [['a', 5]]);
  assert.deepEqual(E.ups({}, {n: 1051}, ['n']), [['n', 5]]);
});

test('the rating of the cloud counts; matches it does not rate move only players of this device', () => {
  const cloud = [{...row('g', 'a', true, x(0)), elo: 1100, elo_d: 10, synced: true}, {...row('g', 'b', false, x(9)), elo: 890, elo_d: -10, synced: true}];   // a's other matches are not here
  assert.deepEqual(ratings(games(cloud)).R, {a: 1100, b: 890});
  const r = ratings(games([...cloud, row('h', 'a', true, x(0), '2026-12-02'), row('h', 'b', false, x(9), '2026-12-02')]));   // not uploaded yet: worked out on top
  assert.ok(r.R.a > 1100 && r.R.a < 1112 && Math.abs(r.R.a + r.R.b - 1990) < 1e-9);
  const m = ratings(games([...cloud, {...row('m', 'a', true, x(0), '2026-12-03'), mixed: true}, row('m', 'local', false, x(9), '2026-12-03')])).R;
  assert.ok(m.a === 1100 && m.local < 1000);
});
