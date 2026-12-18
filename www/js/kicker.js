// Table football ("Kicker"): a finished match is logged in a few taps; the stats come from the same result rows as darts (mode 'kicker').
// Every row carries the whole match in stats: teams [[back, front?], [...]], goals [a, b], names {id: name}, plus the row's own team.
import {db} from './store.js';
import {form, swatch, tiles} from './stats.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
const fx = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d) : '–';
const sign = n => n > 0 ? '+' + n : String(n);
export const TEAM = ['Team 1', 'Team 2'], POS = ['Back', 'Front'], TO = [5, 6, 7, 8, 10];
export const state = {goals: [null, null]};
export const kcfg = () => db.setup.kicker ||= {slots: [null, null, null, null], to: 10};

// ---------- data
export function matches(results) {
  const seen = new Map();
  for (const r of results) if (r.mode === 'kicker' && r.stats?.teams && !seen.has(r.game_id)) { const {team, ...m} = r.stats; seen.set(r.game_id, {id: r.game_id, at: r.played_at, ...m}); }
  return [...seen.values()].sort((a, b) => a.at < b.at ? -1 : 1);
}
// One match seen by one player.
export function side(m, id) {
  const t = m.teams.findIndex(x => x.includes(id));
  if (t < 0) return null;
  const me = m.teams[t], op = m.teams[1 - t], gf = m.goals[t], ga = m.goals[1 - t];
  return {m, won: gf > ga, gf, ga, mates: me.filter(x => x !== id), opps: op, pos: me.length < 2 ? 'Solo' : POS[me.indexOf(id)], fmt: `${me.length} v ${op.length}`};
}
// Elo from 1000; a team plays at the mean of its players; the margin scales the change (×0.75 at one goal up to ×1.25 at 10–0).
export function ratings(ms) {
  const R = {}, hist = {}, r = id => R[id] ?? 1000, mean = t => t.reduce((a, id) => a + r(id), 0) / t.length;
  for (const {teams, goals: [a, b]} of ms) {
    const e = 1 / (1 + 10 ** ((mean(teams[1]) - mean(teams[0])) / 400)), d = 24 * (.75 + .5 * Math.abs(a - b) / Math.max(a, b, 1)) * ((a > b) - e);
    teams.forEach((t, i) => t.forEach(id => { R[id] = r(id) + (i ? -d : d); (hist[id] ||= [1000]).push(R[id]); }));
  }
  return {R, hist};
}
// The rows to save: one per player.
export function rows(slots, goals, names, at = new Date().toISOString(), game_id = crypto.randomUUID()) {
  const teams = [slots.slice(0, 2).filter(Boolean), slots.slice(2).filter(Boolean)];
  return teams.flatMap((t, i) => t.map(id => ({game_id, player_id: id, mode: 'kicker', played_at: at, won: goals[i] > goals[1 - i], stats: {teams, goals, names, team: i}})));
}

// ---------- logging
const nameOf = (m, id) => esc(db.players.find(p => p.id === id)?.name ?? m?.names?.[id] ?? '?');
const line = m => m.teams.map(t => t.map(id => nameOf(m, id)).join(' & '));
export const ready = (k = kcfg(), g = state.goals) => k.slots.slice(0, 2).some(Boolean) && k.slots.slice(2).some(Boolean) && g[0] != null && g[1] != null && g[0] !== g[1];

