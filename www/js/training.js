// Training drills. Same shape as the game modes in engine.js, plus prepare(cfg): it fixes everything random
// (order of doubles, quiz questions) when the drill starts, so replaying the darts always gives the same state.
import {checkout, shuffle, val, label} from './engine.js';

const next = (s, open) => { for (let i = 1; i <= s.ps.length; i++) { const j = (s.cur + i) % s.ps.length; if (open(s.ps[j])) return j; } return s.cur; };
const best = (s, score) => s.ps.reduce((b, p, i) => score(p) > score(s.ps[b]) ? i : b, 0);
const rnd = n => shuffle([...Array(n).keys()])[0];

export const SETS = {key: [1, 8, 10, 16, 20], all: [...Array.from({length: 20}, (_, i) => i + 1), 25]};

// ---------- checkout quiz: a start score, one simulated dart, then "what is left?" and "how do you finish it?"
const WHEEL = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], RANGE = {out: [2, 40], low: [41, 80], mid: [81, 120], high: [121, 170]};
const tok = t => t === 'Bull' ? 50 : (t[0] === 'T' ? 3 : t[0] === 'D' ? 2 : 1) * +t.replace(/\D/g, '');
function questions(c) {
  const [lo, hi] = RANGE[c.range], qs = [];
  while (qs.length < c.rounds) {
    const left = lo + rnd(hi - lo + 1), route = checkout(left, 3, 'double')[0];
    if (!route) continue;
    // The dart lands on the target, on the single instead of the treble, or in the neighbouring single.
    const aim = route.split(' ')[0], n = +aim.replace(/\D/g, ''), r = rnd(10), side = WHEEL[(WHEEL.indexOf(n) + (r % 2 ? 1 : 19)) % 20];
    const hit = r < 5 ? aim : aim === 'Bull' || aim === '25' ? (r < 8 ? '25' : String(1 + rnd(20))) : r < 8 && aim !== String(n) ? String(n) : String(side);
    const rest = left - tok(hit);
    if (rest < 2) continue;
    const opts = shuffle([rest, ...shuffle([-20, -10, -2, -1, 1, 2, 3, 10, 20].map(d => rest + d).filter(x => x > 1)).slice(0, 2)]);
    qs.push({kind: 'rest', left, hit, opts: opts.map(String), ans: opts.indexOf(rest)});
    const fin = checkout(rest, 2, 'double')[0], wrong = [];
    for (const d of shuffle([-10, -6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 10])) {
      const w = checkout(rest + d, 2, 'double')[0];
      if (w && w !== fin && !wrong.includes(w) && wrong.length < 2) wrong.push(w);
    }
    if (fin && wrong.length === 2 && qs.length < c.rounds) { const o = shuffle([fin, ...wrong]); qs.push({kind: 'route', left: rest, opts: o, ans: o.indexOf(fin)}); }
  }
  return qs;
}

// ---------- numbers quiz: what is T17 worth, and which double scores 36?
function numbers(c) {
  const qs = [], rings = c.ring === 'mix' ? [2, 3] : [c.ring === 'double' ? 2 : 3], pick3 = (right, wrong) => shuffle([right, ...shuffle([...new Set(wrong)].filter(x => x !== right)).slice(0, 2)]);
  while (qs.length < c.rounds) {
    const m = rings[rnd(rings.length)], n = 1 + rnd(20), near = [-3, -2, -1, 1, 2, 3].map(d => n + d).filter(x => x > 0 && x < 21), prev = qs.at(-1);
    if (prev && prev.n === n && prev.m === m) continue;
    const ask = c.ask === 'mix' ? ['val', 'seg'][rnd(2)] : c.ask;
    const opts = ask === 'val' ? pick3(n * m, [...near.map(x => x * m), n * (5 - m), n * m + 10, n * m - 10].filter(x => x > 0)) : pick3(label({n, m}), near.map(x => label({n: x, m})));
    qs.push({kind: ask, n, m, seg: label({n, m}), left: n * m, opts: opts.map(String), ans: opts.indexOf(ask === 'val' ? n * m : label({n, m}))});
  }
  return qs;
}

