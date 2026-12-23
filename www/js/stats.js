// Aggregation over result rows ({won, stats}) and small single-series charts.
import {games, ratings} from './elo.js';
const fx = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d) : '–';
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
const best = (rows, f, pick = Math.max) => { const v = rows.map(r => f(r.stats)).filter(x => x > 0); return v.length ? pick(...v) : NaN; };

export const METRIC = {
  x01: ['3-dart average', s => s.pts / s.darts * 3],
  cricket: ['Marks per round', s => s.marks / s.darts * 3],
  shanghai: ['Score', s => s.score],
  atc: ['Hit rate %', s => s.hits / s.darts * 100],
  elimination: ['3-dart average', s => s.pts / s.darts * 3],
  doubles: ['Hit rate %', s => s.hits / s.darts * 100],
  bull50: ['Checkout rate %', s => s.co / s.tries * 100],
  checkout: ['Checkout rate %', s => s.co / s.tries * 100],
  c121: ['Highest finish', s => s.hi],
  score: ['3-dart average', s => s.pts / s.darts * 3],
  bobs27: ['Final score', s => s.score],
  target: ['Marks per visit', s => s.marks / s.darts * 3],
  quiz: ['Correct %', s => s.right / s.asked * 100],
  numbers: ['Correct %', s => s.right / s.asked * 100],
};

const DETAIL = {
  x01(rows, S) {
    const t = rows.flatMap(r => r.stats.turns), c = f => t.filter(f).length;
    return [['3-dart avg', fx(S('pts') / S('darts') * 3)], ['First 9 avg', fx(S('f9p') / S('f9d') * 3)], ['Best game avg', fx(best(rows, METRIC.x01[1]))],
      ['Highest score', t.length ? Math.max(...t) : '–'], ['180s', c(x => x === 180)], ['140+', c(x => x >= 140 && x < 180)], ['100+', c(x => x >= 100 && x < 140)],
      ['Breakfasts (26)', c(x => x === 26)], ['Checkout rate', pct(S('co'), S('dblAtt'))], ['Highest checkout', S('co') ? best(rows, s => s.hiCo) : '–'],
      ...bestLegs(rows)];
  },
  cricket(rows, S) {
    const N = sums(rows.filter(r => r.stats.num));   // per-number data exists from build 30 on
    return [['Marks per round', fx(S('marks') / S('darts') * 3, 2)], ['Best game MPR', fx(best(rows, METRIC.cricket[1]), 2)], ['Best round', fx(best(rows, s => s.best), 0) + ' marks'],
      ['Darts that hit', pct(N('h1') + N('h2') + N('h3'), N('darts'))], ['Triples', N('h3')], ['Doubles', N('h2')],
      ['5+ mark rounds', N('r5') + N('r7') + N('r9')], ['7+ mark rounds', N('r7') + N('r9')], ['Rounds without a mark', pct(N('blank'), N('rounds'))], ['Darts thrown', S('darts')]];
  },
  shanghai(rows, S) {
    const N = sums(rows.filter(r => r.stats.num));
    return [['Avg score', fx(S('score') / rows.length)], ['Best game score', fx(best(rows, s => s.score), 0)], ['Shanghais', S('shanghais')],
      ['Darts in per round', fx(N('hits') / N('darts') * 3, 2)], ['Hit rate', pct(N('hits'), N('darts'))], ['Singles', N('h1')], ['Doubles', N('h2')], ['Triples', N('h3')]];
  },
  atc(rows, S) {
    const quick = best(rows.filter(r => r.won), s => s.darts, Math.min);
    return [['Hit rate', pct(S('hits'), S('darts'))], ['Darts per number', fx(S('darts') / S('hits'), 2)], ['Best game', Number.isFinite(quick) ? thrownN(quick) : '–'], ['Darts thrown', S('darts')]];
  },
  elimination(rows, S) {
    const t = rows.flatMap(r => r.stats.turns || []);
    return [['3-dart avg', fx(S('pts') / S('darts') * 3)], ['Eliminations', S('kills')], ['Got eliminated', S('deaths')], ['Kills per game', fx(S('kills') / rows.length)],
      ['Highest visit', t.length ? Math.max(...t) : '–'], ['100+', t.filter(x => x >= 100).length], ['Busts', S('busts')]];
  },
  doubles: (rows, S) => [['Hit rate', pct(S('hits'), S('darts'))], ['Darts per double', fx(S('darts') / S('hits'))], ['Doubles hit', S('hits')]],
  bull50: (rows, S) => [['Checkout rate', pct(S('co'), S('tries'))], ['Darts per checkout', fx(S('coDarts') / S('co'))], ['Bull with dart one', S('bulls')]],
  checkout: (rows, S) => [['Checkout rate', pct(S('co'), S('tries'))], ['Darts per checkout', fx(S('coDarts') / S('co'))], ['Highest finish', Math.max(0, ...rows.map(r => r.stats.hi || 0))]],
  c121: (rows, S) => [['Highest finish', Math.max(0, ...rows.map(r => r.stats.hi || 0)) || '–'], ['Checkout rate', pct(S('co'), S('tries'))], ['Darts per checkout', fx(S('coDarts') / S('co'))]],
  score: (rows, S) => [['3-dart avg', fx(S('pts') / S('darts') * 3)], ['Best session avg', fx(Math.max(...rows.map(r => r.stats.pts / r.stats.darts * 3)))], ['100+', rows.reduce((a, r) => a + r.stats.turns.filter(t => t >= 100).length, 0)]],
  bobs27: (rows, S) => [['Average score', fx(S('score') / rows.length)], ['Best score', Math.max(...rows.map(r => r.stats.score))], ['Hit rate', pct(S('hits'), S('darts'))]],
  target: (rows, S) => [['Marks per visit', fx(S('marks') / S('darts') * 3)], ['Hit rate', pct(S('hits'), S('darts'))], ['Trebles / bulls', S('tre')]],
  quiz: (rows, S) => [['Correct', pct(S('right'), S('asked'))], ['Seconds per answer', fx(S('ms') / S('asked') / 1000)], ['Questions', S('asked')]],
  numbers: (rows, S) => [['Correct', pct(S('right'), S('asked'))], ['Seconds per answer', fx(S('ms') / S('asked') / 1000)], ['Questions', S('asked')]],
};

