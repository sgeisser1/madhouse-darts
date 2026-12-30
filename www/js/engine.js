// Game logic. A game is {mode, cfg, players, darts[]}; state is always derived by replaying the darts.
import {TRAINING} from './training.js';
export const val = d => d.n * d.m;
export const label = d => d.n === 0 ? 'Miss' : d.n === 25 ? (d.m === 2 ? 'Bull' : '25') : ['', 'D', 'T'][d.m - 1] + d.n;
const round = s => s.po?.round ?? Math.floor(s.turns / s.ps.length) + 1;
const aim = s => round(s) > 20 ? 25 : round(s);   // shanghai: the number of the round; a play-off after round 20 goes for the bull
export const fields = c => [...(c.fields || [15, 16, 17, 18, 19, 20]), 25];   // cricket: six numbers of your choice plus the bull

function randInt(n) { // unbiased, from the OS entropy pool
  const max = Math.floor(2 ** 32 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= max);
  return b[0] % n;
}
export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function x01Turn(s, p, total) {
  const st = p.st;
  st.pts += total; st.turns.push(total);
  if (s.t0.legDarts < 9) { st.f9p += total; st.f9d += s.turn.length; }
  return {total, dry: p.dry, dry0: s.t0.dry};
}

export const MODES = {
  x01: {
    name: 'X01', desc: '101 to 1001 · straight, double or master out',
    defaults: {start: 501, in: 'straight', out: 'double', legs: 1},
    player: c => ({left: c.start, open: c.in === 'straight', legs: 0, dry: 0}),
    stats: () => ({pts: 0, turns: [], f9p: 0, f9d: 0, dblAtt: 0, co: 0, hiCo: 0, bestLeg: 0, legDarts: 0, board: {}, fin: {}}),
    dart(s, p, d) {
      const c = s.cfg, st = p.st;
      if (s.turn.length === 1) s.t0 = {left: p.left, open: p.open, dry: p.dry, legDarts: st.legDarts};
      st.legDarts++;
      // Heatmap data: only pure scoring darts. From 170 down the player is setting up or going for a double.
      if (p.open && p.left > 170) st.board[label(d)] = (st.board[label(d)] || 0) + 1;
      if (c.out === 'double' && p.open && (p.left === 50 || (p.left <= 40 && p.left % 2 === 0))) { st.dblAtt++; p.dry++; }
      if (!p.open && d.m === 2) p.open = true;
      const left = p.left - (p.open ? val(d) : 0);
      const okOut = c.out === 'straight' || d.m === 2 || (c.out === 'master' && d.m === 3);
      if (left < 0 || (left === 1 && c.out !== 'straight') || (left === 0 && !okOut)) {
        Object.assign(p, {left: s.t0.left, open: s.t0.open});
        return {...x01Turn(s, p, 0), bust: true};
      }
      p.left = left;
      if (left) return;
      const ev = x01Turn(s, p, s.t0.left);
      st.co++; st.hiCo = Math.max(st.hiCo, ev.total);
      st.fin[label(d)] = (st.fin[label(d)] || 0) + 1;
      st.bestLeg = st.bestLeg ? Math.min(st.bestLeg, st.legDarts) : st.legDarts;
      if (++p.legs >= c.legs) return {total: ev.total, win: true};
      s.start = (s.start + 1) % s.ps.length;
      s.ps.forEach(q => { Object.assign(q, {left: c.start, open: c.in === 'straight', dry: 0}); q.st.legDarts = 0; });
      return {total: ev.total, leg: true, next: s.start};
    },
    end: (s, p) => x01Turn(s, p, s.t0.left - p.left),
  },

  cricket: {
    name: 'Cricket', desc: '15–20 and bull · standard, cut-throat or no score',
    defaults: {variant: 'cutthroat', hits: 3, fields: [15, 16, 17, 18, 19, 20]},
    player: c => ({marks: Object.fromEntries(fields(c).map(n => [n, 0])), score: 0, got: {}}),   // got: {20: points scored (standard) or taken (cut-throat) on it}
    stats: () => ({marks: 0, h1: 0, h2: 0, h3: 0, blank: 0, r5: 0, r7: 0, r9: 0, rounds: 0, best: 0, got: 0, gave: 0, num: {}}),   // num: {20: [marks, darts on it]}; got: points on the own score, gave: points dealt to others (cut-throat)
    tally(s, p) { const m = s.tm, st = p.st, k = m >= 9 ? 'r9' : m >= 7 ? 'r7' : m >= 5 ? 'r5' : m ? '' : 'blank'; st.rounds++; st.best = Math.max(st.best, m); if (k) st[k]++; return {total: m, shut: s.shut, dealt: s.dealt, to: s.to}; },
    dart(s, p, d) {
      const v = s.cfg.variant, H = s.cfg.hits || 3, others = s.ps.filter(q => q !== p);
      if (s.turn.length === 1) { s.tm = s.dealt = 0; s.shut = false; s.to = {}; }   // shut: closed a number for everybody in this visit, dealt: points given to others, to: {player index: points}
      const rec = d.n in p.marks ? p.st.num[d.n] ||= [0, 0] : null, m0 = s.tm;
      if (rec) { rec[1]++; p.st['h' + d.m]++; }
      if (d.n in p.marks) for (let i = 0; i < d.m; i++) {
        const open = others.filter(q => q.marks[d.n] < H);
        if (p.marks[d.n] < H) p.marks[d.n]++;
        else if (open.length && v !== 'noscore') (v === 'standard' ? [p] : open).forEach(q => { q.score += d.n; q.st.got += d.n; if (q !== p) { p.st.gave += d.n; s.dealt += d.n; const i = s.ps.indexOf(q); s.to[i] = (s.to[i] || 0) + d.n; } q.got[d.n] = (q.got[d.n] || 0) + d.n; });
        else continue;
        s.tm++; p.st.marks++;
      }
      if (rec) rec[0] += s.tm - m0;
      if (others.length && s.tm > m0 && s.ps.every(q => q.marks[d.n] === H)) s.shut = true;
      const ahead = v === 'noscore' || others.every(q => v === 'standard' ? p.score >= q.score : p.score <= q.score);
      if (fields(s.cfg).every(n => p.marks[n] === H) && ahead) return {win: true, ...this.tally(s, p)};
    },
    end(s, p) { return this.tally(s, p); },
  },

  shanghai: {
    name: 'Shanghai', desc: 'One number per round · single, double and triple wins',
    defaults: {rounds: 7, instant: true, everyone: false},
    player: () => ({score: 0}),
    stats: () => ({score: 0, shanghais: 0, hits: 0, h1: 0, h2: 0, h3: 0, num: {}}),   // num: {7: [hits, darts]}
    dart(s, p, d) {
      const rec = p.st.num[aim(s)] ||= [0, 0];
      if (s.turn.length === 1) s.t0 = p.score;
      rec[1]++;
      if (d.n === aim(s)) { p.score += val(d); rec[0]++; p.st.hits++; p.st['h' + d.m]++; }
    },
    end(s, p) {
      const hit = s.turn.filter(d => d.n === aim(s)), shanghai = new Set(hit.map(d => d.m)).size === 3;
      const ev = {total: p.score - s.t0, hits: hit.length, marks: hit.reduce((a, d) => a + d.m, 0), shanghai};
      if (!s.po) p.st.score = p.score;   // records compare full games, without the play-off
      if (shanghai) p.st.shanghais++;
      if (shanghai && s.cfg.instant) return {...ev, win: true};
      const on = s.po?.on || s.ps.map((_, i) => i), at = on.indexOf(s.cur);   // on: who still plays
      if (at < on.length - 1) return {...ev, next: on[at + 1]};
      if (round(s) < s.cfg.rounds) return ev;
      const best = Math.max(...on.map(i => s.ps[i].score)), top = on.filter(i => s.ps[i].score === best);
      if (top.length === 1) return {...ev, win: true, winner: top[0]};
      s.po = {on: s.cfg.everyone ? on : top, round: round(s) + 1};   // level at the top: they go on (everyone: with all the others), on the next number, until one is ahead
      return {...ev, next: s.po.on[0], tie: true};
    },
  },

  atc: {
    name: 'Around the Clock', desc: '1 to 20 in order · any segment, doubles or triples',
    defaults: {seg: 'any', bull: false, skip: true, top: 20},
    player: () => ({target: 1}),
    stats: () => ({hits: 0, num: {}}),   // num: {7: [hits, darts]}
    dart(s, p, d) {
      const c = s.cfg, top = c.top || 20, last = c.bull ? top + 1 : top, tn = p.target > top ? 25 : p.target, need = {any: 0, double: 2, triple: 3}[c.seg];
      const rec = p.st.num[tn] ||= [0, 0];
      if (s.turn.length === 1) { s.th = 0; s.t0 = p.target; }
      rec[1]++;
      if (d.n !== tn || (need && d.m !== need && !(tn === 25 && need === 3))) return;
      s.th++; p.st.hits++; rec[0]++;
      if (p.target === last) { p.target++; return {win: true, total: s.th}; }
      p.target = Math.min(last, p.target + (c.skip && c.seg === 'any' ? d.m : 1));
    },
    end(s, p) { const c = s.cfg, top = c.top || 20; return {total: s.th, up: p.target - s.t0, now: p.target > top ? 25 : p.target, last: p.target === top + !!c.bull}; },   // up: numbers moved on, now: the one to hit next
  },

  elimination: {
    name: 'Elimination', desc: 'Race to the target · land on a rival’s score to send them back to the start',
    defaults: {target: 301, out: 'straight', when: 'dart', puppy: 0, count: 'down'},
    player: () => ({score: 0}),
    stats: () => ({pts: 0, kills: 0, deaths: 0, busts: 0, turns: [], board: {}}),
    kill(s, p) {
      for (const q of s.ps) if (q !== p && q.score > (s.cfg.puppy || 0) && q.score === p.score) { q.score = 0; q.st.deaths++; p.st.kills++; s.kl.push(q.name); if (p.hunter === q.id) { s.paid = true; p.hunter = null; } q.hunter = p.id; }
    },
    dart(s, p, d) {
      const c = s.cfg, ns = p.score + val(d), dbl = c.out === 'double';
      if (s.turn.length === 1) { s.t0 = p.score; s.kl = []; s.paid = false; }
      p.st.board[label(d)] = (p.st.board[label(d)] || 0) + 1;
      if (ns > c.target || (dbl && (ns === c.target - 1 || (ns === c.target && d.m !== 2)))) { p.score = s.t0; p.st.busts++; p.st.turns.push(0); return {bust: true, total: 0, killed: s.kl}; }
      p.score = ns;
      if (ns === c.target) { p.st.pts += ns - s.t0; p.st.turns.push(ns - s.t0); return {win: true, total: ns - s.t0}; }
      if (c.when === 'dart') this.kill(s, p);   // otherwise only the score after the whole visit counts
    },
    end(s, p) {
      const total = p.score - s.t0;
      p.st.pts += total; p.st.turns.push(total);
      if (s.cfg.when !== 'dart') this.kill(s, p);
      return {total, killed: s.kl, paid: s.paid};   // paid: threw out the player who last threw them out
    },
  },
};

