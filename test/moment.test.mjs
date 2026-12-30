import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../www/js/engine.js';
import {moment, facts, required, sting, standing} from '../www/js/moment.js';

// play(visits, cfg): "T20 T20 20", players take turns; → the moment of the last visit
const dart = t => { const [, m, n] = t.match(/^([SDT]?)(\d+)$/); return {n: +n, m: {'': 1, S: 1, D: 2, T: 3}[m]}; };
const play = (visits, cfg = {}, players = 1) => moment(replay({mode: 'x01', cfg: {start: 501, in: 'straight', out: 'double', legs: 1, ...cfg}, players: Array.from({length: players}, (_, i) => ({id: 'p' + i, name: 'P' + i})), darts: visits.flatMap(v => v.split(' ').map(dart))}));
const is = (m, pool, calm) => { assert.equal(m.pool, pool); assert.equal(!!m.calm, !!calm); };

test('far from a finish only the score counts', () => is(play(['1 1 1']), undefined));
test('two from four is no poor visit: it is the madhouse', () => is(play(['2 0 0'], {start: 4}), 'rmad', true));
test('still two left', () => { is(play(['0 0 0'], {start: 2}), 'rstillmad', true); is(play(['20'], {start: 2}), 'rstillmad', true); });
test('a small score that leaves a double', () => is(play(['0 0 1'], {start: 37}), 'rsetup', true));
test('famous numbers left', () => { is(play(['0 0 5'], {start: 45}), 'left40', true); is(play(['T20 T20 T20'], {start: 350}), 'left170', true); is(play(['20 1 0'], {start: 190}), 'leftbogey'); });
test('darts at a double: missed, then a drought', () => { is(play(['0 0 0'], {start: 40}), 'rmissed', true); is(play(['0 0 0', '0 0 0', '0 0 0'], {start: 40}), 'rdrought', true); });
test('bust', () => is(play(['T20'], {start: 41}), 'rbust'));
test('wins', () => {
  is(play(['D1'], {start: 2}), 'rmadwin');
  is(play(['T20 T20 D25'], {start: 170}), 'rfish');
  is(play(['T20 D20'], {start: 100}), 'rfinish');
  is(play(['1 0 0', '20 20 21', 'T20 0 0', '0 0 0', 'D20'], {start: 101}, 2), 'rclose');
  is(play(['T20 0 0', '1 1 1', '1 0 D20'], {start: 101}, 2), 'rthrash');
  is(play(['1 1 1', 'T20 T20 T20', 'T20 T20 T20', '1 1 1', 'T20 T17 D18'], {start: 330}, 2), 'rfinish');
  is(play(['1 1 1', 'T20 T20 20', 'T20 T20 0', '1 1 1', '20 20 D9'], {start: 181}, 2), 'rcomeback');
});
test('other out rules', () => { is(play(['1 0 0'], {start: 3, out: 'straight'}), 'rmissed', true); is(play(['0 0 0'], {start: 60, out: 'master'}), 'rmissed', true); });
test('other games keep judging by the score', () => assert.equal(moment({mode: 'elimination', cfg: {}, ev: {total: 5}}).pool, undefined));