export function play() {
  const k = kcfg(), g = state.goals;
  k.slots = k.slots.map(id => db.players.some(p => p.id === id) ? id : null);   // removed players drop out
  const recent = matches(db.results).slice(-5).reverse();
  const team = t => `<div class="team t${t}"><h3>${TEAM[t]}</h3>
    ${[0, 1].map(j => { const s = t * 2 + j, id = k.slots[s]; return `<button class="slot ${id ? 'set' : ''}" data-act="kslot" data-s="${s}"><small>${POS[j]}</small>${id ? nameOf(null, id) : '+'}</button>`; }).join('')}
    <b class="score">${g[t] ?? '–'}</b>
    <div class="goals">${Array.from({length: k.to + 1}, (_, n) => `<button class="${g[t] === n ? 'on' : ''}" data-act="kgoal" data-t="${t}" data-n="${n}">${n}</button>`).join('')}</div></div>`;
  return `<div class="teams">${team(0)}${team(1)}</div>
    <div class="row"><button data-act="kswap">Swap sides</button><button data-act="kshuffle" ${k.slots.filter(Boolean).length > 1 ? '' : 'disabled'}>Shuffle teams</button></div>
    ${recent.length ? `<h3>Last matches <small>tap to delete</small></h3><ul class="list kl">${recent.map(m => { const [a, b] = line(m); return `<li data-act="kdel" data-id="${m.id}"><span>${a}</span><b>${m.goals[0]} : ${m.goals[1]}</b><span>${b}</span></li>`; }).join('')}</ul>` : ''}
    <h3>Goals to win</h3><div class="seg">${TO.map(n => `<button class="${k.to === n ? 'on' : ''}" data-act="kto" data-n="${n}">${n}</button>`).join('')}</div>`;
}
export const describe = id => { const m = matches(db.results).find(x => x.id === id), [a, b] = line(m); return `${a} ${m.goals[0]} : ${m.goals[1]} ${b}`; };

// ---------- stats
const table = (head, body) => `<table class="res">${`<tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>`}${body.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const group = (vs, key) => vs.reduce((g, v) => { for (const k of [].concat(key(v))) (g[k] ||= []).push(v); return g; }, {});
const rec = vs => { const w = vs.filter(v => v.won).length; return [vs.length, `${w}–${vs.length - w}`, pct(w, vs.length)]; };
const streak = vs => { const last = vs.at(-1)?.won; let c = 0; for (let i = vs.length - 1; i >= 0 && vs[i].won === last; i--) c++; return c ? `${c} ${last ? 'W' : 'L'}` : '–'; };
const longest = vs => vs.reduce(([b, c], v) => v.won ? [Math.max(b, c + 1), c + 1] : [b, 0], [0, 0])[0];
const sumUp = vs => { const S = k => vs.reduce((a, v) => a + v[k], 0); return {n: vs.length, w: vs.filter(v => v.won).length, gf: S('gf'), ga: S('ga'), zero: vs.filter(v => v.won && !v.ga).length, nil: vs.filter(v => !v.gf).length}; };

function chart(v) {
  v = v.slice(-40);
  if (v.length < 3) return '';
  const lo = Math.min(...v), hi = Math.max(...v), W = 300, H = 90, x = i => 4 + i * (W - 8) / (v.length - 1), y = n => H - 8 - (hi === lo ? .5 : (n - lo) / (hi - lo)) * (H - 16);
  return `<figure class="chart"><figcaption>Rating · last ${v.length - 1} matches <b>${Math.round(v.at(-1))}</b></figcaption>
    <div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Rating trend"><polyline points="${v.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`).join(' ')}"/></svg>
    <span class="hi">${Math.round(hi)}</span><span class="lo">${Math.round(lo)}</span></div></figure>`;
}