Object.assign(MODES, TRAINING);

export function replay(g) {
  const M = MODES[g.mode], n = g.players.length;
  const s = {
    mode: g.mode, cfg: g.cfg, cur: 0, start: 0, turn: [], turns: 0, over: false, winner: -1, ev: null,
    ps: g.players.map((p, i) => ({...p, ...M.player(g.cfg, i), st: {darts: 0, ...M.stats()}})),
  };
  for (const d of g.darts) {
    if (s.over) break;
    const p = s.ps[s.cur];
    s.ev = null; s.turn.push(d); p.st.darts++;
    const ev = M.dart(s, p, d) || (s.turn.length === 3 && M.end(s, p));
    if (!ev) continue;
    p.nil = ev.total ? 0 : (p.nil || 0) + 1;   // visits running without anything
    s.ev = p.last = {nil: p.nil, pi: s.cur, name: p.name, darts: s.turn, ...ev};
    if (ev.win) { s.over = true; s.winner = ev.winner ?? s.cur; break; }
    s.turns++; s.cur = ev.next ?? (s.cur + 1) % n; s.turn = [];
  }
  s.round = round(s); s.aim = aim(s);
  return s;
}

// Checkout suggestions: fewest darts first, then the most comfortable route.
const SETUP = [], FIN = {double: [], master: [], straight: SETUP}, PREF = [20, 16, 8, 12, 18, 10, 4, 14, 6, 2];
for (let i = 20; i >= 1; i--) {
  SETUP.push([i * 3, 'T' + i, 20 - i], [i, '' + i, 3 + (20 - i) / 10], [i * 2, 'D' + i, 8]);
  const dbl = [i * 2, 'D' + i, (PREF.indexOf(i) + 1 || (i % 2 ? 16 : 11)) * .7];
  FIN.double.push(dbl); FIN.master.push(dbl, [i * 3, 'T' + i, 3 + (20 - i) * .3]);
}
SETUP.push([25, '25', 4], [50, 'Bull', 5]);
FIN.double.push([50, 'Bull', 6]); FIN.master.push([50, 'Bull', 6]);
const memo = {};

// Returns up to two routes: the best one, and the best alternative that ends on a different field.
export function checkout(left, n, out) {
  if (!FIN[out] || left > 180 || left < 1 || n < 1) return [];
  const key = [left, n, out].join();
  if (key in memo) return memo[key];
  const best = {};
  const take = (p, c) => { const k = p.at(-1), b = best[k]; if (!b || p.length < b.p.length || (p.length === b.p.length && c < b.c)) best[k] = {p, c}; };
  for (const [fv, fl, fc] of FIN[out]) {
    const r = left - fv;
    if (r === 0) take([fl], fc);
    if (r <= 0 || n < 2) continue;
    for (const [av, al, ac] of SETUP) {
      if (av === r) take([al, fl], ac + fc);
      else if (av < r && n >= 3) for (const [bv, bl, bc] of SETUP) if (av + bv === r) take([al, bl, fl], ac + bc + fc);
    }
  }
  return memo[key] = Object.values(best).sort((a, b) => a.p.length - b.p.length || a.c - b.c).slice(0, 2).map(b => b.p.join(' '));
}
