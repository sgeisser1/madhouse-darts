// Table football ("Kicker"): a finished match is logged in a few taps; the stats come from the same result rows as darts (mode 'kicker').
// Every row carries the whole match in stats: teams [[back, front?], [...]], goals [a, b], names {id: name}, plus the row's own team.
import {db} from './store.js';
import {BUILD} from './config.js';
import {badge} from './elo.js';
import {form, swatch, tiles, recordList, weekAgo, who, chart} from './stats.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
const fx = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d) : '–';
const sign = n => n > 0 ? '+' + n : String(n);
export const TEAM = ['Team 1', 'Team 2'], POS = ['Back', 'Front'], TO = [5, 6, 7, 8, 10];
export const state = {goals: [null, null]};
export const dnd = () => db.settings.kswap === 'drag';   // positions: swap button (default) or drag and drop, Settings → Kicker
export const kcfg = () => db.setup.kicker ||= {slots: [null, null, null, null], to: 10};

// ---------- data
export function matches(results) {
  const seen = new Map(), elo = {};   // elo: game → player → rating and change as the cloud worked them out
  for (const r of results) if (r.mode === 'kicker' && r.elo != null) (elo[r.game_id] ||= {})[r.player_id] = [r.elo, r.elo_d];
  for (const r of results) if (r.mode === 'kicker' && r.stats?.teams && !seen.has(r.game_id)) { const {team, pos, color, rating, ...m} = r.stats; seen.set(r.game_id, {...m, id: r.game_id, at: r.played_at, elo: elo[r.game_id], goals: [0, 1].map(i => Number(m.goals?.[i]) || 0)}); }   // goals come from other phones: numbers only
  return [...seen.values()].sort((a, b) => a.at < b.at ? -1 : 1);
}
// One match seen by one player.
export function side(m, id) {
  const t = m.teams.findIndex(x => x.includes(id));
  if (t < 0) return null;
  const me = m.teams[t], op = m.teams[1 - t], gf = m.goals[t], ga = m.goals[1 - t];
  return {m, won: gf > ga, gf, ga, mates: me.filter(x => x !== id), opps: op, pos: me.length < 2 ? `Solo vs ${op.length}` : POS[me.indexOf(id)], fmt: `${me.length} v ${op.length}`};
}
// Elo from 1000; a team plays at the mean of its players; the margin scales the change (×0.75 at one goal up to ×1.25 at 10–0).
// The cloud's numbers count where there are some, see elo.js. Also returns each player's peak [rating, date] and the winners' chance before each match (upsets).
export function ratings(ms) {
  const R = {}, hist = {}, peak = {}, odds = new Map(), delta = new Map(), r = id => R[id] ?? 1000, mean = t => t.reduce((a, id) => a + r(id), 0) / t.length;
  for (const m of ms) {
    for (const id in m.elo) R[id] = m.elo[id][0] - m.elo[id][1];
    const {teams, goals: [a, b]} = m, e = 1 / (1 + 10 ** ((mean(teams[1]) - mean(teams[0])) / 400)), d = 24 * (.75 + .5 * Math.abs(a - b) / Math.max(a, b, 1)) * ((a > b) - e);
    odds.set(m, a > b ? e : 1 - e); delta.set(m.id, Object.fromEntries(teams.flatMap((t, i) => t.map(id => [id, m.elo?.[id]?.[1] ?? (i ? -d : d)]))));
    teams.forEach(t => t.forEach(id => { R[id] = r(id) + delta.get(m.id)[id]; (hist[id] ||= [1000]).push(R[id]); if (R[id] > (peak[id]?.[0] ?? 1000)) peak[id] = [R[id], m.at]; }));
  }
  return {R, hist, peak, odds, delta};
}
// Before a match: each player's rating, the teams' mean and team 1's chance to win.
export function forecast(slots = kcfg().slots, R = ratings(matches(db.results)).R) {
  const r = id => R[id] ?? 1000, teams = [slots.slice(0, 2).filter(Boolean), slots.slice(2).filter(Boolean)];
  if (!teams[0].length || !teams[1].length) return null;
  const mean = teams.map(t => t.reduce((a, id) => a + r(id), 0) / t.length);
  return {r, mean, chance: 1 / (1 + 10 ** ((mean[1] - mean[0]) / 400))};
}
// Fair teams: of all ways to place whoever is in, one close to 50:50 (any within 3 points of the fairest, so it is not always the same).
export function fair(ids, R = ratings(matches(db.results)).R) {
  const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
  const place = p => [p[0], p.length > 2 ? p[1] : null, p.length > 2 ? p[2] : p[1], p[3] ?? null];
  const all = perms(ids).map(place).map(sl => [sl, Math.abs(forecast(sl, R).chance - .5)]), best = Math.min(...all.map(x => x[1]));
  const near = all.filter(x => x[1] <= best + .03);
  return near[Math.floor(Math.random() * near.length)][0];
}
// The rows to save: one per player. Besides the match itself they keep what is useful later: position (back, front, solo),
// team colour, ratings and chance before the match, how the teams came about (manual, random, fair), goals to win and app build.
export function rows(slots, goals, names, {made = 'manual', to = 10} = {}, at = new Date().toISOString(), game_id = crypto.randomUUID()) {
  const teams = [slots.slice(0, 2).filter(Boolean), slots.slice(2).filter(Boolean)], f = forecast(slots);
  slots = teams.flatMap(t => [t[0], t[1] ?? null]);   // a solo player plays both rods: always kept in the first place of the team
  const extra = {slots, made, to, build: BUILD, chance: +f.chance.toFixed(3), ratings: f.mean.map(Math.round)};
  return teams.flatMap((t, i) => t.map(id => ({game_id, player_id: id, mode: 'kicker', played_at: at, won: goals[i] > goals[1 - i],
    stats: {teams, goals, names, ...extra, team: i, color: i ? 'red' : 'blue', pos: t.length < 2 ? 'solo' : POS[slots.indexOf(id) & 1].toLowerCase(), rating: Math.round(f.r(id))}})));
}

