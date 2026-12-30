import test from 'node:test';
import assert from 'node:assert/strict';
import {MODES, replay, checkout, shuffle} from '../www/js/engine.js';

const P = n => Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i}));
const D = str => str.split(' ').map(t => t === 'M' ? {n: 0, m: 1} : /^[DT]/.test(t) ? {n: +t.slice(1), m: t[0] === 'D' ? 2 : 3} : {n: +t, m: 1});
const game = (mode, cfg, n, darts) => replay({mode, cfg: {...MODES[mode].defaults, ...cfg}, players: P(n), darts: D(darts)});

test('x01: scoring, bust, double out, stats', () => {
  let s = game('x01', {start: 101}, 1, 'T20 1 M');
  assert.equal(s.ps[0].left, 40);
  s = game('x01', {start: 101}, 1, 'T20 1 M 20 20');           // lands on 0 without a double
  assert.equal(s.ps[0].left, 40); assert.equal(s.ev.bust, true); assert.equal(s.ps[0].st.dblAtt, 3);
  s = game('x01', {start: 101}, 1, 'T20 1 M D20');
  assert.equal(s.over, true); assert.equal(s.ps[0].st.hiCo, 40); assert.equal(s.ps[0].st.bestLeg, 4);
  assert.deepEqual(s.ps[0].st.turns, [61, 40]);
  s = game('x01', {start: 101, out: 'double'}, 1, 'T20 20 20');  // leaves 1
  assert.equal(s.ev.bust, true); assert.equal(s.ps[0].left, 101);
});

test('x01: heatmap counts scoring darts only (more than 170 left)', () => {
  const s = game('x01', {start: 301}, 1, 'T20 T20 20 T20 5 1 D20');   // 301 → 161 after the first visit
  assert.deepEqual(s.ps[0].st.board, {T20: 2, 20: 1});
  assert.deepEqual(game('x01', {start: 101}, 1, 'T20 1 M D20').ps[0].st.fin, {D20: 1});
});

test('x01: double in, legs rotate the starter', () => {
  let s = game('x01', {start: 101, in: 'double'}, 1, '20 D20 1');
  assert.equal(s.ps[0].left, 60);
  s = game('x01', {start: 101, out: 'straight', legs: 2}, 2, 'T20 T7 20');
  assert.equal(s.ps[0].legs, 1); assert.equal(s.cur, 1); assert.equal(s.ps[0].left, 101); assert.equal(s.over, false);
});

test('cricket: marks, points, win', () => {
  let s = game('cricket', {variant: 'standard'}, 2, 'T20 T20 20');
  assert.equal(s.ps[0].score, 80); assert.equal(s.ev.total, 7);
  s = game('cricket', {variant: 'cutthroat'}, 2, 'T20 20 M');
  assert.equal(s.ps[1].score, 20);
  s = game('cricket', {}, 1, 'T20 T19 T18 T17 T16 T15 D25 25');
  assert.equal(s.over, true);
});

test('shanghai: round targets, instant win, final winner', () => {
  let s = game('shanghai', {}, 2, '1 D1 T1');
  assert.equal(s.over, true); assert.equal(s.ev.shanghai, true);
  s = game('shanghai', {rounds: 7}, 2, 'M M M 1 20 M');
  assert.equal(s.ps[1].score, 1); assert.equal(s.round, 2);
});

test('shanghai: play-off when level at the top', () => {
  const X = 'M M M ';
  let g = (n, rounds, d) => game('shanghai', {rounds}, n, d.trim());
  let s = g(3, 1, '1 M M ' + X + '1 M M');              // 1 and 3 are level, 2 is out
  assert.equal(s.over, false); assert.equal(s.ev.tie, true); assert.equal(s.cur, 0); assert.equal(s.aim, 2);
  s = g(3, 1, '1 M M ' + X + '1 M M 2 M M');
  assert.equal(s.cur, 2);
  s = g(3, 1, '1 M M ' + X + '1 M M 2 M M 2 M M');      // still level: next number
  assert.equal(s.over, false); assert.equal(s.cur, 0); assert.equal(s.aim, 3);
  s = g(3, 1, '1 M M ' + X + '1 M M 2 M M 2 M M ' + X + '3 M M');
  assert.equal(s.over, true); assert.equal(s.winner, 2); assert.equal(s.ps[2].st.score, 1);
  s = g(2, 20, X.repeat(40));                           // after 20 the bull, as often as needed
  assert.equal(s.aim, 25); s = g(2, 20, X.repeat(42)); assert.equal(s.aim, 25); assert.equal(s.over, false);
  s = g(2, 20, X.repeat(42) + X + '25 M M'); assert.equal(s.winner, 1);
  s = g(2, 1, '1 M M ' + X); assert.equal(s.winner, 0); // no tie, no play-off
  s = g(1, 1, X); assert.equal(s.over, true);           // alone
  g = d => game('shanghai', {rounds: 1, everyone: true}, 3, d.trim());   // the others stay in and can still win
  s = g('1 M M ' + X + '1 M M 2 M M'); assert.equal(s.cur, 1);
  s = g('1 M M ' + X + '1 M M 2 M M T2 M M ' + X); assert.equal(s.over, true); assert.equal(s.winner, 1);
});