// Finishing drills share one engine: an attempt starts on o.start(), ends on a checkout or after cfg.max darts.
const finish = o => ({
  training: true, ...o,
  player(c, i) { const p = {used: 0, done: 0}; p.left = p.start = o.start ? o.start(c, i, p) : 50; return p; },
  stats: () => ({co: 0, coDarts: 0, bulls: 0, tries: 0, hi: 0}),
  dart(s, p, d) {
    const c = s.cfg, st = p.st, open = q => q.done < c.rounds;
    if (s.turn.length === 1) s.t0 = p.left;
    const left = p.left - val(d);
    p.used++;
    const over = (res, ev) => {   // this attempt is finished, one way or the other
      st.tries++; p.done++; Object.assign(p, {used: 0, res}); p.left = p.start = o.start ? o.start(c, s.cur, p) : 50;
      return s.ps.some(open) ? {...ev, next: next(s, open)} : {...ev, win: true, winner: best(s, q => q.st.co * 1e4 - q.st.coDarts)};
    };
    if (left === 0 && d.m === 2) { st.co++; st.coDarts += p.used; st.hi = Math.max(st.hi, p.start); if (p.used === 1) st.bulls++; return over(p.used, {total: s.t0, co: true}); }
    const bust = left < 2;
    p.left = bust ? s.t0 : left;
    if (p.used >= c.max) return over(0, {total: 0, bust, mute: true});
    if (bust) return {bust: true, total: 0, next: next(s, open)};
  },
  end: (s, p) => ({total: s.t0 - p.left, mute: true, next: next(s, q => q.done < s.cfg.rounds)}),
});

