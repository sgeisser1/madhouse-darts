// What a visit was worth, X01 first: two points can be poor, a clever set-up or the way into the madhouse. The voice picks its remark and its tone by this.
import {checkout} from './engine.js';

const one = (left, out) => checkout(left, 1, out).length > 0, LEFT = [4, 32, 40, 50, 170];
const BOGEY = [159, 162, 163, 165, 166, 168, 169];   // no finish in three darts (double out)

// → {pool: remarks for this moment (voice.js knows how likely each is), calm: say the number without disappointment}. {}: judge it by the score alone.
export function moment(s) {
  const e = s.ev, {start, out, legs} = s.cfg, n = e.total;
  if (s.mode !== 'x01') return {pool: other(s, e)};
  if (e.win || e.leg) {
    const d = e.darts.at(-1);
    if (out !== 'straight' && d.n === 1 && d.m === 2) return {pool: 'rmadwin'};
    if (n >= 100) return {pool: n === 170 ? 'rfish' : 'rfinish'};
    return {pool: e.leg ? null : legs > 1 ? 'rwin' : story(s, start, out)};
  }
  if (!e.bust && !s.ps[e.pi].open) return {pool: 'rnotin'};
  const p = s.ps[e.pi], after = p.left, before = after + n, mad = out !== 'straight' && after === 2, dry = e.dry - e.dry0;
  if (mad && before === 2) return {pool: 'rstillmad', calm: true};
  if (e.bust) return {pool: 'rbust'};
  if (before > 170 && after > 170) return {};
  if (mad) return {pool: 'rmad', calm: true};
  if (dry > 0 || out !== 'double' && one(before, out)) return {pool: e.dry >= 9 ? 'rdrought' : 'rmissed', calm: true};
  if (out === 'double' && LEFT.includes(after)) return {pool: 'left' + after, calm: true};
  if (out === 'double' && BOGEY.includes(after)) return {pool: 'leftbogey'};
  if (one(after, out)) return {pool: n < 60 ? 'rsetup' : null, calm: true};
  return before <= 60 ? {pool: null, calm: true} : {};
}

// Cricket, cut-throat: how much the points of this visit hurt each player who got some. → {player index: 2 = the player was about to win or lost the lead late in the game,
// 0 = far behind already, it changes little, 1 = everything else}. Judged by the scores before the visit; a low score is good.
export function sting(s) {
  const to = s.ev.to || {}, was = s.ps.map((q, i) => q.score - (to[i] || 0)), me = s.ev.pi, best = Math.min(...was), now = Math.min(...s.ps.map(q => q.score));
  return Object.fromEntries(Object.keys(to).map(i => {
    const q = s.ps[i], open = Object.values(q.marks).filter(m => m < (s.cfg.hits || 3)).length, led = was[i] === best;
    if (led && (open <= 1 || open <= 3 && was[i] < was[me] && s.ps[me].score === now && q.score > now)) return [i, 2];
    return [i, was[i] - Math.max(...was.filter((_, j) => j !== +i)) >= 100 ? 0 : 1];
  }));
}

// Cricket: where the thrower stands. {last: the only number still open} or {ahead: the player in front, by: points} with everything closed. Otherwise {}.
export function standing(s) {
  const p = s.ps[s.ev.pi], H = s.cfg.hits || 3, open = Object.keys(p.marks).filter(n => p.marks[n] < H), sign = s.cfg.variant === 'standard' ? 1 : -1;
  if (open.length > 1 || s.over) return {};
  if (open.length) return {last: +open[0]};
  const ahead = s.ps.filter(q => q !== p).reduce((a, q) => !a || sign * q.score > sign * a.score ? q : a, null);
  return {ahead, by: Math.abs(ahead.score - p.score)};
}

