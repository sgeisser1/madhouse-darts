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
  const p = s.ps[e.pi], after = p.left, before = after + n, mad = out !== 'straight' && after === 2, dry = e.dry - e.dry0;
  if (mad && before === 2) return {pool: 'rstillmad', calm: true};
  if (e.bust) return {pool: 'rbust'};
  if (!p.open || before > 170 && after > 170) return {};
  if (mad) return {pool: 'rmad', calm: true};
  if (dry > 0 || out !== 'double' && one(before, out)) return {pool: e.dry >= 9 ? 'rdrought' : 'rmissed', calm: true};
  if (out === 'double' && LEFT.includes(after)) return {pool: 'left' + after, calm: true};
  if (out === 'double' && BOGEY.includes(after)) return {pool: 'leftbogey'};
  if (one(after, out)) return {pool: n < 60 ? 'rsetup' : null, calm: true};
  return before <= 60 ? {pool: null, calm: true} : {};
}

const other = (s, e) => e.shanghai ? 'rshanghai' : e.win ? 'rwin' : e.bust ? 'rbust' : e.killed?.length ? e.paid ? 'rrevenge' : 'rkill'
  : s.mode === 'cricket' ? e.dealt >= 40 ? 'rdealt' : e.shut ? 'rclosed' : e.nil && e.nil % 3 === 0 ? 'rsilent' : undefined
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