test('cricket: who got how many points in the visit', () => {
  const to = (n, d, cfg) => game('cricket', cfg, n, d).ev.to;
  assert.deepEqual(to(3, 'T20 T20 20'), {1: 80, 2: 80});
  assert.deepEqual(to(3, 'T19 M M T20 M M M M M T20 T20 T19'), {1: 57, 2: 117});   // P1 has closed the 20: only P2 pays for it
  assert.deepEqual(to(2, 'T20 M M'), {}); assert.deepEqual(to(2, 'T20 T20 M', {variant: 'standard'}), {});
});

test('around the clock: order, segments, skip', () => {
  assert.equal(game('atc', {}, 1, '1 2 4').ps[0].target, 3);
  assert.equal(game('atc', {seg: 'double'}, 1, '1 D1 D2').ps[0].target, 3);
  assert.equal(game('atc', {skip: true}, 1, 'T1 D4 6').ps[0].target, 7);
  const say = (cfg, d) => { const {up, now, last} = game('atc', cfg, 1, d).ev; return [up, now, last]; };   // what the voice calls
  assert.deepEqual(say({}, 'T1 M M'), [3, 4, false]); assert.deepEqual(say({}, 'T1 T4 T7'), [9, 10, false]); assert.deepEqual(say({}, 'M M M'), [0, 1, false]);
  assert.deepEqual(say({skip: false}, 'T1 M M'), [1, 2, false]);
  assert.deepEqual(say({top: 4}, 'T1 M M'), [3, 4, true]); assert.deepEqual(say({top: 3, bull: true}, 'T1 M M'), [3, 25, true]);
});

test('elimination: kill on equal score, bust over target', () => {
  let s = game('elimination', {}, 2, '20 20 5 20 20 5');
  assert.equal(s.ps[0].score, 0); assert.equal(s.ps[1].st.kills, 1); assert.deepEqual(s.ev.killed, ['P0']);
  s = game('elimination', {target: 101}, 1, 'T20 20 20 T20');
  assert.equal(s.ev.bust, true); assert.equal(s.ps[0].score, 100);
});

test('checkout suggestions', () => {
  assert.deepEqual(checkout(170, 3, 'double'), ['T20 T20 Bull']);
  assert.equal(checkout(141, 3, 'double')[0], 'T20 T19 D12');
  assert.deepEqual(checkout(40, 1, 'double'), ['D20']);
  assert.equal(checkout(100, 2, 'double')[0], 'T20 D20');
  assert.equal(checkout(100, 3, 'double').length, 2);
  assert.deepEqual(checkout(169, 3, 'double'), []);
  assert.deepEqual(checkout(100, 1, 'double'), []);
});

test('shuffle is a uniform permutation', () => {
  const n = {};
  for (let i = 0; i < 6000; i++) { const k = shuffle([1, 2, 3]).join(''); n[k] = (n[k] || 0) + 1; }
  assert.equal(Object.keys(n).length, 6);
  for (const c of Object.values(n)) assert.ok(c > 850 && c < 1150);
});

test('elimination: per dart or per visit', () => {
  const g = when => ({mode: 'elimination', cfg: {...MODES.elimination.defaults, when}, players: [{id: 'a', name: 'A'}, {id: 'b', name: 'B'}],
    darts: [[20, 1], [0, 1], [0, 1], [20, 1], [5, 1], [0, 1]].map(([n, m]) => ({n, m}))});
  const visit = replay(g('visit')), dart = replay(g('dart'));
  assert.equal(visit.ps[0].score, 20); assert.equal(visit.ps[1].score, 25);   // passed through 20, landed on 25
  assert.equal(dart.ps[0].score, 0); assert.equal(dart.ps[1].st.kills, 1);
});

test('straight-out checkout, cricket hits to close, puppy protection', () => {
  assert.deepEqual(checkout(60, 1, 'straight'), ['T20']);
  assert.equal(checkout(100, 2, 'straight').length, 2);
  const P = [{id: 'a', name: 'A'}, {id: 'b', name: 'B'}], D = a => a.map(([n, m = 1]) => ({n, m}));
  const c = replay({mode: 'cricket', cfg: {variant: 'standard', hits: 1}, players: P, darts: D([[20], [20], [0]])});
  assert.equal(c.ps[0].marks[20], 1); assert.equal(c.ps[0].score, 20);
  const e = replay({mode: 'elimination', cfg: {...MODES.elimination.defaults, puppy: 20}, players: P, darts: D([[20], [0], [0], [20], [0], [0]])});
  assert.equal(e.ps[0].score, 20); assert.equal(e.ps[1].st.kills, 0);
});