// ---------- logging
const nameOf = (m, id) => esc(db.players.find(p => p.id === id)?.name ?? m?.names?.[id] ?? '?');
const line = m => m.teams.map(t => t.map(id => nameOf(m, id)).join(' & '));
export const ready = (k = kcfg(), g = state.goals) => k.slots.slice(0, 2).some(Boolean) && k.slots.slice(2).some(Boolean) && g[0] != null && g[1] != null && g[0] !== g[1];

export function play() {
  const k = kcfg(), g = state.goals;
  k.slots = k.slots.map(id => db.players.some(p => p.id === id) ? id : null);   // removed players drop out
  const recent = matches(db.results).slice(-5).reverse(), f = forecast(k.slots), pc = x => Math.round(x * 100) + '%';
  const swap = (a, b, label, d) => `<button class="kx" data-act="kmove" data-a="${a}" data-b="${b}" aria-label="${label}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`;
  const team = t => `<div class="team t${t}"><h3>${TEAM[t]}${f ? `<small>Ø ${Math.round(f.mean[t])}</small>` : ''}</h3>
    <div class="pair">${[0, 1].map(j => { const s = t * 2 + j, id = k.slots[s]; return `<button class="slot ${id ? 'set' : ''}" data-act="kslot" data-s="${s}"><small>${POS[j]}</small>${id ? `${nameOf(null, id)}<em>${badge(ratings(matches(db.results)).R[id] ?? 1000)}${Math.round(ratings(matches(db.results)).R[id] ?? 1000)}</em>` : '+'}</button>`; }).join('')}
      ${dnd() || !(k.slots[t * 2] || k.slots[t * 2 + 1]) ? '' : swap(t * 2, t * 2 + 1, 'Swap back and front', 'M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4')}</div>
    <b class="score">${g[t] ?? '–'}${t ? '' : `<button class="kt" data-act="kswap" aria-label="Swap teams"><svg viewBox="0 0 24 24"><path d="M4 8h16m0 0-4-4m4 4-4 4M20 16H4m0 0 4-4m-4 4 4 4"/></svg></button>`}</b>
    <div class="goals">${Array.from({length: k.to + 1}, (_, n) => `<button class="${g[t] === n ? 'on' : ''}" data-act="kgoal" data-t="${t}" data-n="${n}">${n}</button>`).join('')}</div></div>`;
  const n = k.slots.filter(Boolean).length;
  return `${f ? `<div class="odds"><div><b>${pc(f.chance)}</b> to win</div><div>to win <b>${pc(1 - f.chance)}</b></div><p><i style="flex:${f.chance}"></i><i style="flex:${1 - f.chance}"></i></p></div>` : ''}
    <div class="teams ${dnd() ? 'dnd' : ''}">${team(0)}${team(1)}</div>
    <div class="row"><button data-act="kshuffle" data-k="random" ${n > 1 ? '' : 'disabled'}>Random teams</button><button data-act="kshuffle" data-k="fair" ${n > 1 ? '' : 'disabled'}>Fair teams</button></div>
    ${recent.length ? `<h3>Last matches <small>tap to delete</small></h3><ul class="list kl">${recent.map(m => { const [a, b] = line(m); return `<li data-act="kdel" data-id="${m.id}"><span>${a}</span><b>${m.goals[0]} : ${m.goals[1]}</b><span>${b}</span></li>`; }).join('')}</ul>` : ''}`;
}
export const describe = id => { const m = matches(db.results).find(x => x.id === id), [a, b] = line(m); return `${a} ${m.goals[0]} : ${m.goals[1]} ${b}`; };