const other = (s, e) => e.shanghai ? 'rshanghai' : e.win ? 'rwin' : e.bust ? 'rbust' : e.killed?.length ? e.paid ? 'rrevenge' : 'rkill'
  : s.mode === 'cricket' ? Math.max(0, ...Object.values(e.to || {})) >= 160 ? 'rflood' : Object.values(sting(s)).includes(2) ? 'rdenied' : e.dealt >= 40 ? 'rdealt' : e.shut ? 'rclosed' : e.nil && e.nil % 3 === 0 ? 'rsilent' : undefined
  : s.mode === 'atc' ? e.total === 3 ? 'rflying' : e.nil && e.nil % 3 === 0 ? 'rstuck' : undefined : undefined;

// How a match over one leg was won: from far behind, just in time, or with nobody near.
function story(s, start, out) {
  const w = s.ps[s.winner], others = s.ps.filter(p => p !== w), sum = (p, i) => p.st.turns.slice(0, i).reduce((a, b) => a + b, 0);
  const behind = Math.max(0, ...w.st.turns.map((_, i) => Math.max(...others.map(p => sum(p, i))) - sum(w, i)));
  if (!others.length) return 'rwin';
  if (behind >= Math.max(100, start * .3)) return 'rcomeback';
  if (others.some(p => one(p.left, out))) return 'rclose';
  return others.every(p => p.left >= start * .4) ? 'rthrash' : 'rwin';
}

// What is true right now. A remark marked with one of these words (tools/lines.mjs, @word) is only said when it fits.
export function facts(s, now = new Date()) {
  const e = s.ev, ds = e.darts, p = s.ps[e.pi], pts = s.mode === 'x01' || s.mode === 'elimination', count = f => ds.filter(f).length, single = n => count(d => d.n === n && d.m === 1), t = count(d => d.m === 3), full = ds.length === 3;
  const day = now.getDay() % 6 > 0, h = now.getHours(), sum = ds.reduce((a, d) => a + d.n * d.m, 0), others = s.ps.filter(q => q !== p);
  const rest = !e.bust ? null : s.mode === 'x01' ? p.open ? p.left - sum : null : s.mode === 'elimination' ? s.cfg.target - p.score - sum : null;   // where the bust would have landed
  const to = q => s.mode === 'x01' ? -q.left : q.score, gap = others.length && pts && !e.win && !e.leg ? to(p) - Math.max(...others.map(to)) : null;   // > 0: in front
  return {
    pts, miss: full && ds.every(d => !d.n), ones: single(1) >= 2, fives: single(5) >= 2, trio: full && ds[0].n > 0 && ds.every(d => d.m === 1 && d.n === ds[0].n), bnb: full && single(20) === 1 && single(5) === 1 && single(1) === 1, t41: full && single(20) === 2 && single(1) === 1,
    one20: pts && full && count(d => d.n === 20) === 1 && !t, near: pts && !t && single(1) + single(5) > 0, notreble: !t, treble: t > 0, onetreble: t === 1, trebles: t >= 2, three3: t === 3, bed: t === 3 && ds.every(d => d.n === ds[0].n), nearton: pts && e.total >= 90 && e.total < 100,
    many: s.ps.length > 1, crowd: s.ps.length > 2, over: rest < 0, whisker: rest < 0 && rest >= -3, miles: rest <= -20, one: rest === 1, nodouble: rest === 0 && s.cfg.out === 'double',
    behind: gap != null && gap <= -40, ahead: gap >= 40, tight: gap != null && Math.abs(gap) <= 20 && p.st.turns.length >= 4,
    work: day && h >= 8 && h < 17, noon: h >= 11 && h < 13, evening: h >= 18, late: p.st.darts >= 60,
  };
}
// The next player can finish with three darts: how many are needed.
export function required(s) {
  if (s.mode !== 'x01' || s.over || s.ev.leg) return 0;
  const q = s.ps[s.cur];
  return q.open && q.left <= 50 && checkout(q.left, 3, s.cfg.out).length ? q.left : 0;
}