// sel: [{i, id, name}] picked players (i = colour), since: ISO date or ''.
export function stats(sel, since) {
  const all = matches(db.results), {R, hist} = ratings(all), ms = all.filter(m => m.at >= since), name = id => nameOf(ms.find(m => m.names?.[id]), id);
  const of = id => ms.map(m => side(m, id)).filter(Boolean), rating = id => R[id] == null ? '–' : Math.round(R[id]);
  if (!all.length) return '<p class="mute">No matches yet. Log the first one under Play.</p>';
  const board = db.players.map(p => ({p, ...sumUp(of(p.id))})).filter(b => b.n).sort((a, b) => (R[b.p.id] ?? 0) - (R[a.p.id] ?? 0));
  const out = [`<h3>Table <small>by rating · Elo from 1000, wins against stronger teams count more</small></h3>`,
    board.length ? table(['', 'P', 'W–L', 'Win', '+/-', 'Rating'], board.map(b => [esc(b.p.name), b.n, `${b.w}–${b.n - b.w}`, pct(b.w, b.n), sign(b.gf - b.ga), rating(b.p.id)])) : '<p class="mute">No matches in this period.</p>'];
  if (sel.length === 1) {
    const id = sel[0].id, vs = of(id), s = sumUp(vs);
    if (!vs.length) return out.join('') + `<p class="mute">${sel[0].name} has no matches in this period.</p>`;
    const by = (title, g, order) => { const e = Object.entries(g).sort(order || ((a, b) => b[1].length - a[1].length)); return e.length ? `<h3>${title}</h3>` + table(['', 'P', 'W–L', 'Win'], e.map(([k, v]) => [k, ...rec(v)])) : ''; };
    const people = (title, key) => { const g = group(vs, key); return by(title, Object.fromEntries(Object.entries(g).map(([k, v]) => [name(k), v]))); };
    out.unshift(tiles([['Matches', s.n], ['Wins', s.w], ['Win rate', pct(s.w, s.n)], ['Rating', rating(id)], ['Peak', hist[id] ? Math.round(Math.max(...hist[id])) : '–'],
      ['Goals / match', fx(s.gf / s.n)], ['Conceded', fx(s.ga / s.n)], ['Goal diff', sign(s.gf - s.ga)], ['Won to nil', s.zero], ['Lost to nil', s.nil], ['Streak', streak(vs)], ['Best run', longest(vs)]]),
      `<h3>Form <small>latest on the right</small></h3>${form(vs)}`, chart(hist[id] || []),
      by('By format', group(vs, v => v.fmt)), by('By position', group(vs, v => v.pos)),
      people('Partners', v => v.mates), people('Opponents', v => v.opps));
  } else {
    const S = sel.map(p => ({...p, s: sumUp(of(p.id))}));
    out.unshift(`<table class="res"><tr><th></th>${S.map(p => `<th>${swatch(p.i)}${p.name}</th>`).join('')}</tr>
      ${[['Matches', s => s.n], ['Win rate', s => pct(s.w, s.n)], ['Goals / match', s => fx(s.gf / s.n)], ['Conceded', s => fx(s.ga / s.n)], ['Goal diff', s => sign(s.gf - s.ga)], ['Won to nil', s => s.zero]]
        .map(([k, f]) => `<tr><td>${k}</td>${S.map(p => `<td>${f(p.s)}</td>`).join('')}</tr>`).join('')}
      <tr><td>Rating</td>${S.map(p => `<td>${rating(p.id)}</td>`).join('')}</tr></table>`);
    if (sel.length === 2) {
      const [a, b] = sel, vs = of(a.id), vsB = vs.filter(v => v.opps.includes(b.id)), mate = vs.filter(v => v.mates.includes(b.id)), w = vsB.filter(v => v.won).length;
      out.splice(1, 0, `<h3>Head to head</h3><div class="h2h"><span>${a.name}</span><b>${w} : ${vsB.length - w}</b><span>${b.name}</span></div>`,
        mate.length ? `<p class="mute">Together: ${mate.length} match${mate.length === 1 ? '' : 'es'}, ${pct(mate.filter(v => v.won).length, mate.length)} won.</p>` : '');
    }
  }
  const duos = Object.entries(group(ms.flatMap(m => m.teams.filter(t => t.length === 2).map(t => ({key: [...t].sort().join(), won: m.goals[m.teams.indexOf(t)] > m.goals[1 - m.teams.indexOf(t)]}))), d => d.key))
    .map(([k, v]) => [k, v, (v.filter(x => x.won).length + 1) / (v.length + 2)]).sort((a, b) => b[2] - a[2] || b[1].length - a[1].length).slice(0, 8);
  if (duos.length) out.push(`<h3>Best duos <small>by win rate, few matches count less</small></h3>`, table(['', 'P', 'W–L', 'Win'], duos.map(([k, v]) => [k.split(',').map(name).join(' & '), ...rec(v)])));
  return out.join('');
}