const sums = rows => k => rows.reduce((a, r) => a + (r.stats[k] || 0), 0);
// The dart icon (game-icons.net, CC BY 3.0) and a number of darts shown with it instead of the word
export const DART = '<svg class="ext" viewBox="0 0 512 512"><path d="M134.745 22.098c-4.538-.146-9.08 1.43-14.893 7.243c-5.586 5.586-11.841 21.725-15.248 35.992c-.234.979-.444 1.907-.654 2.836l114.254 105.338c-7.180-28.538-17.555-59.985-29.848-86.750c-11.673-25.418-25.249-46.657-37.514-57.024c-6.132-5.183-11.560-7.488-16.097-7.635M92.528 82.122L82.124 92.526L243.580 267.651l24.072-24.072zm-24.357 21.826c-.929.210-1.857.420-2.836.654c-14.267 3.407-30.406 9.662-35.993 15.248c-5.813 5.813-7.390 10.355-7.244 14.893c.147 4.538 2.452 9.965 7.635 16.098c10.367 12.265 31.608 25.842 57.025 37.515c26.766 12.293 58.211 22.669 86.749 29.848L68.170 103.948zM280.899 255.790l-25.107 25.107l73.265 79.469l31.310-31.310zm92.715 85.476l-32.346 32.344l2.070 2.246c.061.058 4.419 4.224 10.585 6.280c6.208 2.069 12.710 2.880 21.902-6.313s8.380-15.694 6.310-21.902c-2.057-6.174-6.235-10.540-6.283-10.590zm20.172 41.059a46 46 0 0 1-5.233 6.226a46 46 0 0 1-6.226 5.235L489.910 489.910z"/></svg>';
export const thrownN = n => `<span class="nd">${DART}${n}</span>`;

