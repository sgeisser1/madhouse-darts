// Darts rating: Elo from 1000 over every match (all modes except training and warm-up, two or more players).
// A game is split into duels: the winner beats everyone at full weight; the others are ranked against each other at half weight.
// X01: more legs first, then fewer darts still needed to finish with the chosen out (40 and 2 are one dart each with double out,
// 60 needs two); the same number of darts is level. Cricket: points, then marks. Shanghai and Elimination: score. Around the Clock: number reached.
// Each duel moves K / (players − 1) with K = 24.
export const RATED = ['x01', 'cricket', 'shanghai', 'atc', 'elimination'];
// Fewest darts to finish from every score up to 1001, per out rule (straight, double, master).
const DARTS = [...Array.from({length: 20}, (_, i) => [i + 1, 1]), [25, 1], ...Array.from({length: 20}, (_, i) => [2 * i + 2, 2]), [50, 2], ...Array.from({length: 20}, (_, i) => [3 * i + 3, 3])];
const need = {};
export function dartsToFinish(left, out = 'double') {
  if (!need[out]) {
    const f = [0], ok = m => out === 'straight' || m === 2 || (out === 'master' && m === 3), stuck = r => out !== 'straight' && r === 1;
    for (let n = 1; n <= 1001; n++) f[n] = Math.min(...DARTS.map(([v, m]) => v === n ? (ok(m) ? 1 : Infinity) : v < n && !stuck(n - v) ? 1 + f[n - v] : Infinity));
    need[out] = f;
  }
  return need[out][left] ?? Infinity;
}
const leftOf = s => s.left ?? (s.cfg.legs > 1 ? null : s.cfg.start - s.pts);   // older rows: only single-leg games can be worked out
const crick = s => s.cfg.variant === 'noscore' ? [s.marks] : [s.cfg.variant === 'standard' ? s.got : -s.got, s.marks];

// Older rows lack the final number (Around the Clock: the last one aimed at) or score (Elimination: only known if never sent back to zero).
const placed = {
  shanghai: s => s.score,
  atc: s => s.at ?? Math.max(...Object.keys(s.num || {}).map(Number)),
  elimination: s => s.score ?? (s.deaths ? null : s.pts),
};

// 1: a finished ahead of b, 0: behind, .5: level or unknown
export function ahead(mode, a, b) {
  if (placed[mode]) { const x = placed[mode](a), y = placed[mode](b); return x == null || y == null || x === y ? .5 : +(x > y); }
  if (mode === 'cricket') { const x = crick(a), y = crick(b), d = x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0); return d ? +(d > 0) : .5; }
  if (a.co !== b.co) return +(a.co > b.co);
  const la = leftOf(a), lb = leftOf(b);
  if (la == null || lb == null) return .5;
  const da = dartsToFinish(la, a.cfg.out), db = dartsToFinish(lb, a.cfg.out);
  return da === db ? .5 : +(da < db);
}

// Result rows → rated games in order: [{id, mode, at, rows}]. A row from the cloud carries its rating (elo) and the change (elo_d).
export function games(results) {
  const by = {};
  for (const r of results) if (RATED.includes(r.mode) && r.stats && !r.stats.warm) (by[r.game_id] ||= {id: r.game_id, mode: r.mode, at: r.played_at, rows: []}).rows.push(r);
  return Object.values(by).filter(g => g.rows.length > 1).sort((a, b) => a.at < b.at ? -1 : 1);
}

// R: rating now, n: games, hist: rating after each game, peak: [rating, date], delta: game id → {player id: change}
// The cloud rates every match once for all phones; only what is not uploaded yet is worked out here. A match with a player who is on this device only
// is not rated by the cloud: it moves nobody but that player.
const K = 24;
export function ratings(gs) {
  const R = {}, n = {}, hist = {}, peak = {}, delta = new Map(), r = id => R[id] ?? 1000, live = gs.some(g => g.rows.some(p => p.elo != null));
  for (const g of gs) {
    for (const p of g.rows) if (p.elo != null) R[p.player_id] = p.elo - p.elo_d;
    const ps = g.rows, d = Object.fromEntries(ps.map(p => [p.player_id, 0])), share = 1 / (ps.length - 1);
    ps.forEach((a, i) => ps.slice(i + 1).forEach(b => {
      const s = a.won ? 1 : b.won ? 0 : ahead(g.mode, a.stats, b.stats), w = a.won || b.won ? 1 : .5, e = 1 / (1 + 10 ** ((r(b.player_id) - r(a.player_id)) / 400));
      d[a.player_id] += K * w * share * (s - e);
      d[b.player_id] -= K * w * share * (s - e);
    }));
    for (const p of ps) if (p.elo != null) d[p.player_id] = p.elo_d; else if (live && (p.synced || p.mixed)) d[p.player_id] = 0;
    for (const id in d) {
      R[id] = r(id) + d[id]; n[id] = (n[id] || 0) + 1; (hist[id] ||= [1000]).push(R[id]);
      if (R[id] > (peak[id]?.[0] ?? 1000)) peak[id] = [R[id], g.at];
    }
    delta.set(g.id, d);
  }
  return {R, n, hist, peak, delta};
}

// Chance to win before the game: each player's strength 10^(R/400) against the sum of all (two players: the usual Elo expectation).
export function chances(R, ids) {
  const q = ids.map(id => 10 ** ((R[id] ?? 1000) / 400)), sum = q.reduce((a, b) => a + b, 0);
  return q.map(x => x / sum);
}

// Levels 1–10 like on FACEIT: steps of 50 rating points, a new player (1000) starts at level 4, level 10 from 1300.
export const level = r => Math.max(1, Math.min(10, Math.floor((r - 850) / 50) + 1));
export const badge = r => r == null ? '' : `<i class="lvl l${level(r)}">${level(r)}</i>`;
// Where a rating stands in its level: [share of the way to the next one 0–1, points missing]
export const progress = r => { const to = 850 + 50 * level(r); return level(r) === 10 ? [1, 0] : [Math.max(0, 1 - (to - r) / 50), Math.ceil(to - r)]; };
// Players whose level went up between two rating tables: [[id, new level]].
export const ups = (before, after, ids) => ids.filter(id => after[id] != null && level(after[id]) > level(before[id] ?? 1000)).map(id => [id, level(after[id])]);