// ---------- stats
const table = (head, body) => `<table class="res">${`<tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>`}${body.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const group = (vs, key) => vs.reduce((g, v) => { for (const k of [].concat(key(v))) (g[k] ||= []).push(v); return g; }, {});
const rec = vs => { const w = vs.filter(v => v.won).length; return [vs.length, `${w}–${vs.length - w}`, pct(w, vs.length)]; };
const streak = vs => { const last = vs.at(-1)?.won; let c = 0; for (let i = vs.length - 1; i >= 0 && vs[i].won === last; i--) c++; return c ? `${c} ${last ? 'W' : 'L'}` : '–'; };
const longest = vs => vs.reduce(([b, c], v) => v.won ? [Math.max(b, c + 1), c + 1] : [b, 0], [0, 0])[0];
const among = (players, ids) => players === db.players || ids.every(id => players.some(p => p.id === id));   // all of them in the group that is shown
const sumUp = vs => { const S = k => vs.reduce((a, v) => a + v[k], 0); return {n: vs.length, w: vs.filter(v => v.won).length, gf: S('gf'), ga: S('ga'), zero: vs.filter(v => v.won && !v.ga).length, nil: vs.filter(v => !v.gf).length}; };

// sel: [{i, id, name}] picked players (i = colour), since: ISO date or ''.
export function stats(sel, since, players = db.players) {
  const all = matches(db.results), {R, hist} = ratings(all), ms = all.filter(m => m.at >= since), name = id => nameOf(ms.find(m => m.names?.[id]), id);
  const of = id => ms.map(m => side(m, id)).filter(Boolean), rating = id => R[id] == null ? '–' : Math.round(R[id]);
  if (!all.length) return '<p class="mute">No matches yet. Log the first one under Play.</p>';
  const board = players.map(p => ({p, ...sumUp(of(p.id))})).filter(b => b.n).sort((a, b) => (R[b.p.id] ?? 0) - (R[a.p.id] ?? 0));
  const out = [`<h3>Table <small>by rating · Elo from 1000, wins against stronger teams count more</small></h3>`,
    board.length ? table(['', 'P', 'W–L', 'Win', '+/-', 'Rating'], board.map(b => [esc(b.p.name), b.n, `${b.w}–${b.n - b.w}`, pct(b.w, b.n), sign(b.gf - b.ga), badge(R[b.p.id]) + rating(b.p.id)])) : '<p class="mute">No matches in this period.</p>'];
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
  const duos = Object.entries(group(ms.flatMap(m => m.teams.filter(t => t.length === 2 && among(players, t)).map(t => ({key: [...t].sort().join(), won: m.goals[m.teams.indexOf(t)] > m.goals[1 - m.teams.indexOf(t)]}))), d => d.key))
    .map(([k, v]) => [k, v, (v.filter(x => x.won).length + 1) / (v.length + 2)]).sort((a, b) => b[2] - a[2] || b[1].length - a[1].length).slice(0, 8);
  if (duos.length) out.push(`<h3>Best duos <small>by win rate, few matches count less</small></h3>`, table(['', 'P', 'W–L', 'Win'], duos.map(([k, v]) => [k.split(',').map(name).join(' & '), ...rec(v)])));
  return out.join('');
}

// ---------- records: this week on top, all-time below
const runs = vs => { let c = 0, b = [0, null]; for (const v of vs) { c = v.won ? c + 1 : 0; if (c > b[0]) b = [c, v.m.at]; } return b; };
export function records(players = db.players) {
  const all = matches(db.results), wk = weekAgo(), {R, peak, odds} = ratings(all), before = ratings(all.filter(m => m.at < wk)).R, ms = all.filter(m => m.at >= wk && (players === db.players || m.teams.flat().some(id => among(players, [id]))));
  if (!all.length) return '<p class="mute">No matches yet. Log the first one under Play.</p>';
  const ps = players.map(p => ({id: p.id, name: esc(p.name), all: all.map(m => side(m, p.id)).filter(Boolean)})).map(p => ({...p, wk: p.all.filter(v => v.m.at >= wk)}));
  const best = (f, min = 1, d = 0) => { const p = ps.filter(p => p.wk.length >= min).reduce((b, p) => f(p) > (b ? f(b) : 0) ? p : b, null); return p ? who(typeof d === 'function' ? d(f(p)) : f(p).toFixed(d), p.name) : '–'; };
  const wins = vs => vs.filter(v => v.won).length, last = vs => vs.at(-1)?.m.at;
  const week = [['Matches', ms.length], ['Most wins', best(p => wins(p.wk))], ['Best win rate', best(p => wins(p.wk) / p.wk.length, 3, v => Math.round(v * 100) + '%')],
    ['Climber', best(p => p.wk.length ? R[p.id] - (before[p.id] ?? 1000) : 0, 1, v => '+' + Math.round(v))], ['On a run', best(p => { let c = 0; for (let i = p.all.length - 1; i >= 0 && p.all[i].won; i--) c++; return c; }, 1, v => v + ' W')],
    ['To nil', ms.filter(m => !Math.min(...m.goals)).length]];
  const each = f => ps.filter(p => p.all.length).map(p => ({name: p.name, ...f(p)}));
  const upsets = all.filter(m => odds.get(m) < .5 && among(players, m.teams[+(m.goals[1] > m.goals[0])])).map(m => { const w = m.goals[0] > m.goals[1] ? 0 : 1; return {name: m.teams[w].map(id => nameOf(m, id)).join(' & '), v: odds.get(m), at: m.at}; });
  const duos = Object.values(all.flatMap(m => m.teams.filter(t => t.length === 2 && among(players, t)).map(t => ({m, t: [...t].sort(), won: m.goals[m.teams.indexOf(t)] > m.goals[1 - m.teams.indexOf(t)]})))
    .reduce((g, x) => ((g[x.t] ||= []).push(x), g), {})).filter(v => v.length >= 5).map(v => ({name: v[0].t.map(id => nameOf(v[0].m, id)).join(' & '), v: wins(v) / v.length, at: v.at(-1).m.at}));
  const cats = [
    {title: 'Highest rating', sub: 'peak', list: each(p => ({v: peak[p.id]?.[0] ?? 0, at: peak[p.id]?.[1]})), fmt: Math.round},
    {title: 'Longest win streak', sub: 'matches in a row', list: each(p => { const [v, at] = runs(p.all); return {v, at}; })},
    {title: 'Most wins to nil', sub: 'opponents without a goal', list: each(p => { const z = p.all.filter(v => v.won && !v.ga); return {v: z.length, at: last(z)}; })},
    {title: 'Best win rate', sub: '10+ matches', list: each(p => ({v: p.all.length >= 10 ? wins(p.all) / p.all.length : 0, at: last(p.all)})), fmt: v => Math.round(v * 100) + '%', total: 1},
    {title: 'Biggest upset', sub: 'won with the smallest chance', list: upsets, low: true, fmt: v => Math.round(v * 100) + '%', unit: 'chance'},
    {title: 'Best duo', sub: '5+ matches together', list: duos, fmt: v => Math.round(v * 100) + '%', total: 1},
    {title: 'Most matches', sub: 'played', list: each(p => ({v: p.all.length, at: last(p.all)})), total: 1},
  ];
  return `<h3>This week</h3>${tiles(week)}<h3>All-time</h3>${recordList(cats)}`;
}