test('cricket with custom numbers', () => {
  const g = {mode: 'cricket', cfg: {variant: 'standard', hits: 1, fields: [1, 2, 3, 4, 5, 6]}, players: [{id: 'a', name: 'A'}],
    darts: [1, 2, 3, 4, 5, 6, 20, 0, 0, 25].map(n => ({n, m: 1}))};
  const s = replay(g);
  assert.equal(s.ps[0].marks[20], undefined); assert.equal(s.over, true);
});

test('training: doubles, 50 checkout, quiz', () => {
  const P = [{id: 'a', name: 'A'}], D = a => a.map(([n, m = 1, t]) => ({n, m, t}));
  const dc = MODES.doubles.prepare({...MODES.doubles.defaults, set: 'custom', custom: [16, 8], tries: 3});
  assert.deepEqual(dc.targets, [8, 16]);
  const d = replay({mode: 'doubles', cfg: dc, players: P, darts: D([[8, 1], [8, 2], [0], [16, 1], [16, 3]])});   // D8 second dart; D16 missed three times
  assert.equal(d.over, true); assert.deepEqual(d.ps[0].st.dbl, {D8: [1, 2], D16: [0, 3]});
  const b = replay({mode: 'bull50', cfg: {rounds: 2, max: 6, show: false}, players: P, darts: D([[25, 2], [18], [20], [6, 2]])});   // bull first dart; then 18, bust on 20, D6
  assert.equal(b.over, true); assert.equal(b.ps[0].st.co, 2); assert.equal(b.ps[0].st.bulls, 1); assert.equal(b.ps[0].st.coDarts, 4);
  const qc = MODES.quiz.prepare({rounds: 6, range: 'mid'});
  assert.equal(qc.qs[0].length, 6);
  for (const q of qc.qs[0]) { assert.equal(q.opts.length, 3); assert.equal(new Set(q.opts).size, 3); }
  const q = replay({mode: 'quiz', cfg: qc, players: P, darts: qc.qs[0].map((x, i) => ({n: i ? x.ans + 1 : (x.ans + 1) % 3 + 1, m: 1, t: 1500}))});
  assert.equal(q.over, true); assert.equal(q.ps[0].st.right, 5); assert.equal(q.ps[0].st.ms, 9000);
});

test('training: checkout, 121, score, bobs 27, target', () => {
  const P = [{id: 'a', name: 'A'}], D = a => a.map(([n, m = 1]) => ({n, m}));
  const cc = MODES.checkout.prepare({rounds: 3, range: 'low', max: 3, show: false}, 1);
  assert.equal(cc.starts[0].length, 3); assert.ok(cc.starts[0].every(x => x >= 41 && x <= 80));
  const c = replay({mode: 'c121', cfg: {rounds: 3, max: 3}, players: P, darts: D([[20, 3], [11], [25, 2], [20], [20], [20], [20], [20], [20]])});   // 121 out, then 122 and 121 missed
  assert.equal(c.over, true); assert.equal(c.ps[0].st.co, 1); assert.equal(c.ps[0].st.hi, 121); assert.equal(c.ps[0].start, 121);
  const sc = replay({mode: 'score', cfg: {rounds: 1}, players: P, darts: D([[20, 3], [20, 3], [20]])});
  assert.equal(sc.over, true); assert.equal(sc.ps[0].score, 140); assert.deepEqual(sc.ps[0].st.turns, [140]);
  const b = replay({mode: 'bobs27', cfg: {hard: true}, players: P, darts: D([[1, 2], [1, 2], [0], [0], [0], [0]])});   // 27 + 2 × 2 = 31, then −4
  assert.equal(b.ps[0].score, 27); assert.equal(b.ps[0].i, 2);
  const out = replay({mode: 'bobs27', cfg: {hard: true}, players: P, darts: D(Array(15).fill([0]))});   // −2 −4 −6 −8 −10 = −3: out
  assert.equal(out.over, true); assert.equal(out.ps[0].score, -3);
  const tg = replay({mode: 'target', cfg: {field: 20, ring: 'any', rounds: 1}, players: P, darts: D([[20, 3], [20], [5]])});
  assert.equal(tg.over, true); assert.equal(tg.ps[0].score, 4); assert.equal(tg.ps[0].st.tre, 1);
});

test('training: numbers quiz', () => {
  for (const ask of ['val', 'seg', 'mix']) for (const q of MODES.numbers.prepare({rounds: 40, ring: 'mix', ask}, 1).qs[0]) {
    assert.equal(new Set(q.opts).size, 3);
    assert.equal(q.opts[q.ans], q.kind === 'val' ? String(q.n * q.m) : q.seg);
  }
});