export const TRAINING = {
  doubles: {
    name: 'Doubles', desc: 'Key doubles, all 21 or your own set', training: true,
    defaults: {set: 'key', order: 'up', tries: 0, custom: [8, 16, 20]},
    prepare(c) { const t = c.set === 'custom' ? c.custom : SETS[c.set]; return {...c, targets: c.order === 'random' ? shuffle(t) : [...t].sort((a, b) => a - b)}; },
    player: () => ({i: 0, used: 0}),
    stats: () => ({hits: 0, dbl: {}}),   // dbl: {D16: [hits, darts]}
    dart(s, p, d) {
      const c = s.cfg, n = c.targets[p.i], rec = p.st.dbl[label({n, m: 2})] ||= [0, 0], hit = d.n === n && d.m === 2, open = q => q.i < c.targets.length;
      if (s.turn.length === 1) s.th = 0;
      rec[1]++; p.used++;
      if (hit) { rec[0]++; p.st.hits++; s.th++; }
      if (hit || (c.tries && p.used >= c.tries)) { p.i++; p.used = 0; }
      if (open(p)) return;
      if (!c.tries) return {win: true, total: s.th, mute: true};   // until hit: a race, first through wins
      return s.ps.some(open) ? {total: s.th, mute: true, next: next(s, open)} : {win: true, total: s.th, mute: true, winner: best(s, q => q.st.hits * 1e4 - q.st.darts)};
    },
    end: s => ({total: s.th, mute: true, next: next(s, q => q.i < s.cfg.targets.length)}),
  },

  bull50: finish({name: '50 Checkout', desc: 'Bull first, then out on a double', defaults: {rounds: 10, max: 9, show: false}}),
  checkout: finish({name: 'Checkout', desc: 'Random finishes from your range', defaults: {rounds: 10, range: 'low', max: 6, show: false},
    prepare: (c, n = 1) => ({...c, starts: Array.from({length: n}, () => Array.from({length: c.rounds}, () => { const [lo, hi] = RANGE[c.range]; let x; do x = lo + rnd(hi - lo + 1); while (!checkout(x, 3, 'double').length); return x; }))}),
    start: (c, pi, p) => c.starts[pi][Math.min(p.done, c.rounds - 1)]}),
  c121: finish({name: '121', desc: 'Made it: one more · missed: one back', defaults: {rounds: 10, max: 9, show: false},
    start: (c, pi, p) => Math.max(121, (p.start || 121) + (p.res == null ? 0 : p.res ? 1 : -1))}),

  score: {
    name: 'Score', desc: 'As many points as you can', training: true,
    defaults: {rounds: 10},
    player: () => ({score: 0, done: 0}),
    stats: () => ({pts: 0, turns: []}),
    dart(s, p, d) { p.score += val(d); p.st.pts += val(d); },
    end(s, p) {
      const total = s.turn.reduce((a, d) => a + val(d), 0), open = q => q.done < s.cfg.rounds;
      p.done++; p.st.turns.push(total);
      return s.ps.some(open) ? {total, next: next(s, open)} : {total, win: true, winner: best(s, q => q.score)};
    },
  },

  bobs27: {
    name: "Bob's 27", desc: 'Three darts at every double', training: true,
    defaults: {hard: true},
    player: () => ({i: 0, score: 27}),
    stats: () => ({hits: 0, dbl: {}, score: 27}),
    dart(s, p, d) {
      const n = SETS.all[p.i], rec = p.st.dbl[label({n, m: 2})] ||= [0, 0];
      if (s.turn.length === 1) s.th = 0;
      rec[1]++;
      if (d.n === n && d.m === 2) { rec[0]++; p.st.hits++; s.th++; }
    },
    end(s, p) {
      const v = 2 * SETS.all[p.i], open = q => q.i < 21;
      p.st.score = p.score += s.th ? s.th * v : -v;
      p.i = s.cfg.hard && p.score <= 0 ? 21 : p.i + 1;   // classic rule: at zero or below you are out
      return s.ps.some(open) ? {total: s.th, mute: true, next: next(s, open)} : {total: s.th, mute: true, win: true, winner: best(s, q => q.score)};
    },
  },

  target: {
    name: 'Target', desc: 'One number, visit after visit', training: true,
    defaults: {field: 20, ring: 'any', rounds: 10},
    player: () => ({score: 0, done: 0}),
    stats: () => ({hits: 0, marks: 0, tre: 0}),
    dart(s, p, d) {
      const c = s.cfg, on = d.n === c.field, top = on && d.m === (c.field === 25 ? 2 : 3), st = p.st;
      if (s.turn.length === 1) s.th = 0;
      if (on) { st.hits++; st.marks += d.m; }
      if (top) st.tre++;
      const got = c.ring === 'any' ? (on ? d.m : 0) : +top;
      p.score += got; s.th += got;
    },
    end(s, p) {
      const open = q => q.done < s.cfg.rounds;
      p.done++;
      return s.ps.some(open) ? {total: s.th, next: next(s, open)} : {total: s.th, win: true, winner: best(s, q => q.score)};
    },
  },

  quiz: {
    name: 'Checkout Quiz', desc: 'No darts: what is left, how to finish', training: true, quiz: true,
    defaults: {rounds: 10, range: 'mid'},
    prepare: (c, n = 1) => ({...c, qs: Array.from({length: n}, () => questions(c))}),   // every player gets their own questions
    player: () => ({q: 0}),
    stats: () => ({right: 0, asked: 0, ms: 0}),
    dart(s, p, d) {   // a "dart" is an answer: n = chosen option (1–3), t = milliseconds it took
      const q = s.cfg.qs[s.cur][p.q++], ok = d.n === q.ans + 1, open = x => x.q < s.cfg.rounds, ev = {total: 0, quiet: true, ok, right: q.opts[q.ans]};
      p.st.asked++; p.st.ms += d.t || 0;
      if (ok) p.st.right++;
      return s.ps.some(open) ? {...ev, next: next(s, open)} : {...ev, win: true, winner: best(s, x => x.st.right * 1e7 - x.st.ms)};
    },
    end: () => null,
  },
};
// Not a game of its own: a fixed run of drills, played one after the other.
TRAINING.warmup = {name: 'Warm-up', desc: 'Throw in, then 50 Checkout', training: true, hidden: true, defaults: {visits: 3, rounds: 5, max: 9},
  steps: c => [['score', {rounds: c.visits}], ['bull50', {rounds: c.rounds, max: c.max, show: false}]]};
TRAINING.numbers = {...TRAINING.quiz, name: 'Numbers', desc: 'No darts: doubles and trebles by heart', defaults: {rounds: 20, ring: 'mix', ask: 'mix'},
  prepare: (c, n = 1) => ({...c, qs: Array.from({length: n}, () => numbers(c))})};