// Fewest darts for a leg, for each start score finished at least once: a 201 needs fewer darts than a 501.
export function bestLegs(rows) {
  const by = {};
  for (const {stats: {bestLeg: n, cfg}} of rows) if (n && cfg) by[cfg.start] = Math.min(by[cfg.start] ?? Infinity, n);
  return Object.entries(by).map(([start, n]) => [`Best leg ${start}`, thrownN(n)]);
}

export function agg(mode, rows) {
  const S = sums(rows), w = rows.filter(r => r.won).length;
  return [['Games', rows.length], ['Wins', w], ['Win rate', pct(w, rows.length)], ...(rows.length && DETAIL[mode] ? DETAIL[mode](rows, S) : [])];
}

export const tiles = list => `<div class="tiles">${list.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;

export function trend(mode, rows) {
  const [name, f] = METRIC[mode], v = rows.slice(-30).map(r => f(r.stats)).filter(Number.isFinite);
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), W = 300, H = 90;
  const x = i => 4 + i * (W - 8) / (v.length - 1), y = n => H - 8 - (hi === lo ? .5 : (n - lo) / (hi - lo)) * (H - 16);
  const dp = v.at(-1) - v[0];
  return `<figure class="chart"><figcaption>${name} · last ${v.length} games <b>${fx(v.at(-1))}</b></figcaption>
    <div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${name} trend">
      <polyline points="${v.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`).join(' ')}"/></svg>
      <span class="hi">${fx(hi)}</span><span class="lo">${fx(lo)}</span></div>
    <small>${dp >= 0 ? 'Up' : 'Down'} ${fx(Math.abs(dp))} since the first of these games</small></figure>`;
}

const BUCKETS = [[0, '0'], [20, '20'], [40, '40'], [60, '60'], [80, '80'], [100, '100'], [140, '140'], [180, '180']];
export function histogram(rows) {
  const t = rows.flatMap(r => r.stats.turns || []);
  if (t.length < 3) return '';
  const n = BUCKETS.map(([lo], i) => t.filter(x => x >= lo && x < (BUCKETS[i + 1]?.[0] ?? 999)).length), max = Math.max(...n);
  return `<figure class="chart"><figcaption>Score per visit · ${t.length} visits</figcaption>
    <div class="bars">${n.map((c, i) => `<div title="${c} visits"><span>${c || ''}</span><i style="height:calc((100% - 38px) * ${(c / max).toFixed(3)})"></i><small>${BUCKETS[i][1]}${i < 7 ? '+' : ''}</small></div>`).join('')}</div></figure>`;
}

export const form = rows => rows.length ? `<div class="form">${rows.slice(-20).map(r => `<i class="${r.won ? 'w' : ''}">${r.won ? 'W' : 'L'}</i>`).join('')}</div>` : '';

// ---------- dartboard heatmap (X01 scoring darts only; see engine.js for what counts)
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const merge = (rows, key) => rows.reduce((m, r) => { for (const [k, v] of Object.entries(r.stats[key] || {})) m[k] = (m[k] || 0) + v; return m; }, {});
const pt = (r, a) => `${(r * Math.cos(a * Math.PI / 180)).toFixed(2)} ${(r * Math.sin(a * Math.PI / 180)).toFixed(2)}`;
const bed = (r0, r1, a0, a1) => `M${pt(r1, a0)}A${r1} ${r1} 0 0 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;