const game = (mode, cfg, visits, players = 2) => moment(replay({mode, cfg, players: Array.from({length: players}, (_, i) => ({id: 'p' + i, name: 'P' + i})), darts: visits.flatMap(v => v.split(' ').map(dart))})).pool;
const EL = {target: 301, out: 'straight', when: 'dart', puppy: 0, count: 'down'}, CR = {variant: 'cutthroat', hits: 3, fields: [15, 16, 17, 18, 19, 20]}, CL = {seg: 'any', bull: false, skip: true, top: 20};
test('Elimination: thrown out, then paid back', () => {
  assert.equal(game('elimination', EL, ['20 0 0', '20 0 0']), 'rkill');
  assert.equal(game('elimination', EL, ['20 0 0', '20 0 0', '20 0 0']), 'rrevenge');
  assert.equal(game('elimination', EL, ['20 0 0', '20 0 0', '5 0 0']), undefined);
  assert.equal(game('elimination', EL, ['20 0 0', '20 0 0', '20 0 0', '1 0 0', '1 0 0']), undefined);
});
test('Cricket: closed, dealt, silent', () => {
  assert.equal(game('cricket', CR, ['T20 0 0', 'T20 0 0']), 'rclosed');
  assert.equal(game('cricket', CR, ['T20 0 0']), undefined);
  assert.equal(game('cricket', CR, ['T20 T20 0']), 'rdealt');
  assert.equal(game('cricket', CR, ['T20 T20 T20']), 'rdealt');       // 120 for one player
  assert.equal(game('cricket', CR, ['T20 0 0', '0 0 0', 'T20 T20 T20']), 'rflood');       // 180
  assert.equal(game('cricket', CR, ['T20 T20 0'], 4), 'rdealt');      // 60 each
  assert.equal(game('cricket', CR, ['0 0 0', '20 0 0', '0 0 0', '20 0 0', '1 2 3']), 'rsilent');
  assert.equal(game('cricket', CR, ['0 0 0', '20 0 0', '0 0 0', '20 0 0']), undefined);
  assert.equal(game('cricket', CR, ['T20 0 0'], 1), undefined);
});
test('Cricket: points hurt by the situation', () => {
  const C2 = {...CR, fields: [19, 20]}, st = (v, n = 2, cfg = C2) => sting(replay({mode: 'cricket', cfg, players: Array.from({length: n}, (_, i) => ({id: 'p' + i, name: 'P' + i})), darts: v.flatMap(x => x.split(' ').map(dart))}));
  assert.deepEqual(st(['T20 20 0'], 2, CR), {1: 1});                                        // early on: nothing special
  assert.deepEqual(st(['T20 0 0', 'T19 T25 0', '20 0 0']), {1: 2});                         // only the 20 is open, level on points: one 20 stops the win
  assert.equal(game('cricket', C2, ['T20 0 0', 'T19 T25 0', '20 0 0']), 'rdenied');
  assert.deepEqual(st(['T20 0 0', '0 0 0', 'T20 0 0', 'T20 T20 0', '0 0 0', '0 0 0', 'T20 0 0'], 3, CR), {1: 0});   // 120 behind already
});
test('Cricket: where the thrower stands', () => {
  const at = (v, cfg) => { const {ahead, ...r} = standing(replay({mode: 'cricket', cfg: {...CR, fields: [19, 20], ...cfg}, players: ['A', 'B'].map(name => ({id: name, name})), darts: v.flatMap(x => x.split(' ').map(dart))})); return {...r, ...(ahead && {ahead: ahead.name})}; };
  assert.deepEqual(at(['T20 0 0']), {});
  assert.deepEqual(at(['T20 T19 0']), {last: 25});
  assert.deepEqual(at(['T20 20 20', 'T20 T19 0', '0 0 0', 'D25 25 0']), {ahead: 'A', by: 40});
  assert.deepEqual(at(['T20 20 20', 'T20 T19 0', '0 0 0', 'D25 25 0'], {variant: 'standard'}), {ahead: 'A', by: 40});
});
test('Shanghai and Around the Clock', () => {
  assert.equal(game('shanghai', {rounds: 7, instant: true}, ['1 D1 T1']), 'rshanghai');
  assert.equal(game('shanghai', {rounds: 7, instant: false}, ['1 D1 T1']), 'rshanghai');
  assert.equal(game('atc', CL, ['1 2 3']), 'rflying');
  assert.equal(game('atc', CL, ['5 5 5', '1 0 0', '5 5 5', '2 0 0', '5 5 5']), 'rstuck');
});

const at = (visits, cfg = {}, players = 2, mode = 'x01') => replay({mode, cfg: {start: 501, in: 'straight', out: 'double', legs: 1, ...cfg}, players: Array.from({length: players}, (_, i) => ({id: 'p' + i, name: 'P' + i})), darts: visits.flatMap(v => v.split(' ').map(dart))});
const yes = (s, on, off = '') => { const f = facts(s, new Date(2026, 11, 23, 12)); for (const k of on.split(' ')) assert.equal(!!f[k], true, k); for (const k of off.split(' ').filter(Boolean)) assert.equal(!!f[k], false, 'not ' + k); };
test('facts: a remark is only said when it is true', () => {
  yes(at(['20 5 1']), 'pts bnb near one20 notreble many work noon', 'crowd miss ones treble evening over');
  yes(at(['20 3 3']), 'one20', 'bnb near');
  yes(at(['0 0 0']), 'miss notreble', 'near ones trio');
  yes(at(['1 1 5']), 'ones near'); yes(at(['20 20 1']), 't41'); yes(at(['20 20 20']), 'trio');
  yes(at(['T20 T20 T20'], {}, 3), 'bed three3 trebles crowd', 'onetreble notreble');
  yes(at(['0 0 0', '20 0 0'], {hits: 3, variant: 'cutthroat', fields: [20]}, 2, 'cricket'), 'notreble', 'pts near one20');
});
test('facts: the kinds of bust', () => {
  yes(at(['20 20'], {start: 40}), 'nodouble', 'over one'); yes(at(['20 19'], {start: 40}), 'one', 'over nodouble');
  yes(at(['T14'], {start: 40}), 'over whisker', 'miles one'); yes(at(['T20'], {start: 40}), 'over miles', 'whisker');
  yes(at(['1 0 0']), 'pts', 'over one nodouble whisker miles');
});
test('facts: in front or behind', () => {
  yes(at(['T20 0 0', '1 0 0']), 'behind', 'ahead tight'); yes(at(['1 0 0', 'T20 0 0']), 'ahead', 'behind');
  yes(at(['1 0 0'], {}, 1), 'pts', 'ahead behind tight many');
});
test('double in, and what the next player needs', () => {
  is(moment(at(['20 20 20'], {in: 'double'}, 1)), 'rnotin');
  assert.equal(required(at(['20 0 0', '1 0 0'], {start: 60})), 40);
  assert.equal(required(at(['20 0 0'], {start: 60})), 0);
  assert.equal(required(at(['20 0 0'], {start: 40, in: 'double'})), 0);
});
