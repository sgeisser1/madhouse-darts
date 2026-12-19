import test from 'node:test';
import assert from 'node:assert/strict';
import {ahead, games, ratings, chances} from '../www/js/elo.js';

const cfg = {start: 501, out: 'double', legs: 1};
const x = (left, co = 0) => ({co, left, pts: 501 - left, cfg});
const row = (game, id, won, stats, at = '2026-12-01') => ({game_id: game, player_id: id, mode: 'x01', played_at: at, won, stats});

test('x01 placings behind the winner', () => {
  assert.equal(ahead('x01', x(2), x(32)), .5);     // both on a finish: level
  assert.equal(ahead('x01', x(32), x(200)), 1);    // on a finish beats not on one
  assert.equal(ahead('x01', x(169), x(40)), 0);    // 169 is no finish
  assert.equal(ahead('x01', x(250), x(290)), .5);  // less than a visit apart
  assert.equal(ahead('x01', x(200), x(300)), 1);
  assert.equal(ahead('x01', x(300, 1), x(2, 0)), 1);   // legs first
  assert.equal(ahead('x01', {co: 0, pts: 401, cfg}, {co: 0, pts: 200, cfg}), 1);   // older rows: left from points
});

test('cricket placings', () => {
  const c = (got, marks, variant = 'standard') => ({got, marks, cfg: {variant}});
  assert.equal(ahead('cricket', c(40, 10), c(20, 15)), 1);
  assert.equal(ahead('cricket', c(40, 10, 'cutthroat'), c(20, 15, 'cutthroat')), 0);
  assert.equal(ahead('cricket', c(0, 12, 'noscore'), c(0, 12, 'noscore')), .5);
});

test('two players: newcomers move 24, later 12 between equals', () => {
  const rs = [];
  for (let i = 0; i < 11; i++) rs.push(row('g' + i, 'a', i % 2 === 0, x(i % 2 ? 0 : 40), `2026-12-${10 + i}`), row('g' + i, 'b', i % 2 === 1, x(i % 2 ? 40 : 0), `2026-12-${10 + i}`));
  const {R, delta, n} = ratings(games(rs));
  assert.equal(delta.get('g0').a, 24);
  assert.equal(n.a, 11);
  assert.ok(Math.abs(R.a + R.b - 2000) < 1e-9);   // same K for both: nothing is created or lost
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
