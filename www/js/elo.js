// Darts rating: Elo from 1000 over X01 and Cricket (no training, no warm-up, two or more players).
// A game is split into duels: the winner beats everyone at full weight; the others are ranked against each other at half weight.
// X01: more legs first; anyone on a finish (≤ 170 and checkable) is ahead of anyone who is not, and players on a finish are level
// (2 left is no better than 32); further back, less than 60 apart (about one visit) is level too.
// Each duel moves K / (players − 1) with K = 24, doubled for a player's first 10 games so newcomers find their level fast.
export const RATED = ['x01', 'cricket'];
const BOGEY = [159, 162, 163, 165, 166, 168, 169];
const onFinish = (left, out) => out === 'double' ? left > 1 && left <= 170 && !BOGEY.includes(left) : left <= 180;
const leftOf = s => s.left ?? (s.cfg.legs > 1 ? null : s.cfg.start - s.pts);   // older rows: only single-leg games can be worked out
const crick = s => s.cfg.variant === 'noscore' ? [s.marks] : [s.cfg.variant === 'standard' ? s.got : -s.got, s.marks];

// 1: a finished ahead of b, 0: behind, .5: level
export function ahead(mode, a, b) {
  if (mode === 'cricket') { const x = crick(a), y = crick(b), d = x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0); return d ? +(d > 0) : .5; }
  if (a.co !== b.co) return +(a.co > b.co);
  const la = leftOf(a), lb = leftOf(b), fa = onFinish(la, a.cfg.out), fb = onFinish(lb, a.cfg.out);
  if (la == null || lb == null) return .5;
  if (fa || fb) return fa === fb ? .5 : +fa;
  return Math.abs(la - lb) < 60 ? .5 : +(la < lb);
}

// Result rows → rated games in order: [{id, mode, at, rows}]
export function games(results) {
  const by = {};
  for (const r of results) if (RATED.includes(r.mode) && r.stats && !r.stats.warm) (by[r.game_id] ||= {id: r.game_id, mode: r.mode, at: r.played_at, rows: []}).rows.push(r);
  return Object.values(by).filter(g => g.rows.length > 1).sort((a, b) => a.at < b.at ? -1 : 1);
}

// R: rating now, n: games, hist: rating after each game, peak: [rating, date], delta: game id → {player id: change}
export function ratings(gs) {
  const R = {}, n = {}, hist = {}, peak = {}, delta = new Map(), r = id => R[id] ?? 1000, k = id => (n[id] || 0) < 10 ? 48 : 24;
  for (const g of gs) {
    const ps = g.rows, d = Object.fromEntries(ps.map(p => [p.player_id, 0])), share = 1 / (ps.length - 1);
    ps.forEach((a, i) => ps.slice(i + 1).forEach(b => {
      const s = a.won ? 1 : b.won ? 0 : ahead(g.mode, a.stats, b.stats), w = a.won || b.won ? 1 : .5, e = 1 / (1 + 10 ** ((r(b.player_id) - r(a.player_id)) / 400));
      d[a.player_id] += k(a.player_id) * w * share * (s - e);
      d[b.player_id] -= k(b.player_id) * w * share * (s - e);
    }));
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