export function heatmap(rows, note = 'X01 only, darts thrown with more than 170 left. Below that you are setting up or aiming at a double, so those darts are left out.') {
  const hits = merge(rows, 'board'), total = Object.values(hits).reduce((a, b) => a + b, 0);
  if (total < 9) return `<figure class="chart"><figcaption>Scoring heatmap</figcaption><small>Shows up after a few games.</small></figure>`;
  const max = Math.max(...Object.entries(hits).filter(([k]) => k !== 'Miss').map(([, v]) => v), 1);
  const share = k => `${Math.round((hits[k] || 0) / total * 100)}%`;
  const cell = (k, shape) => {
    const c = hits[k] || 0;
    return shape.replace('/>', ` style="--t:${Math.round(Math.sqrt(c / max) * 100)}%" data-act="heat" data-t="${k === '25' ? 'Outer bull' : k} · ${c} darts · ${share(k)}"/>`);
  };
  const beds = ORDER.map((n, i) => {
    const a = -99 + i * 18, single = r => cell('' + n, `<path d="${bed(...r, a, a + 18)}"/>`);
    return single([16, 56]) + cell('T' + n, `<path d="${bed(56, 70, a, a + 18)}"/>`) + single([70, 94]) + cell('D' + n, `<path d="${bed(94, 108, a, a + 18)}"/>`)
      + `<text x="${pt(119, a + 9).split(' ')[0]}" y="${pt(119, a + 9).split(' ')[1]}">${n}</text>`;
  }).join('');
  const top = Object.entries(hits).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<figure class="chart heat"><figcaption>Scoring heatmap <b>${total}<small> darts</small></b></figcaption>
    <svg viewBox="-128 -128 256 256" role="img" aria-label="Dartboard heatmap of scoring darts">${beds}${cell('25', '<circle r="16"/>')}${cell('Bull', '<circle r="7"/>')}</svg>
    <output id="heat">Tap a field for details</output>
    <div class="legend"><span>rarely</span><i></i><span>often</span></div>
    <div class="rank">${top.map(([k, v]) => `<div><b>${k}</b><i style="width:${v / top[0][1] * 100}%"></i><span>${share(k)}</span></div>`).join('')}</div>
    <small>${note}</small></figure>`;
}

export function finishes(rows) {
  const fin = Object.entries(merge(rows, 'fin')).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return fin.length ? `<figure class="chart"><figcaption>Favourite finishes</figcaption>
    <div class="rank">${fin.map(([k, v]) => `<div><b>${k}</b><i style="width:${v / fin[0][1] * 100}%"></i><span>${v}×</span></div>`).join('')}</div></figure>` : '';
}

// ---------- comparing players: radar (X01 profile) and side-by-side table
const AXES = [   // [label, value from rows, full scale]
  ['Average', r => sum(r, 'pts') / sum(r, 'darts') * 3, 100],
  ['First 9', r => sum(r, 'f9p') / sum(r, 'f9d') * 3, 110],
  ['Checkout %', r => sum(r, 'co') / sum(r, 'dblAtt') * 100, 50],
  ['Win rate %', r => r.filter(x => x.won).length / r.length * 100, 100],
  ['100+ per game', r => r.flatMap(x => x.stats.turns).filter(t => t >= 100).length / r.length, 4],
];
const sum = (rows, k) => rows.reduce((a, r) => a + (r.stats[k] || 0), 0);
export function chart(v, what = 'matches') {   // rating after each game
  v = v.slice(-40);
  if (v.length < 3) return '';
  const lo = Math.min(...v), hi = Math.max(...v), W = 300, H = 90, x = i => 4 + i * (W - 8) / (v.length - 1), y = n => H - 8 - (hi === lo ? .5 : (n - lo) / (hi - lo)) * (H - 16);
  return `<figure class="chart"><figcaption>Rating · last ${v.length - 1} ${what} <b>${Math.round(v.at(-1))}</b></figcaption>
    <div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Rating trend"><polyline points="${v.map((n, i) => `${x(i).toFixed(1)},${y(n).toFixed(1)}`).join(' ')}"/></svg>
    <span class="hi">${Math.round(hi)}</span><span class="lo">${Math.round(lo)}</span></div></figure>`;
}
export const swatch = i => `<i class="sw s${i % 6}"></i>`;

// series: [{name, colour index, rows}]
export function radar(series) {
  series = series.filter(s => s.rows.length);
  if (!series.length) return '';
  const N = AXES.length, R = 78, ang = i => -90 + i * 360 / N;
  const ring = k => AXES.map((_, i) => pt(R * k, ang(i))).join(' ');
  const shape = s => AXES.map(([, f, full], i) => pt(R * Math.max(.04, Math.min(1, (f(s.rows) || 0) / full)), ang(i))).join(' ');
  return `<figure class="chart radar"><figcaption>X01 profile</figcaption>
    <svg viewBox="-150 -104 300 204" role="img" aria-label="Radar chart comparing X01 profiles">
      ${[.25, .5, .75, 1].map(k => `<polygon class="grid" points="${ring(k)}"/>`).join('')}
      ${AXES.map(([l, , full], i) => { const [x, y] = pt(R + 12, ang(i)).split(' '); return `<line class="grid" x2="${pt(R, ang(i)).split(' ')[0]}" y2="${pt(R, ang(i)).split(' ')[1]}"/><text x="${x}" y="${y}" text-anchor="${Math.abs(x) < 5 ? 'middle' : x > 0 ? 'start' : 'end'}">${l}</text>`; }).join('')}
      ${series.map(s => `<polygon class="s${s.i % 6}" points="${shape(s)}"/>`).join('')}
    </svg>
    ${series.length > 1 ? `<div class="keys">${series.map(s => `<span>${swatch(s.i)}${s.name}</span>`).join('')}</div>` : ''}
    <small>Outer edge = ${AXES.map(([l, , full]) => `${full} ${l.toLowerCase().replace(' %', '%')}`).join(' · ')}</small></figure>`;
}

export function compare(mode, series) {
  const cols = series.map(s => agg(mode, s.rows)), leg = k => +k.match(/^Best leg (\d+)/)?.[1] || 0;
  const labels = [...new Set(cols.flatMap(c => c.map(([k]) => k)))].sort((a, b) => leg(a) - leg(b));   // players may have finished different start scores
  return `<table class="res"><tr><th></th>${series.map(s => `<th>${swatch(s.i)}${s.name}</th>`).join('')}</tr>
    ${labels.map(k => `<tr><td>${k}</td>${cols.map(c => `<td>${c.find(([l]) => l === k)?.[1] ?? '–'}</td>`).join('')}</tr>`).join('')}</table>`;
}

const dec = x => x.toFixed(2), NEW = 'Counted from games played with build 30 or newer.';
// Per-field bars from {field: [hits, darts]} maps (stats.num, stats.dbl). v turns one field into its value, fmt prints it.
const fieldName = k => k === '25' ? 'Bull' : k;
const pairs = (rows, key) => rows.reduce((all, r) => { for (const [k, [h, d]] of Object.entries(r.stats[key] || {})) { all[k] ||= [0, 0]; all[k][0] += h; all[k][1] += d; } return all; }, {});
export function fieldRates(rows, key, title, {v = (h, d) => h / d, fmt = x => Math.round(x * 100) + '%', best = false, sort = true, note = ''} = {}) {
  const all = pairs(rows, key);
  const H = Object.values(all).reduce((a, x) => a + x[0], 0), list = Object.entries(all).map(([k, [h, d]]) => [k, v(h, d, H)]).filter(x => Number.isFinite(x[1])).sort((a, b) => !sort ? a[0] - b[0] : best ? b[1] - a[1] : a[1] - b[1]);
  const max = Math.max(...list.map(x => x[1]), 1e-9);
  return list.length ? `<figure class="chart"><figcaption>${title}</figcaption>
    <div class="rank">${list.map(([k, x]) => `<div><b>${fieldName(k)}</b><i style="width:${Math.max(2, x / max * 100)}%"></i><span>${fmt(x)}</span></div>`).join('')}</div>${note ? `<small>${note}</small>` : ''}</figure>` : `<figure class="chart"><figcaption>${title}</figcaption><small>Nothing recorded yet. This is ${NEW.toLowerCase()}</small></figure>`;
}
// Comparing players: one row per number, one column per player.
const PER = {   // [title, value from (hits, darts, all hits), format]
  shanghai: ['Darts in per round, by number', (h, d) => h / d * 3, dec], cricket: ['Share of marks per number', (h, d, H) => h / H, x => Math.round(x * 100) + '%'], atc: ['Darts needed per number', (h, d) => h ? d / h : NaN, dec]};
export function numCompare(mode, series) {   // table plus thin bars in the players' colours, numbers in order
  if (!PER[mode]) return '';
  const [title, f, fmt] = PER[mode], cols = series.map(s => pairs(s.rows, 'num')), H = cols.map(c => Object.values(c).reduce((a, x) => a + x[0], 0)), keys = [...new Set(cols.flatMap(Object.keys))].sort((a, b) => a - b);
  const v = (c, i, k) => c[k] ? f(...c[k], H[i]) : NaN, show = x => Number.isFinite(x) ? fmt(x) : '–', max = Math.max(1e-9, ...keys.flatMap(k => cols.map((c, i) => v(c, i, k))).filter(Number.isFinite));
  return `<h3>${title}</h3>${keys.length ? `<table class="res num"><tr><th></th>${series.map(s => `<th>${swatch(s.i)}${s.name}</th>`).join('')}</tr>
    ${keys.map(k => `<tr><td>${fieldName(k)}</td>${cols.map((c, i) => `<td>${show(v(c, i, k))}</td>`).join('')}</tr>`).join('')}</table>
    <figure class="chart"><div class="rank multi">${keys.map(k => `<div><b>${fieldName(k)}</b><p>${cols.map((c, i) => `<i class="s${series[i].i % 6}" style="width:${Number.isFinite(v(c, i, k)) ? Math.max(2, v(c, i, k) / max * 100) : 0}%"></i><span class="s${series[i].i % 6}">${show(v(c, i, k))}</span>`).join('')}</p></div>`).join('')}</div>
    <div class="keys">${series.map(s => `<span>${swatch(s.i)}${s.name}</span>`).join('')}</div></figure>` : `<small>Nothing recorded yet. This is ${NEW.toLowerCase()}</small>`}`;
}
// Cricket records, split by hits to close: fastest wins and the biggest point hauls. Points are counted from build 36 on.
const top = (rows, k) => { const v = rows.map(r => r.stats[k]).filter(x => x > 0); return v.length ? Math.max(...v) : '–'; };
const CLOSE = [['Games', r => r.length], ['Wins', r => r.filter(x => x.won).length],
  ['Fastest win', r => { const d = best(r.filter(x => x.won), s => s.darts, Math.min); return Number.isFinite(d) ? d + ' darts' : '–'; }],
  ['Average win', r => { const w = r.filter(x => x.won); return w.length ? thrownN(fx(sum(w, 'darts') / w.length, 0)) : '–'; }],
  ['Most points scored <small>standard</small>', r => top(r.filter(x => x.stats.cfg?.variant === 'standard'), 'got')],
  ['Most points dealt <small>cut-throat</small>', r => top(r, 'gave')],
  ['Most points taken <small>cut-throat</small>', r => top(r.filter(x => x.stats.cfg?.variant === 'cutthroat'), 'got')]];
const hitsOf = r => r.stats.cfg?.hits || 3;
export function byClose(series) {   // series: [{name, i, rows}]; one table per category that was played, one column per player
  const many = series.length > 1;
  return `<h3>By hits to close</h3>${[1, 2, 3].filter(h => series.some(s => s.rows.some(r => hitsOf(r) === h))).map(h => `<table class="res rec"><tr><th>${h} hit${h > 1 ? 's' : ''}</th>${series.map(s => `<th>${many ? swatch(s.i) + s.name : ''}</th>`).join('')}</tr>
    ${CLOSE.map(([k, f]) => `<tr><td>${k}</td>${series.map(s => `<td>${f(s.rows.filter(r => hitsOf(r) === h))}</td>`).join('')}</tr>`).join('')}</table>`).join('')}<small class="note">Points are counted from games played with build 36 or newer.</small>`;
}
export const doubleRates = rows => fieldRates(rows, 'dbl', 'Hit rate per double · weakest first');
export const CHARTS = {   // extra charts on the Stats tab, per mode
  x01: rows => heatmap(rows) + histogram(rows) + finishes(rows),
  cricket: rows => byClose([{rows}]) + fieldRates(rows, 'num', 'Share of your marks per number', {v: (h, d, H) => h / H, best: true, note: NEW}) + fieldRates(rows, 'num', 'Marks per dart that hit the number', {v: (h, d) => h / d, fmt: dec, best: true, note: 'Above 1 means doubles and triples.'}),
  shanghai: rows => fieldRates(rows, 'num', 'Darts in per round, by number', {v: (h, d) => h / d * 3, fmt: dec, sort: false, note: 'Out of 3 darts. ' + NEW}),
  atc: rows => fieldRates(rows, 'num', 'Darts needed per number', {v: (h, d) => d / h, fmt: dec, sort: false, note: NEW}),
  elimination: rows => histogram(rows) + heatmap(rows, 'All darts thrown in Elimination. ' + NEW),
  score: rows => histogram(rows),
  doubles: doubleRates, bobs27: doubleRates,
};
// After a game: one row per number, one column per player.
const CELL = {cricket: ['Marks per number', ([h]) => h], shanghai: ['Darts in per number', ([h]) => h], atc: ['Darts needed per number', ([h, d]) => h ? d : `${d}…`]};
export function numTable(mode, ps) {
  if (!CELL[mode]) return '';
  const [title, f] = CELL[mode], keys = [...new Set(ps.flatMap(p => Object.keys(p.st.num)))].sort((a, b) => a - b);
  return `<h3>${title}</h3><table class="res num"><tr><th></th>${ps.map(p => `<th>${p.name}</th>`).join('')}</tr>
    ${keys.map(k => `<tr><td>${fieldName(k)}</td>${ps.map(p => `<td>${p.st.num[k] ? f(p.st.num[k]) : '–'}</td>`).join('')}</tr>`).join('')}</table>`;
}

// ---------- records: per category the best game of each player, top three get gold, silver, bronze
const x01 = (r, f = () => true) => r.mode === 'x01' && f(r.stats.cfg || {}), per3 = (a, d) => d >= 9 ? a / d * 3 : NaN;
const RECORDS = [   // [title, subtitle, row filter, value, unit, lowest wins]
  ['Highest visit', 'X01 · three darts', r => x01(r), s => Math.max(...s.turns)],
  ['Highest checkout', 'X01 · double out', r => x01(r, c => c.out === 'double'), s => s.hiCo],
  ...[101, 170, 201, 301, 501, 701, 1001].map(n => [`Fewest darts for ${n}`, 'X01 · one leg', r => x01(r, c => c.start === n), s => s.bestLeg, 'darts', true]),
  ['Best game average', 'X01 · three-dart average', r => x01(r), s => per3(s.pts, s.darts), '', false, 1],
  ['Most 180s in a game', 'X01', r => x01(r), s => s.turns.filter(t => t === 180).length],
  ['Fastest Cricket win', '3 hits to close', r => r.mode === 'cricket' && r.won && hitsOf(r) === 3, s => s.darts, 'darts', true],
  ['Best marks per round', 'Cricket', r => r.mode === 'cricket', s => per3(s.marks, s.darts), '', false, 2],
  ['Highest Shanghai score', 'Shanghai', r => r.mode === 'shanghai', s => s.score],
  ['Fastest Around the Clock', 'darts to finish', r => r.mode === 'atc' && r.won && (r.stats.cfg?.top || 20) === 20, s => s.darts, 'darts', true],
  ['Most eliminations in a game', 'Elimination', r => r.mode === 'elimination', s => s.kills],
  ['Highest 121 finish', '121', r => r.mode === 'c121', s => s.hi],
  ["Best Bob's 27", "Bob's 27", r => r.mode === 'bobs27', s => s.score],
];
// Records page: what happened this week on top, then one compact line per category (gold big, silver and bronze below).
// cats: [{title, sub, list: [{name, v, at}], low, fmt, unit}] — the list may hold every player; it is sorted and cut here.
export const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString();
export const who = (v, name) => `${v}<small>${name}</small>`;
export function recordList(cats) {
  const wk = weekAgo(), day = at => new Date(at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: '2-digit'});
  const out = cats.map(({title, sub, list, low, fmt = v => v, unit = '', total}) => {   // total: a running count or rate, so no date and no "new"
    list = list.filter(e => e.v > 0 && Number.isFinite(e.v)).sort((a, b) => (low ? 1 : -1) * (a.v - b.v) || (a.at < b.at ? -1 : 1)).slice(0, 3);
    if (!list.length) return '';
    const [g, ...rest] = list, val = e => unit === 'darts' ? thrownN(fmt(e.v)) : `${fmt(e.v)}${unit ? `<small> ${unit}</small>` : ''}`;
    return `<div class="rc"><small class="t">${title}${sub ? ` · ${sub}` : ''}</small><span class="gold"><i class="medal m1">1</i>${g.name}${total ? '' : g.at >= wk ? '<em class="new">new</em>' : `<small>${day(g.at)}</small>`}</span><b>${val(g)}</b>
      ${rest.length ? `<small class="rest">${rest.map((e, i) => `<i class="medal m${i + 2}">${i + 2}</i>${e.name} <b>${val(e)}</b>`).join('')}</small>` : ''}</div>`;
  }).filter(Boolean);
  return out.length ? `<div class="recs">${out.join('')}</div>` : '<p class="mute">No records yet. Play a few games and the medals show up here.</p>';
}
// game(r): the row counts as a game (no training) for the weekly numbers.
export function records(players, results, game) {
  const name = Object.fromEntries(players.map(p => [p.id, p.name])), rows = results.filter(r => r.player_id in name && r.stats);
  const cats = RECORDS.map(([title, sub, ok, val, unit = '', low, d = 0]) => {
    const top = {};   // player id → [value, date]
    for (const r of rows.filter(ok)) { const v = val(r.stats); if (v > 0 && Number.isFinite(v) && (!top[r.player_id] || (low ? v < top[r.player_id][0] : v > top[r.player_id][0]))) top[r.player_id] = [v, r.played_at]; }
    return {title, sub, unit, low, fmt: v => v.toFixed(d), list: Object.entries(top).map(([id, [v, at]]) => ({name: name[id], v, at}))};
  });
  const wk = rows.filter(r => r.played_at >= weekAgo() && game(r)), x = wk.filter(r => x01(r)), turns = x.flatMap(r => r.stats.turns.map(t => [t, r]));
  const most = (list, f) => list.reduce((b, r) => f(r) > (b ? f(b) : 0) ? r : b, null), top = (list, f, d = 0) => { const r = most(list, f); return r ? who(f(r).toFixed(d), name[r.player_id]) : '–'; };
  const wins = Object.entries(wk.filter(r => r.won).reduce((a, r) => (a[r.player_id] = (a[r.player_id] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0];
  const hv = most(turns, ([t]) => t), gs = games(results), now = ratings(gs).R, was = ratings(gs.filter(g => g.at < weekAgo())).R;
  const climb = Object.keys(now).filter(id => id in name && wk.some(r => r.player_id === id)).map(id => [id, now[id] - (was[id] ?? 1000)]).sort((a, b) => b[1] - a[1])[0];
  return `<h3>This week</h3>${tiles([['Games', new Set(wk.map(r => r.game_id)).size], ['Most wins', wins ? who(wins[1], name[wins[0]]) : '–'], ['180s', turns.filter(([t]) => t === 180).length],
    ['Highest visit', hv ? who(hv[0], name[hv[1].player_id]) : '–'], ['Best checkout', top(x, s => s.stats.hiCo || 0)], ['Best average', top(x, r => per3(r.stats.pts, r.stats.darts) || 0, 1)], ['Climber', climb?.[1] > 0 ? who('+' + Math.round(climb[1]), name[climb[0]]) : '–']])}
    <h3>All-time</h3>${recordList(cats)}`;
}
