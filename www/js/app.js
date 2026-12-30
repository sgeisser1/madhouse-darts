import {MODES, replay, checkout, shuffle, label, val, fields} from './engine.js';
import {SETS} from './training.js';
import {db, save, sync, login, cloud, isCloud, resetCloud, deleteCloud, deleteGame, appInfo, sendFeedback, replyFeedback, myFeedback} from './store.js';
import * as A from './store.js';
import * as K from './kicker.js';
import {BUILD, CHANNEL, SITE, STORE} from './config.js';
import * as U from './update.js';
import {announce, eliminated, native} from './voice.js';
import {agg, tiles, trend, form, radar, compare, swatch, CHARTS, numTable, numCompare, byClose, records, chart, DART, thrownN} from './stats.js';
import * as E from './elo.js';

const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uuid = () => crypto.randomUUID();
const cap = s => s[0].toUpperCase() + s.slice(1);
const VAL = {true: 'On', false: 'Off', cutthroat: 'Cut-throat', noscore: 'No score', any: 'Any segment', double: 'Double', triple: 'Triple', visit: 'After 3 darts', dart: 'Every dart', 0: 'Off', down: 'Count down to 0', up: 'Count up'};
const KV = {tries: {0: 'Until hit'}, order: {up: 'In order', random: 'Random'}, set: {key: 'Key five', all: 'All 21', custom: 'My set'}, range: {out: '2–40', low: '41–80', mid: '81–120', high: '121–170'}, field: {25: 'Bull'}, ring: {any: 'Marks', triple: 'Trebles', double: 'Doubles', mix: 'Both'}, ask: {val: 'D12 → 24', seg: '24 → D12', mix: 'Both ways'}, hard: {true: 'Out at zero', false: 'Play all 21'},
  show: {true: 'Shown', false: 'Hidden'}, everyone: {false: 'Leaders only', true: 'Everyone'}, max: {3: '3 darts', 6: '6 darts', 9: '9 darts', 12: '12 darts'}};   // labels that depend on the option
const vlabel = (v, k) => KV[k]?.[v] ?? VAL[v] ?? (typeof v === 'string' ? cap(v) : v);
// [key, label, values, advanced?] — the setup screen shows the essentials and tucks the rest under "Advanced".
const OPTS = {
  x01: [['start', 'Start score', [101, 170, 201, 301, 501, 701, 1001]], ['out', 'Out', ['straight', 'double', 'master']], ['in', 'In', ['straight', 'double'], 1], ['legs', 'Legs to win', [1, 2, 3, 5], 1]],
  cricket: [['variant', 'Scoring', ['standard', 'cutthroat', 'noscore']], ['hits', 'Hits to close', [1, 2, 3]]],
  shanghai: [['rounds', 'Rounds', [7, 9, 20]], ['instant', 'Shanghai wins instantly', [true, false], 1], ['everyone', 'Play-off when level at the top', [false, true], 1]],
  atc: [['seg', 'Target segment', ['any', 'double', 'triple']], ['bull', 'Finish on bull', [false, true], 1], ['skip', 'Doubles and triples skip ahead', [true, false], 1]],
  doubles: [['set', 'Doubles', ['key', 'all', 'custom']], ['order', 'Order', ['up', 'random']], ['tries', 'Darts per double', [0, 3, 6, 9]]],
  bull50: [['rounds', 'Attempts', [5, 10, 20]], ['max', 'Darts per attempt', [3, 6, 9]], ['show', 'Remaining score', [false, true]]],
  checkout: [['range', 'Finish', ['out', 'low', 'mid', 'high']], ['rounds', 'Attempts', [5, 10, 20]], ['max', 'Darts per attempt', [3, 6, 9]], ['show', 'Remaining score', [false, true]]],
  c121: [['rounds', 'Attempts', [5, 10, 20]], ['max', 'Darts per attempt', [6, 9, 12]], ['show', 'Remaining score', [false, true]]],
  score: [['rounds', 'Visits', [5, 10, 20]]],
  bobs27: [['hard', 'At zero', [true, false]]],
  target: [['field', 'Number', [20, 19, 18, 17, 25]], ['ring', 'Counting', ['any', 'triple']], ['rounds', 'Visits', [5, 10, 20]]],
  numbers: [['ring', 'Ring', ['double', 'triple', 'mix']], ['ask', 'Question', ['val', 'seg', 'mix']], ['rounds', 'Questions', [10, 20, 30]]],
  warmup: [['visits', 'Throw-in visits', [3, 5, 10]], ['rounds', '50 Checkout attempts', [5, 10]], ['max', 'Darts per attempt', [6, 9]]],
  quiz: [['rounds', 'Questions', [10, 20, 30]], ['range', 'Start score', ['low', 'mid', 'high']]],
  elimination: [['target', 'Target score', [101, 201, 301, 501]], ['when', 'Eliminate', ['dart', 'visit']], ['out', 'Finish', ['straight', 'double'], 1], ['puppy', 'Puppy protection — scores up to this are safe', [0, 20, 40, 60], 1], ['count', 'Score display', ['down', 'up'], 1]],
};

let view = ['home'], mult = 1, picked = [], last = null, lock = null, adv = false;
const pick = {players: [], mode: 'all', days: 0};
let qSeen = -1, qT = 0;   // quiz: when the current question came up
const go = (...v) => { view = v; render(); scrollTo(0, 0); };
const cfgOf = mode => ({...MODES[mode].defaults, ...db.setup.cfg[mode]});
const sub = (mode, c) => OPTS[mode].map(([k]) => typeof c[k] === 'boolean' ? null : k === 'legs' ? (c.legs > 1 ? `First to ${c.legs}` : null) : k === 'rounds' ? `${c[k]} rounds` : k === 'when' ? (c.when === 'visit' ? 'After 3 darts' : null) : k === 'hits' ? (c.hits < 3 ? `${c.hits} to close` : null) : k === 'puppy' ? (c.puppy ? `Puppy ${c.puppy}` : null) : k === 'count' ? null : `${vlabel(c[k], k)}${k === 'in' || k === 'out' ? ' ' + k : ''}`).concat(mode === 'cricket' && c.fields && c.fields.join() !== '15,16,17,18,19,20' ? c.fields.join(' ') : [], mode === 'atc' && c.top < 20 ? `1–${c.top}` : []).filter(Boolean).join(' · ');

// ---------- small UI helpers
function toast(msg) {
  const t = Object.assign(document.createElement('div'), {className: 'toast', textContent: msg});
  document.body.append(t); setTimeout(() => t.remove(), 3500);
}
function flash(text, cls = '') {
  const f = Object.assign(document.createElement('div'), {className: 'flash ' + cls, textContent: text});
  document.body.append(f); setTimeout(() => f.remove(), 1800);
}
function modal(html, buttons) {
  dlg.innerHTML = `<form method="dialog">${html}<div class="row">${buttons.map(([l, , c = ''], i) => l == null ? '<i class="br"></i>' : `<button value="${i}" class="${c}" ${c.includes('off') ? 'disabled' : ''}>${l}</button>`).join('')}</div></form>`;   // [null]: line break
  dlg.onclose = () => buttons[dlg.returnValue]?.[1]?.(dlg.querySelector('input')?.value);
  dlg.returnValue = ''; dlg.oncancel = null; dlg.open || dlg.showModal();
}
const svg = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const ICON = {
  home: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  players: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  stats: svg('<path d="M5 21V10M12 21V3M19 21v-7"/>'),
  settings: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  back: svg('<path d="m15 5-7 7 7 7"/>'), next: svg('<path d="m9 5 7 7-7 7"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>'), down: svg('<path d="m6 9 6 6 6-6"/>'), x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  phone: svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'), lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  group: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 6.5M18.5 14.5a6.5 6.5 0 0 1 3 5.5"/>'),
  qr: svg('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>'),
  give: svg('<circle cx="8" cy="8" r="3.5"/><path d="M2 20a6 6 0 0 1 11-3.300M14 12h7m-3-3 3 3-3 3"/>'),
  inbox: svg('<path d="M4 13 7 5h10l3 8v6H4ZM4 13h5a3 3 0 0 0 6 0h5"/>'),
  get: svg('<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  voice: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6m0-6-5 6"/>'),
  x01: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  cricket: svg('<path d="M3 16 8 8M11 8l5 8m0-8-5 8"/><circle cx="20" cy="12" r="2.5"/>'),
  records: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4m-4 3v4m-3 3h6"/>'),
  dart: svg('<path d="M4 20 13 11m0 0 1-6 5 5-6 1Z"/>'),
  shanghai: svg('<path d="M4 18A14 14 0 0 1 18 4M9 19a10 10 0 0 1 10-10M14 20a6 6 0 0 1 6-6"/>'),
  atc: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
  elimination: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  doubles: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/>'),
  bull50: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>'),
  numbers: svg('<path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16"/>'),
  quiz: svg('<path d="M9 9a3 3 0 1 1 4.5 2.6c-.9.6-1.5 1.2-1.5 2.4M12 18h.01"/><circle cx="12" cy="12" r="9.5"/>'),
  checkout: svg('<path d="M4 12.5l5 5L20 6.5"/>'),
  c121: svg('<path d="M4 17l5-5 4 4 7-8M15 8h5v5"/>'),
  score: svg('<path d="M5 20V10M12 20V4M19 20v-7"/>'),
  bobs27: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'),
  warmup: svg('<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>'),
  train: svg('<path d="M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10"/>'),
  // from open icon sets: Fluent UI sport-soccer (MIT, Microsoft); the darts icons are below (game-icons.net dart, CC BY 3.0 · Tabler target-arrow, MIT)
  kicker: `<svg class="ext" viewBox="0 0 24 24"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10s10-4.477 10-10S17.523 2 12 2m-1.926 1.72a8.5 8.5 0 0 1 3.852 0l-1.924 1.153zm-1.83.653l3.008 1.8v2.193l-2.791 2.028l-2.044-.707l-.587-3.534a8.5 8.5 0 0 1 2.414-1.78M4.59 7.835l.358 2.157L3.52 11.42a8.450 8.450 0 0 1 1.07-3.585m-.968 5.604l2.327-2.327l2.04.705L9.07 15.15l-.97 1.575l-3.293-.194a8.5 8.5 0 0 1-1.186-3.092m2.470 4.670l1.904.112l.675 1.602a8.5 8.5 0 0 1-2.58-1.714m4.439 2.264l-1.184-2.809l.963-1.567h3.372l.912 1.581l-1.04 2.78a8.6 8.6 0 0 1-3.023.015m4.83-.563l.567-1.517l1.67.105a8.5 8.5 0 0 1-2.238 1.412m3.532-2.834l-3.024-.19l-.938-1.624l1.087-3.345l2.013-.696l2.312 2.52a8.5 8.5 0 0 1-1.45 3.335m1.598-5.391l-1.44-1.57l.362-2.178a8.450 8.450 0 0 1 1.078 3.748m-2.318-5.43l-.589 3.534l-2.04.705l-2.791-2.028V6.172l3.002-1.8a8.5 8.5 0 0 1 2.418 1.784m-8.705 5.362L12 9.676l2.535 1.842l-.968 2.98h-3.134z"/></svg>`,
};
const TINT = {x01: 'acc', cricket: 'good', shanghai: 'tpl', atc: 'dbl', elimination: 'bad', doubles: 'dbl', bull50: 'bad', quiz: 'tpl', numbers: 'good', warmup: 'acc', checkout: 'good', c121: 'acc', score: 'acc', bobs27: 'dbl', target: 'tpl'};
// Two apps in one: Darts and Kicker share players, sync and settings; the switch sits on top of Play and Stats.
const kick = () => db.settings.sport === 'kicker';
// Darts icon for the switch and Settings, chosen in Settings → Darts.
const DICON = {
  dart: DART,
  target: '<svg class="ext" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/><path d="M12 7a5 5 0 1 0 5 5"/><path d="M13 3.055A9 9 0 1 0 20.941 11"/><path d="M15 6v3h3l3-3h-3V3zm0 3l-3 3"/></g></svg>',
};
const dicon = () => DICON[db.settings.dicon] || DICON.dart;
const sports = () => `<div class="sport">${[['darts', dicon(), 'Darts'], ['kicker', ICON.kicker, 'Kicker']].map(([k, i, l]) => `<button class="${(db.settings.sport || 'darts') === k ? 'on' : ''}" data-act="sport" data-k="${k}" aria-label="${l}">${i}<span>${l}</span></button>`).join('')}</div>`;
const nav = on => `<nav>${[['home', 'Play'], ['players', 'Players'], ['stats', 'Stats'], ['records', 'Records'], ['settings', 'Settings']].map(([v, l]) => `<button class="${v === on ? 'on' : ''}" data-act="go" data-v="${v}">${ICON[v]}${l}${v === 'settings' && inbox().length ? '<i class="dot"></i>' : ''}</button>`).join('')}</nav>`;
const bar = (title, back, sw, tag = '') => `<header class="bar">${back ? `<button class="ghost" data-act="go" data-v="${back}">${ICON.back}</button>` : ''}<h2>${title}</h2>${tag}${sw ? sports() : ''}</header>`;

// ---------- game screen pieces
const chip = d => `<span class="dc m${d.n ? d.m : 0}">${label(d)}</span>`;
const chips = str => str.split(' ').map(t => `<span class="dc m${t[0] === 'T' ? 3 : t[0] === 'D' || t === 'Bull' ? 2 : 1}">${t}</span>`).join('');
// Players as tiles or as a list (Settings → Players in game); f(p) gives [big number, small line, progress 0–1, sticker].
// Who is ahead right now: [most important, tie-breaker] per mode, higher is better. Nobody while it is level.
const LEAD = {x01: p => [p.legs, -p.left], atc: p => [p.target], doubles: p => [p.i], bull50: p => [p.st.co], checkout: p => [p.st.co], c121: p => [p.st.co], quiz: p => [p.st.right], numbers: p => [p.st.right],
  cricket: (p, s, m = Object.values(p.marks).reduce((a, b) => a + b, 0)) => s.cfg.variant === 'noscore' ? [m] : [s.cfg.variant === 'standard' ? p.score : -p.score, m]};
function leader(s) {
  const k = s.ps.map(p => (LEAD[s.mode] || (p => [p.score]))(p, s)), cmp = (a, b) => a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0), top = k.reduce((b, x, i) => cmp(x, k[b]) > 0 ? i : b, 0);
  return s.over || k.some((x, i) => i !== top && !cmp(x, k[top])) ? -1 : top;
}
// The darts of the visit: big in the thrower's own row (default) or on an extra line above the keypad (Settings → Thrown darts). Cricket's table has no room for them.
const inRow = s => db.settings.throws !== 'line' && s.mode !== 'cricket' && !MODES[s.mode].quiz;
const thrown = s => `${[0, 1, 2].map(i => s.turn[i] ? chip(s.turn[i]) : '<span></span>').join('')}${SUM.includes(s.mode) ? `<b>${s.turn.reduce((a, d) => a + val(d), 0)}</b>` : '<b></b>'}`;
const SUM = ['x01', 'elimination', 'score'];
function cards(s, f, cls = '') {
  const L = leader(s), n = s.ps.length, list = db.settings.layout === 'list';
  return `<div class="${list ? 'rows ' + cls : `cards n${n < 5 ? n : 3}`}" style="--n:${n}">${list && cls === 'cols3' ? `<div class="rowh"><span>Player</span><i>Last visit</i><i>To kill</i><i>${s.cfg.count === 'up' ? 'Score' : 'Left'}</i></div>` : ''}${s.ps.map((p, i) => {
    const [big, small, done, sticker = ''] = f(p), on = i === s.cur ? 'on' : '', bar = done == null ? '' : `<u style="width:${Math.round(done * 100)}%"></u>`;
    const darts = on && inRow(s) ? `<div class="last now">${thrown(s)}</div>` : `<div class="last ${s.mode === 'x01' ? 'sum' : ''}">${p.last && !MODES[s.mode].quiz ? (s.mode === 'x01' ? `<span>${p.last.darts.map(chip).join('')}</span><b>${p.last.bust ? 'bust' : p.last.total}</b>` : p.last.darts.map(chip).join('') + (p.last.bust ? '<small>bust</small>' : '')) : ''}</div>`;
    return list ? `<div class="rowp ${on} ${i === L ? 'lead' : ''}"><span>${esc(p.name)}<small>${small}</small></span>${darts}${sticker}<b>${big}</b>${bar}</div>`
      : `<div class="card ${on} ${i === L ? 'lead' : ''}">${sticker}<span>${esc(p.name)}</span><b>${big}</b><small>${small}</small>${darts}${bar}</div>`;
  }).join('')}</div>`;
}
const avg = p => p.st.darts ? (p.st.pts / p.st.darts * 3).toFixed(1) : '–';
const MARK = ['', '<i class="m1"></i>', '<i class="m2"></i>', '<i class="m3"></i>'];
const BOARD = {
  x01: s => cards(s, p => [p.left, `${avg(p)} avg · ${thrownN(p.st.legDarts)}${s.cfg.legs > 1 ? ` · ${p.legs} leg${p.legs === 1 ? '' : 's'}` : ''}${p.open ? '' : ' · not in'}`, 1 - p.left / s.cfg.start]),
  shanghai: s => cards(s, p => [p.score, `${s.po && !s.po.on.includes(s.ps.indexOf(p)) ? 'out' : p.st.shanghais ? 'Shanghai!' : 'points'} · ${thrownN(p.st.darts)}`]),
  atc: (s, top = s.cfg.top || 20, n = top + !!s.cfg.bull) => cards(s, p => [p.target > n ? 'Done' : p.target > top ? 'Bull' : p.target, `${p.st.hits} hit · ${thrownN(p.st.darts)}`, (p.target - 1) / n]),
  doubles: s => cards(s, p => [p.i < s.cfg.targets.length ? label({n: s.cfg.targets[p.i], m: 2}) : 'Done', `${p.st.hits} hit · ${p.i} of ${s.cfg.targets.length}`, p.i / s.cfg.targets.length]),
  bull50: s => cards(s, p => [p.st.co, `out · attempt ${Math.min(p.done + 1, s.cfg.rounds)} of ${s.cfg.rounds}${p.res == null ? '' : ` · last ${p.res ? p.res + ' darts' : 'missed'}`}`, p.done / s.cfg.rounds]),
  checkout: (s, m = s.cfg) => cards(s, p => [p.done < m.rounds ? p.start : p.st.co, p.done < m.rounds ? `to finish · ${p.st.co} out · ${p.done + 1}/${m.rounds}` : `out of ${m.rounds}`, p.done / m.rounds]),
  c121: s => BOARD.checkout(s),
  score: s => cards(s, p => [p.score, `avg ${p.st.darts ? (p.st.pts / p.st.darts * 3).toFixed(1) : '–'} · visit ${Math.min(p.done + 1, s.cfg.rounds)} of ${s.cfg.rounds}`, p.done / s.cfg.rounds]),
  bobs27: s => cards(s, p => [p.score, p.i < 21 ? `next ${label({n: SETS.all[p.i], m: 2})} · ${p.st.hits} hit` : p.score > 0 ? `done · ${p.st.hits} hit` : 'out', Math.min(p.i, 21) / 21]),
  target: s => cards(s, p => [p.score, `${s.cfg.ring === 'any' ? 'marks' : 'trebles'} · visit ${Math.min(p.done + 1, s.cfg.rounds)} of ${s.cfg.rounds}`, p.done / s.cfg.rounds]),
  numbers: s => BOARD.quiz(s),
  quiz: s => cards(s, p => [p.st.right, `right · ${p.q} of ${s.cfg.rounds}`, p.q / s.cfg.rounds]),
  elimination(s) {   // every opponent ahead carries a sticker: what the thrower has to score to send them back to zero
    const me = s.ps[s.cur], safe = s.cfg.puppy || 0, hot = d => checkout(d, 3 - s.turn.length, 'straight').length;   // red: the gap can be thrown exactly with the darts left
    const shown = p => s.cfg.count === 'up' ? p.score : s.cfg.target - p.score;
    return cards(s, p => [shown(p), `${p.st.kills} kill${p.st.kills === 1 ? '' : 's'} · ${thrownN(p.st.darts)}`, p.score / s.cfg.target,
      p.score > me.score && p.score > safe ? `<em class="stamp ${hot(p.score - me.score) ? 'hot' : ''}">${ICON.elimination}${p.score - me.score}</em>` : '<em class="stamp off"></em>'], 'cols3');
  },
  cricket(s) {   // players down, numbers across: fits any number of players without scrolling
    const nums = fields(s.cfg), H = s.cfg.hits || 3, dead = n => s.ps.every(p => p.marks[n] === H) ? 'dead' : '', pts = s.cfg.variant !== 'noscore';
    return `<table class="cricket ${s.cfg.variant} ${s.ps.length > 4 ? 'many' : ''}" style="--n:${s.ps.length}"><tr><th></th>${nums.map(n => `<th class="${dead(n)}">${n === 25 ? 'B' : n}</th>`).join('')}${pts ? '<th>Pts</th>' : ''}</tr>
      ${s.ps.map((p, i) => `<tr class="${i === s.cur ? 'on' : ''} ${i === leader(s) ? 'lead' : ''}"><td>${esc(p.name)}<small>${thrownN(p.st.darts)}</small></td>${nums.map(n => `<td class="${dead(n)}">${MARK[p.marks[n] === H ? 3 : p.marks[n]]}${p.got[n] ? `<small class="got">+${p.got[n]}</small>` : ''}</td>`).join('')}${pts ? `<td>${p.score}</td>` : ''}</tr>`).join('')}</table>`;
  },
};
const routes = co => `<span class="co"><small>Checkout</small>${co.map(c => `<span class="route">${chips(c)}</span>`).join('<small>or</small>')}</span>`;
const HINT = {
  x01(s, p) {
    if (!p.open) return 'Hit a double to get in';
    const co = checkout(p.left, 3 - s.turn.length, s.cfg.out);
    return co.length ? routes(co) : s.cfg.out !== 'straight' && p.left <= 170 ? 'No finish this visit' : '';
  },
  doubles: (s, p) => s.cfg.tries ? `<b>${s.cfg.tries - p.used}</b> dart${s.cfg.tries - p.used === 1 ? '' : 's'} left on this double` : 'Stay on it until it goes in',
  bull50(s, p) {
    if (!p.used) return s.mode === 'bull50' ? 'First dart at the bull' : `Finish <b>${p.left}</b> in ${s.cfg.max} darts`;
    const co = checkout(p.left, 3 - s.turn.length, 'double');
    return s.cfg.show ? `Left <b>${p.left}</b>${co.length ? `<span class="co">${co.map(c => `<span class="route">${chips(c)}</span>`).join('<small>or</small>')}</span>` : ''}` : `Dart ${p.used + 1} of ${s.cfg.max} · work out what is left`;
  },
  checkout: (s, p) => HINT.bull50(s, p), c121: (s, p) => HINT.bull50(s, p),
  score: (s, p) => `Visit <b>${Math.min(p.done + 1, s.cfg.rounds)}</b> of ${s.cfg.rounds}`,
  bobs27: (s, p) => `Miss all three: <b>−${2 * SETS.all[p.i]}</b>`,
  target: s => `${vlabel(s.cfg.field, 'field')} · ${vlabel(s.cfg.ring, 'ring')}`,
  numbers: (s, p) => HINT.quiz(s, p),
  quiz: (s, p) => `Question <b>${p.q + 1}</b> of ${s.cfg.rounds}`,
  cricket: s => vlabel(s.cfg.variant),
  shanghai: s => s.po ? `Play-off on <b>${s.aim === 25 ? 'Bull' : s.aim}</b>` : `Round <b>${s.round}</b> of ${s.cfg.rounds}`,
  atc: (s, p) => s.cfg.seg === 'any' ? '' : `${cap(s.cfg.seg)}s only`,
  elimination(s, p) {
    const left = s.cfg.target - p.score, seen = new Set(), co = checkout(left, 3 - s.turn.length, s.cfg.out).filter(c => (k => !seen.has(k) && seen.add(k))([...c].sort().join()));   // straight out: T19 D12 and D12 T19 are one route
    return (s.cfg.count === 'up' ? `<span class="kill win">Win <b>${left}</b></span>` : '') + (co.length ? routes(co) : '');
  },
};

// Keypads show only what the mode needs: all numbers (X01, Elimination), 15–20 + bull (Cricket), or just the target (Shanghai, Around the Clock).
const quick = (pick, f) => f(pick(db.settings));   // the 26 and 29 buttons, each switched on in Settings
function pad(s, p) {
  const g = db.game, pre = ['', 'D', 'T'][mult - 1], sum = SUM.includes(s.mode);
  const num = (n, cls = '', ok = true) => `<button class="num ${cls}" data-act="dart" data-n="${n}" ${ok && !(n === 25 && mult === 3) ? '' : 'disabled'}>${n === 25 ? (mult === 2 ? 'Bull' : 25) : pre + n}</button>`;
  const miss = (w = '', l = '0') => `<button class="miss ${w}" data-act="dart" data-n="0">${l}</button>`;
  const undo = (w = '', l = '') => `<button class="undo ${w}" data-act="undo" ${g.darts.length ? '' : 'disabled'}>${ICON.undo}${l}</button>`;
  const combo = (k, ns, w = '') => `<button class="b26 ${w}" data-act="combo" data-k="${ns}" ${sum && !s.turn.length ? '' : 'disabled'}>${k}<small>${ns.join(' · ')}</small></button>`;
  const mods = w => [[2, 'dbl', 'Double'], [3, 'tpl', 'Triple']].map(([m, c, l]) => `<button class="${c} ${w} ${mult === m ? 'on' : ''}" data-act="mult" data-m="${m}">${l}${holdN(m) ? `<small>hold ${holdName(m)}</small>` : ''}</button>`).join('');
  const turn = inRow(s) ? '' : `<div class="turn">${thrown(s)}</div>`;
  if (MODES[s.mode].quiz) {
    const q = s.cfg.qs[s.cur][p.q], e = s.ev;
    return `<div class="quiz">${e?.ok == null ? '' : `<small class="${e.ok ? 'yes' : 'no'}">${esc(e.name)}: ${e.ok ? 'correct' : 'no — it was ' + e.right}</small>`}
      <p>${q.kind === 'val' ? `What is ${chips(q.seg)} worth?` : q.kind === 'seg' ? `Which ${q.m === 2 ? 'double' : 'treble'} scores <b>${q.left}</b>?` : q.kind === 'rest' ? `You have <b>${q.left}</b> and hit ${chips(q.hit)} What is left?` : `<b>${q.left}</b> left, two darts in hand. Best finish?`}</p>
      ${q.opts.map((o, i) => `<button data-act="answer" data-n="${i + 1}">${isNaN(o) ? chips(o) : o}</button>`).join('')}</div>`;
  }
  if (['shanghai', 'atc', 'doubles', 'bobs27', 'target'].includes(s.mode)) {
    const dbl = s.mode === 'doubles' || s.mode === 'bobs27';
    const n = {shanghai: s.aim, doubles: s.cfg.targets?.[p.i], bobs27: SETS.all[p.i], target: s.cfg.field}[s.mode] ?? (p.target > (s.cfg.top || 20) ? 25 : p.target), need = dbl ? 2 : s.mode === 'atc' ? {any: 0, double: 2, triple: 3}[s.cfg.seg] : 0;
    const hit = (m, name) => `<button class="hit m${m} ${n === 25 ? 'w3' : ''}" data-act="dart" data-n="${n}" data-m="${m}" ${!need || m === need || (n === 25 && need === 3) ? '' : 'disabled'}><small>${name}</small>${label({n, m})}</button>`;
    return `${turn}<div class="pad target">${hit(1, 'Single')}${hit(2, 'Double')}${n === 25 ? '' : hit(3, 'Triple')}${miss('w4', 'Miss')}${undo('', 'Undo')}</div>`;
  }
  if (s.mode === 'cricket') {
    const open = n => s.ps.some(q => q.marks[n] < (s.cfg.hits || 3));
    return `${turn}<div class="pad wide m${mult}">${fields(s.cfg).slice(0, 6).map(n => num(n, '', open(n))).join('')}${miss('w6', 'Miss')}${num(25, 'w6', open(25))}${mods('w5')}${undo('w2')}</div>`;
  }
  return `${turn}<div class="pad m${mult}">${Array.from({length: 20}, (_, i) => num(i + 1)).join('')}${quick(s => [[26, [20, 5, 1]], [29, [19, 7, 3]]].filter(([k]) => s['c' + k]), q => q.length ? miss('w4', 'Miss') + q.map(([k, ns]) => combo(k, ns, q.length > 1 ? '' : 'w3')).join('') + num(25, q.length > 1 ? '' : 'w3') : miss('w5', 'Miss') + num(25, 'w5'))}${mods('w4')}${undo()}</div>`;
}

// ---------- player card
const SPORT = {darts: ['Darts', () => dicon()], kicker: ['Kicker', () => ICON.kicker]};
const date = at => new Date(at).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
// One player's rated games in one sport: {r: rating now, hist, games: [{k, at, name, sub, won, d}], newest first}
function career(p, k) {
  if (k === 'kicker') {
    const ms = K.matches(db.results), {R, hist, delta} = K.ratings(ms), nm = (m, ids) => ids.map(id => esc(m.names?.[id] || '?')).join(' & ');
    return {r: R[p.id], hist: hist[p.id] || [], games: ms.map(m => [m, K.side(m, p.id)]).filter(x => x[1]).reverse().map(([m, x]) => ({k, at: m.at, name: `${x.gf} : ${x.ga}`, sub: `${x.mates.length ? `with ${nm(m, x.mates)} ` : ''}vs ${nm(m, x.opps)}`, won: x.won, d: delta.get(m.id)[p.id]}))};
  }
  const gs = E.games(db.results), {R, hist, delta} = E.ratings(gs);
  return {r: R[p.id], hist: hist[p.id] || [], games: gs.map(g => [g, g.rows.find(r => r.player_id === p.id)]).filter(x => x[1]).reverse().map(([g, r]) => ({k, at: g.at, name: MODES[g.mode].name, sub: `vs ${(r.stats.vs || []).filter(n => n !== p.name).map(esc).join(', ')}`, won: r.won, d: delta.get(g.id)[p.id]}))};
}
const gauge = r => `<u class="gauge l${E.level(r)}"><s style="width:${Math.round(E.progress(r)[0] * 100)}%"></s></u>`;
const toNext = r => E.level(r) === 10 ? 'top level' : `${E.progress(r)[1]} to level ${E.level(r) + 1}`;
const ladder = rs => `<h3>Levels</h3><div class="ladder">${Array.from({length: 10}, (_, i) => `<span class="${rs.some(r => r != null && E.level(r) === i + 1) ? 'here' : ''}"><i class="lvl l${i + 1}">${i + 1}</i>${i ? 850 + 50 * i : 0}</span>`).join('')}</div>`;
const played = gs => gs.map(g => `<li>${SPORT[g.k][1]()}<span>${g.name}${g.won ? ' <em>won</em>' : ''}<small>${date(g.at)} · ${g.sub}</small></span><b class="${g.d >= 0 ? 'up' : 'down'}">${g.d >= 0 ? '+' : '−'}${Math.abs(Math.round(g.d))}</b></li>`).join('');
const cardHead = p => `<h2>${esc(p.name)}<small>${status(p)}</small></h2>`;
// Where a player belongs: "You manage · Office", "Guest until 21:30"
const status = p => [p.mine && 'You manage', ...db.play.groups.filter(g => g.players.some(x => x.id === p.id && !x.wait)).map(g => esc(g.name)), p.guest && `Guest until ${clock(p.guest)}`].filter(Boolean).join(' · ') || (isCloud(p) ? 'Cloud profile' : 'This device only');
const clock = at => new Date(at).toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'});

// Stats and Records of everyone or of one group: a switch on top, where it starts is set in Settings → General. Ratings always count every match.
let only;
const groupOf = (id = only ?? db.settings.group) => db.play.groups.find(g => g.id === id && db.players.some(p => g.players.some(x => x.id === p.id && !x.wait)));
const listed = () => { const g = groupOf(); return g ? db.players.filter(p => g.players.some(x => x.id === p.id && !x.wait)) : db.players; };
const groupSeg = (on, act) => `<div class="seg scroll">${[{id: '', name: 'Everyone'}, ...db.play.groups].map(g => `<button class="${(on?.id || '') === g.id ? 'on' : ''}" data-act="${act}" data-k="${g.id}">${esc(g.name)}</button>`).join('')}</div>`;
const groupBar = () => db.play.groups.length ? groupSeg(groupOf(), 'only') : '';

// ---------- views
const modeList = training => Object.entries(MODES).filter(([, m]) => !m.training === !training && !m.hidden).map(([k, m]) => `<button class="mode" style="--c:var(--${TINT[k]})" data-act="setup" data-mode="${k}"><i>${ICON[k]}</i><span><b>${m.name}</b><small>${m.desc}</small></span>${ICON.next}</button>`).join('');
// After a rated game: each player's new rating and the change it brought.
// A popup for every player who reached a new level (FACEIT style), after a rated darts game or a kicker match.
function levelUp(list, players) {
  if (!list.length) return;
  const name = id => esc(players.find(p => p.id === id)?.name || '');
  modal(`<div class="lvlup">${list.map(([id, l]) => `<i class="lvl l${l}">${l}</i><h2>Level ${l}</h2><p>${name(id)} reached a new level.</p>`).join('')}</div>`, [['Nice', null, 'primary wide']]);
}
function eloUpdate(g) {
  if (!E.RATED.includes(g.mode) || g.warm) return '';
  const {R, delta} = E.ratings(E.games(db.results)), d = delta.get(g.id);
  if (!d) return '';
  return `<div class="elo"><small>Rating</small>${[...g.players].sort((a, b) => d[b.id] - d[a.id]).map(p => `<span><b>${esc(p.name)}</b>${E.badge(R[p.id])}${Math.round(R[p.id])}<em class="${d[p.id] >= 0 ? 'up' : 'down'}">${d[p.id] >= 0 ? '+' : '−'}${Math.abs(Math.round(d[p.id]))}</em></span>`).join('')}${db.results.some(r => r.game_id === g.id && r.mixed) ? '<p class="mute">Cloud profiles win and lose points only against each other.</p>' : ''}</div>`;
}
// Inbox, on top of the Settings: things that wait for the user, each {act, id, icon, title, text}. The red dot on Settings means it is not empty.
const inbox = () => {
  const u = U.offer();
  return [...(u ? [{act: 'update', icon: ICON.get, title: `Build ${u.build} available`, text: 'Tap to see what is new'}] : []),
    ...db.play.groups.flatMap(g => (g.asks || []).map(a => ({yes: 'gyes', no: 'gno', group: g.id, id: a.id, icon: a.kind === 'phone' ? ICON.phone : ICON.group, ...askText(a, g)}))),
    ...db.play.groups.flatMap(g => (g.notes || []).map(n => ({yes: 'nreply', no: 'ndone', labels: ['Done', 'Reply'], group: g.id, id: n.id, icon: ICON.chat, title: `${esc(n.name)} · ${esc(g.name)}`, text: `<q>${esc(n.text)}</q>${ago(n.at)}`}))),
    ...db.play.groups.flatMap(g => { const l = joined(g), n = l.length; return n ? [{act: 'gnews', id: g.id, icon: ICON.group, title: n === 1 ? `${esc(l[0].name)} is new in ${esc(g.name)}` : `${n} new in ${esc(g.name)}`, text: `${n > 1 ? `${l.map(x => esc(x.name)).join(', ')} · ` : ''}${l.at(-1).by ? `accepted by ${esc([...new Set(l.map(x => x.by))].filter(Boolean).join(', '))} · ` : ''}${ago(l.at(-1).at)}`}] : []; }),
    ...(db.play.replies || []).map(n => ({act: 'nread', id: n.id, icon: ICON.chat, title: `${esc(n.by || 'The admin')} answered`, text: esc(n.reply.length > 50 ? n.reply.slice(0, 50) + '…' : n.reply)})),
    ...(nameless() ? [{act: 'pname', icon: ICON.phone, title: 'Name this phone', text: 'So that others know whose phone it is'}] : []),
    ...offers().filter(o => !(db.settings.notnow || []).includes(o.id)),
    ...db.play.gives.map(p => ({yes: 'giveyes', no: 'giveno', id: p.id, icon: ICON.give, title: `${esc(p.to)} takes over ${esc(p.name)}`, text: 'You no longer manage this player after that'})),
    ...(fb.list || []).filter(t => unread(t) > 0).map(t => ({act: 'fbthread', id: t.id, icon: ICON.chat, title: 'Reply to your feedback', text: esc(t.text.length > 50 ? t.text.slice(0, 50) + '…' : t.text)}))];
};
// This phone loaded players with a password, now they are in a group: one tap asks to join it
const offers = () => (db.play.offers || []).map(o => ({yes: 'oyes', no: 'ono', labels: ['Not now', 'Join'], id: o.id, icon: ICON.group, title: `Join ${esc(o.name)}`, text: `${o.n === 1 ? 'A player' : `${o.n} players`} on this phone ${o.n === 1 ? 'is' : 'are'} in this group now. Joining replaces the passwords.`}));
const askText = (a, g) => a.kind === 'phone' ? {title: `${esc(a.name)} wants to play in ${esc(g.name)}`, text: `${said(a)}A phone that only plays · ${ago(a.at)}`} : {title: `${esc(a.name)} wants to join ${esc(g.name)}`, text: `${said(a)}${a.phone ? `${esc(a.phone)} · ` : ''}${a.by ? `managed by ${esc(a.by)} · ` : ''}${ago(a.at)}`};
const said = a => a.note ? `<q>${esc(a.note)}</q>` : '';
const joined = g => (g.news || []).filter(x => new Date(x.at) > new Date(db.settings.news?.[g.id] || 0));   // not seen on this phone yet
const ago = at => { const m = Math.round((Date.now() - new Date(at)) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : date(at); };
const ask = m => `<div class="req"><div class="t"><i>${m.icon}</i><span><b>${m.title}</b><small>${m.text}</small></span></div><div class="row">${[['no', m.labels?.[0] || 'Decline'], ['yes', m.labels?.[1] || 'Accept']].map(([k, l]) => `<button type="button" class="${k}" data-act="${m[k]}" data-id="${m.id}" data-g="${m.group || ''}">${l}</button>`).join('')}</div></div>`;
const letter = (m, end) => m.yes ? ask(m) : `<button type="button" class="mode mail" data-act="${m.act}" data-id="${m.id || ''}"><i>${m.icon}</i><span><b>${m.title}</b><small>${m.text}</small></span>${end}</button>`;
const upd = () => U.loud() ? `<div class="loud">${letter(inbox().find(m => m.act === 'update'), '')}<button class="ghost" data-act="updx" aria-label="Close">${ICON.x}</button></div>` : '';
const codeField = () => `<input name="code" value="${esc(db.settings.invite || '')}" placeholder="Invite code" maxlength="20" autocomplete="off" autocapitalize="characters">`;

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const seg = (list, on, act) => `<div class="seg">${list.map(([k, l]) => `<button class="${on === k ? 'on' : ''}" data-act="${act}" data-k="${k}">${l}</button>`).join('')}</div>`;
const SETPAGE = {
  inbox: () => (inbox().map(m => letter(m, ICON.next)).join('') || '<p class="mute">Nothing new.</p>') + (U.on ? `<button data-act="lookup">${ICON.get}Check for updates</button><p class="mute about">You have build ${BUILD}</p>` : ''),
  general: () => `
    <h3>Design</h3>${seg([['mono', 'Minimal'], ['classic', 'Classic']], db.settings.theme, 'theme')}
    <h3>This phone <small>the name others see</small></h3><ul class="list"><li><span>${esc(db.settings.phone || 'No name yet')}</span><button data-act="pname">${db.settings.phone ? 'Rename' : 'Name it'}</button></li></ul>
    <h3>Cloud sync</h3>${seg([[true, 'On'], [false, 'Off']], db.settings.sync, 'syncset')}
    <small>${db.settings.sync ? 'Cloud profiles and their stats are kept up to date across devices.' : 'Paused. Nothing is deleted: games are kept on this device and uploaded when you switch it back on.'}</small>
    ${db.play.groups.length ? `<h3>Stats and Records <small>who they show first</small></h3>${groupSeg(groupOf(db.settings.group), 'mygroup')}` : ''}`,
  darts: () => `
    <h3>Players in game</h3>${seg([['tiles', 'Tiles'], ['list', 'List']], db.settings.layout, 'layout')}
    <h3>Thrown darts</h3>${seg([['row', 'In the player’s row'], ['line', 'Extra line']], db.settings.throws || 'row', 'throws')}
    <h3>Quick buttons <small>X01 and Elimination · tap to switch on or off</small></h3><div class="seg">${[[26, '20 · 5 · 1'], [29, '19 · 7 · 3']].map(([k, l]) => `<button class="${db.settings['c' + k] ? 'on' : ''}" data-act="combos" data-k="c${k}">${k} <small>${l}</small></button>`).join('')}</div>
    <h3>Voice</h3>${seg([['caller', 'Darts caller'], ['narrator', 'Narrator']], db.settings.caller, 'caller')}
    <h3>Long press <small>on Double or Triple throws this field at once</small></h3>${[3, 2].map(m => `<div class="seg"><button class="${holdN(m) ? '' : 'on'}" data-act="holdoff" data-m="${m}">${['Double', 'Triple'][m - 2]} off</button><button class="${holdN(m) ? 'on' : ''}" data-act="holdpick" data-m="${m}">${holdN(m) ? holdName(m) : 'Pick field'}</button></div>`).join('')}
    <h3>Vibration <small>a short buzz on every dart you enter</small></h3>${seg([['off', 'Off'], ['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']], db.settings.haptic || 'off', 'haptic')}${(db.settings.haptic || 'off') === 'off' ? '' : '<small>Nothing to feel? Turn on Touch feedback in your phone’s settings under Vibration and haptics.</small>'}
    <h3>Icon <small>in the Darts | Kicker switch</small></h3>${seg([['dart', DICON.dart + 'Dart'], ['target', DICON.target + 'Target']], db.settings.dicon || 'dart', 'dicon')}`,
  kicker: () => `
    <h3>Change positions <small>back and front, or between teams</small></h3>${seg([['button', 'Swap button'], ['drag', 'Drag and drop']], K.dnd() ? 'drag' : 'button', 'kswapset')}
    <h3>Goals to win <small>the score buttons go up to this</small></h3><div class="seg">${K.TO.map(n => `<button class="${K.kcfg().to === n ? 'on' : ''}" data-act="kto" data-n="${n}">${n}</button>`).join('')}</div>`,
};
const VIEWS = {
  home() {
    const head = `<header class="bar"><h1><em>Mad</em>house</h1>${sports()}</header><main>${upd()}${inbox().filter(m => m.yes === 'oyes').map(ask).join('')}`;
    if (kick()) return `${head}${db.players.length ? K.play() : `<button data-act="go" data-v="players">${ICON.players}Create players first</button>`}</main>
      <footer><button class="primary" data-act="klog" ${K.ready() ? '' : 'disabled'}>${K.ready() ? `Log ${K.state.goals.join(' : ')}` : 'Pick players and score'}</button></footer>${nav('home')}`;
    return `${head}
    ${db.game ? `<button class="mode resume" data-act="go" data-v="game"><i>${ICON[db.game.mode]}</i><span><b>Resume ${MODES[db.game.mode].name}</b><small>${esc(db.game.players.map(p => p.name).join(', '))}</small></span>${ICON.next}</button>` : ''}
    ${modeList(false)}
    <div class="row duo"><button class="mode" style="--c:var(--acc)" data-act="setup" data-mode="warmup"><i>${ICON.warmup}</i><span><b>Warm-up</b></span></button>
      <button class="mode" style="--c:var(--mute)" data-act="go" data-v="training"><i>${ICON.train}</i><span><b>Training</b></span></button></div>
    </main>${nav('home')}`;
  },

  training: () => `${bar('Training', 'home')}<main class="tight">${modeList(true)}</main>${nav('home')}`,

  setup(mode) {
    const st = db.setup, cfg = cfgOf(mode), opt = ([k, lab, vals]) => `<h3>${lab}</h3><div class="seg">${vals.map(v => `<button class="${cfg[k] === v ? 'on' : ''}" data-act="opt" data-k="${k}" data-v='${JSON.stringify(v)}'>${vlabel(v, k)}</button>`).join('')}</div>`;
    st.sel = st.sel.filter(id => db.players.some(p => p.id === id));
    const rated = E.RATED.includes(mode) && st.sel.length > 1, {R} = rated ? E.ratings(E.games(db.results)) : {}, odds = rated ? E.chances(R, st.sel) : [];
    const more = OPTS[mode].filter(o => o[3]), cf = cfg.fields || [], own = mode === 'doubles' && cfg.set === 'custom', ok = mode === 'cricket' ? cf.length === 6 : !own || cfg.custom.length > 0;
    const pickD = !own ? '' : `<h3>My set <small>tap the doubles you want · remembered for next time</small></h3>
      <div class="fields d">${SETS.all.map(n => `<button class="${cfg.custom.includes(n) ? 'on' : ''}" data-act="dset" data-n="${n}">${n === 25 ? 'Bull' : 'D' + n}</button>`).join('')}</div>`;
    const pickF = mode !== 'cricket' ? '' : `<h3>Numbers <small>${cf.length} of 6 picked · bull is always in</small></h3>
      <div class="fields">${Array.from({length: 20}, (_, i) => `<button class="${cf.includes(i + 1) ? 'on' : ''}" data-act="field" data-n="${i + 1}">${i + 1}</button>`).join('')}</div>
      <div class="row"><button data-act="fields" data-v="random">Random six</button><button data-act="fields" data-v="std">15–20</button></div>`;
    const pickT = mode !== 'atc' ? '' : `<h3>Highest number <small>play 1 to ${cfg.top}</small></h3>
      <div class="fields">${Array.from({length: 20}, (_, i) => `<button class="${cfg.top === i + 1 ? 'on' : ''}" data-act="opt" data-k="top" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>`;
    return `${bar(MODES[mode].name, MODES[mode].training ? 'training' : 'home')}<main>
      <h3>Players <small>${st.random ? 'order is drawn when the game starts' : 'throwing order, top first'}</small></h3>
      <ul class="order">${st.sel.map((id, i) => `<li><b>${st.random ? '?' : i + 1}</b><span>${esc(db.players.find(p => p.id === id).name)}${rated ? `<small>${E.badge(R[id] ?? 1000)}${Math.round(R[id] ?? 1000)} · ${Math.round(odds[i] * 100)}% to win</small>` : ''}</span>
        ${st.random ? '' : `<button class="ghost" data-act="move" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>${ICON.up}</button><button class="ghost" data-act="move" data-i="${i}" data-d="1" ${i < st.sel.length - 1 ? '' : 'disabled'}>${ICON.down}</button>`}
        <button class="ghost" data-act="pick" data-id="${id}">${ICON.x}</button></li>`).join('')}</ul>
      ${db.players.length ? `<button data-act="addp">${ICON.plus}Add or remove players</button>` : `<button data-act="go" data-v="players">${ICON.players}Create players first</button>`}
      <label class="switch"><input type="checkbox" data-act="random" ${st.random ? 'checked' : ''}>Random throwing order</label>
      ${OPTS[mode].filter(o => !o[3]).map(opt).join('')}${pickD}
      ${more.length || pickF ? `<details id="adv" ${adv ? 'open' : ''}><summary>Advanced</summary>${more.map(opt).join('')}${pickF}${pickT}</details>` : ''}
      </main><footer><button class="primary" data-act="start" ${st.sel.length && ok ? '' : 'disabled'}>${ok ? 'Game on' : mode === 'cricket' ? 'Pick 6 numbers' : 'Pick a double'}</button></footer>`;
  },

  game() {
    const g = db.game;
    if (!g) return VIEWS.home();
    const s = replay(g), p = s.ps[s.cur];
    if (qSeen !== g.darts.length) { qSeen = g.darts.length; qT = Date.now(); }
    return `<div class="game"><header class="bar"><button class="ghost" data-act="go" data-v="home">${ICON.back}</button>
        <h2>${MODES[g.mode].name}<small>${sub(g.mode, g.cfg)}</small></h2>
        <button class="ghost" data-act="voice" aria-label="Caller voice">${db.settings.voice ? ICON.voice : ICON.mute}</button><button class="ghost danger" data-act="abort">Quit</button></header>
      <div class="board">${BOARD[g.mode](s)}</div>
      ${s.over ? `<div class="won"><small>Game shot</small><b>${esc(s.ps[s.winner].name)}</b>
          <div class="row"><button data-act="undo">Undo last dart</button><button class="primary" data-act="finish">${g.chain?.length ? 'Continue' : 'Save result'}</button></div></div>`
        : `<div class="hint ${inRow(s) ? 'solo' : ''}">${inRow(s) ? '' : `<span class="who">${esc(p.name)}</span>`}${HINT[g.mode](s, p)}</div>${pad(s, p)}`}</div>`;
  },

  result(tab) {
    if (!last) return VIEWS.home();
    const {g, s} = last, hero = `<div class="winner"><small>${MODES[g.mode].name} · ${sub(g.mode, g.cfg)}</small><b>${esc(s.ps[s.winner].name)}</b><small>takes it</small></div>`;
    if (last.warm) {   // warm-up: today's numbers next to what each player usually does
      const usual = (id, mode, f) => { const r = db.results.filter(x => x.player_id === id && x.mode === mode && x.stats.warm && x.game_id !== g.id && !last.warm.some(w => w.id === x.game_id)).map(x => x.stats); return r.length ? f(k => r.reduce((a, x) => a + x[k], 0)) : null; };
      const [sc, co] = last.warm.map(w => w.st), cell = (now, was, d = 1) => `<td>${isFinite(now) ? now.toFixed(d) : '–'}${was == null || !isFinite(was) ? '' : `<small>usual ${was.toFixed(d)}</small>`}</td>`;
      const rows = [['3-dart average', i => cell(sc[i].pts / sc[i].darts * 3, usual(s.ps[i].id, 'score', S => S('pts') / S('darts') * 3))],
        [`Checkouts of ${g.cfg.rounds}`, i => cell(co[i].co, usual(s.ps[i].id, 'bull50', S => S('co') / S('tries') * g.cfg.rounds), 0)],
        ['Darts per checkout', i => cell(co[i].coDarts / co[i].co, usual(s.ps[i].id, 'bull50', S => S('coDarts') / S('co')))],
        ['Bull with dart one', i => cell(co[i].bulls, null, 0)]];
      return `<main class="mid"><div class="winner"><small>Warm-up</small><b>Ready</b><small>game on</small></div>
        <table class="res warm"><tr><th></th>${s.ps.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr>${rows.map(([k, f]) => `<tr><td>${k}</td>${s.ps.map((p, i) => f(i)).join('')}</tr>`).join('')}</table>
        <div class="stack"><button class="primary" data-act="go" data-v="home">${ICON.home}Pick a game</button><button data-act="rematch">Once more</button></div></main>`;
    }
    if (tab !== 'stats') return `<main class="mid">${hero}${eloUpdate(g)}<div class="stack">
      <button class="primary" data-act="rematch">Rematch</button><button data-act="go2" data-v="result,stats">${ICON.stats}Game stats</button><button data-act="go" data-v="home">${ICON.home}Back to menu</button></div></main>`;
    const cols = s.ps.map((p, i) => agg(g.mode, [{won: i === s.winner, stats: p.st}]).slice(3).filter(([k]) => !k.startsWith('Best game')));
    return `${bar('Game stats')}<main>${hero}
      <table class="res"><tr><th></th>${s.ps.map((p, i) => `<th class="${i === s.winner ? 'on' : ''}">${esc(p.name)}</th>`).join('')}</tr>
      ${cols[0].map(([k], r) => `<tr><td>${k}</td>${cols.map(c => `<td>${c[r][1]}</td>`).join('')}</tr>`).join('')}</table>${numTable(g.mode, s.ps.map(p => ({name: esc(p.name), st: p.st})))}</main>
      <footer class="row"><button data-act="go" data-v="home">Menu</button><button class="primary" data-act="rematch">Rematch</button></footer>`;
  },

  account() {
    const a = db.account, on = new Set(db.players.map(p => p.id)), off = cloud() ? '' : 'disabled';
    if (!a) return `${bar('Account', 'settings')}<main><p class="mute">Manages your cloud profiles and brings them back on a new phone. New accounts are by invitation only.</p>
      <button class="primary" data-act="acin" ${off}>Sign in</button><button data-act="acnew" ${off}>Create account</button><button data-act="aclinked" ${off}>${ICON.phone}Take over from my old phone</button>
      ${off ? '<p class="mute">Cloud sync is off: switch it on in Settings → General.</p>' : ''}</main>${nav('settings')}`;
    return `${bar('Account', 'settings')}<main><div class="who"><b>${esc(a.name)}</b><small>manages ${plural(a.profiles.length, 'profile')}</small></div>
      <button data-act="aclink" ${off}>${ICON.phone}Move to a new phone</button>
      <h2 class="sec">${ICON.phone}Signed-in phones</h2><ul class="list">${a.devices.filter(v => !v.pending).map(v => `<li><span>${esc(v.name)}<small>${v.me ? 'This phone' : `Last used ${new Date(v.seen).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'})}`}</small></span>${v.me ? `<button data-act="pname" ${off}>Rename</button>` : `<button data-act="acdev" data-id="${v.id}" ${off}>Sign out</button>`}</li>`).join('')}</ul>
      <h2 class="sec">${ICON.players}Profiles</h2>${a.profiles.length ? `<ul class="list">${a.profiles.map(p => `<li><span>${esc(p.name)}<small>${on.has(p.id) ? 'On this phone' : 'Not on this phone'}${p.password ? ' · other phones can load it' : ''}</small></span>${on.has(p.id) ? '' : `<button data-act="acload" data-id="${p.id}" ${off}>Load</button>`}</li>`).join('')}</ul>` : '<small>None yet. Create one in Players.</small>'}
      <h2 class="sec">${ICON.lock}Security</h2><div class="stack"><button data-act="acpass" ${off}>Change password</button><button data-act="acrec" ${off}>New recovery code</button><button data-act="acout" ${off}>Sign out</button><button class="danger" data-act="acdel" ${off}>Delete account</button></div>
      ${off ? '<p class="mute">Cloud sync is off: switch it on in Settings → General.</p>' : ''}</main>${nav('settings')}`;
  },

  players() {
    const gs = db.play.groups, g = gs.find(x => x.id === grp), all = {darts: E.ratings(E.games(db.results)), kicker: K.ratings(K.matches(db.results))}, off = cloud() ? '' : 'disabled';
    return `${bar('Players')}<main>
    ${gs.length || db.account?.founder ? `<div class="chips"><button class="${g ? '' : 'on'}" data-act="grp" data-id="">All</button>${gs.map(x => `<button class="${x === g ? 'on' : ''}" data-act="grp" data-id="${x.id}">${esc(x.name)}</button>`).join('')}${db.account?.founder ? `<button data-act="gnew" ${off}>${ICON.plus}Group</button>` : ''}</div>` : ''}
    <div class="row">${g ? `<button data-act="go2" data-v="group,${g.id}">${ICON.group}Group page</button>${g.admin ? `<button class="primary" data-act="ginvite" data-id="${g.id}" ${off}>${ICON.qr}Invite</button>` : ''}`
      : `<button class="primary" data-act="newp">${ICON.plus}New player</button><button data-act="code" ${off}>${ICON.qr}Use a code</button>`}</div>
    ${offers().map(ask).join('')}${db.play.waiting.map(w => `<p class="mute wait">Waiting for ${esc(w.by)} to let you into ${esc(w.name)}. <a class="quiet" data-act="gcancel" data-id="${w.id}">Cancel</a></p>`).join('')}
    ${cloud() ? '' : '<p class="mute">Cloud sync is off: new players stay on this device and results wait here until you switch it back on in Settings.</p>'}
    <ul class="list">${db.players.filter(p => !g || g.players.some(x => x.id === p.id && !x.wait)).map(p => {
      const wait = isCloud(p) ? db.results.filter(r => r.player_id === p.id && !r.synced).length : 0;
      return `<li data-act="pmenu" data-id="${p.id}"><span>${esc(p.name)}<small>${wait ? `${wait} not synced` : status(p)}</small></span>${Object.keys(SPORT).map(k => { const r = all[k].R[p.id]; return `<div class="pill ${r == null ? 'off' : ''}">${SPORT[k][1]()}${r == null ? '<b>–</b>' : `${E.badge(r)}<b>${Math.round(r)}</b>`}</div>`; }).join('')}</li>`;
    }).join('')}</ul>
    </main>${nav('players')}`;
  },

  group(id) {
    const g = db.play.groups.find(x => x.id === id), off = cloud() ? '' : 'disabled';
    if (!g) return VIEWS.players();
    const own = g.players.some(p => p.mine), more = db.players.some(p => (p.mine || !isCloud(p)) && !g.players.some(x => x.id === p.id));
    return `${bar(esc(g.name), 'players', false, g.admin ? '<em class="admin">Admin</em>' : '')}<main><div class="who"><small>${plural(g.players.filter(p => !p.wait).length, 'player')} on ${plural(g.phones, 'phone')} · ${(g.admins || [g.by]).length > 1 ? 'Admins' : 'Admin'}: <b class="by">${(g.admins || [g.by]).map(esc).join(', ')}</b></small></div>
      ${g.admin ? `<button class="primary" data-act="ginvite" data-id="${id}" ${off}>${ICON.qr}Invite to this group</button>${inbox().filter(m => m.group === id).map(ask).join('')}` : `<button data-act="gnote" data-id="${id}" ${off}>${ICON.chat}Message the ${(g.admins || []).length > 1 ? 'admins' : 'admin'}</button>`}
      <h2 class="sec">${ICON.players}Players</h2>${g.players.length ? `<ul class="list">${g.players.map(p => `<li data-act="gmem" data-g="${id}" data-id="${p.id}"><span>${esc(p.name)}<small>${p.wait ? `Waiting for ${esc(g.by)}` : p.mine ? 'You manage' : p.by ? `Managed by ${esc(p.by)}` : 'Nobody manages this player'}${p.boss ? ' · Owner' : p.adm ? ' · Admin' : ''}</small></span>${ICON.next}</li>`).join('')}</ul>` : '<small>Nobody yet. Add your players or invite others.</small>'}
      ${db.account && more ? `<button data-act="gadd" data-id="${id}" ${off}>${ICON.plus}Add my players</button>` : ''}
      ${g.seats?.length ? `<h2 class="sec">${ICON.phone}Phones that only play</h2><ul class="list">${g.seats.map(v => `<li><span>${esc(v.name)}</span><button data-act="gkick" data-g="${id}" data-id="${v.id}" data-n="${esc(v.name)}" ${off}>Remove</button></li>`).join('')}</ul>` : ''}
      ${g.owner ? `<button data-act="gname" data-id="${id}" ${off}>Rename group</button>` : ''}
      <button class="danger" data-act="${g.owner ? 'gdel' : 'gleave'}" data-id="${id}" ${off}>${g.owner ? 'Delete group' : 'Leave group'}</button>
      ${g.owner ? '<small>To make someone an admin, tap one of their players.</small>' : own ? '' : '<small>This phone only plays in this group.</small>'}</main>${nav('players')}`;
  },

  // What accounts, groups, hand-overs and guests are: a picture and three short lines each.
  help: () => `${bar('How it works', 'settings')}<main>${HELP.map(([title, pic, what, how, why]) => `<section class="how"><h2>${title}</h2><svg class="pic" viewBox="0 0 320 110">${pic}</svg><p>${what}</p><p><b>How</b>${how}</p><p><b>Why</b>${why}</p></section>`).join('')}</main>${nav('settings')}`,

  records: () => `${bar('Records', '', 1)}<main>${groupBar()}${kick() ? K.records(listed()) : records(listed().map(p => ({id: p.id, name: esc(p.name)})), db.results, r => MODES[r.mode] && !MODES[r.mode].training)}</main>${nav('records')}`,

  stats() {
    if (!db.players.length) return `${bar('Stats', '', 1)}<main><p class="mute">No players yet.</p></main>${nav('stats')}`;
    const ps = listed();
    pick.players = pick.players.filter(id => ps.some(p => p.id === id));
    if (!pick.players.length) pick.players = [ps[0].id];
    const since = pick.days ? new Date(Date.now() - pick.days * 864e5).toISOString() : '';
    const chips = `<div class="chips">${ps.map((p, i) => `<button class="${pick.players.includes(p.id) ? 'on' : ''}" data-act="spl" data-id="${p.id}">${pick.players.length > 1 && pick.players.includes(p.id) ? swatch(i) : ''}${esc(p.name)}</button>`).join('')}</div>`;
    const period = `<div class="seg period">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']].map(([d, l]) => `<button class="${d === pick.days ? 'on' : ''}" data-act="sdays" data-d="${d}">${l}</button>`).join('')}</div>`;
    if (kick()) return `${bar('Stats', '', 1)}<main>${groupBar()}<h3>Players <small>pick several to compare</small></h3>${chips}${period}
      ${K.stats(ps.map((p, i) => ({i, id: p.id, name: esc(p.name)})).filter(s => pick.players.includes(s.id)), since, ps)}</main>${nav('stats')}`;
    const of = (id, m = pick.mode) => db.results.filter(r => r.player_id === id && r.played_at >= since && MODES[r.mode] && (m === 'all' ? !MODES[r.mode].training : r.mode === m)).sort((a, b) => a.played_at < b.played_at ? -1 : 1);
    const series = ps.map((p, i) => ({i, id: p.id, name: esc(p.name), rows: of(p.id)})).filter(s => pick.players.includes(s.id));
    const head = `${bar('Stats', '', 1)}<main>${groupBar()}
      <h3>Players <small>pick several to compare</small></h3>${chips}
      <div class="seg scroll">${['all', ...Object.keys(MODES).filter(m => !MODES[m].hidden)].map(m => `<button class="${m === pick.mode ? 'on' : ''}" data-act="smode" data-mode="${m}">${m === 'all' ? 'All games' : MODES[m].name}</button>`).join('')}</div>
      ${period}`;
    if (series.length > 1) return `${head}${pick.mode === 'x01' ? radar(series) : ''}${compare(pick.mode === 'all' ? '' : pick.mode, series)}${pick.mode === 'cricket' ? byClose(series) : ''}${numCompare(pick.mode, series)}</main>${nav('stats')}`;
    const rows = series[0].rows, all = of(series[0].id, 'all'), streak = all.slice(-5);
    const elo = E.ratings(E.games(db.results)), rating = id => elo.R[id] == null ? '–' : Math.round(elo.R[id]);
    const board = ps.map(p => {
      const r = db.results.filter(x => x.player_id === p.id && x.played_at >= since && MODES[x.mode] && !MODES[x.mode].training), x = r.filter(x => x.mode === 'x01'), a = agg('x01', x);
      return {name: p.name, n: r.length, w: r.filter(x => x.won).length, avg: x.length ? a[3][1] : '–', r: elo.R[p.id]};
    }).filter(b => b.n || b.r != null).sort((a, b) => (b.r ?? 0) - (a.r ?? 0) || b.w / (b.n || 1) - a.w / (a.n || 1));
    return `${head}
      ${tiles(pick.mode === 'all' ? [...agg('', rows), ['Darts thrown', rows.reduce((a, r) => a + r.stats.darts, 0)], ['Rating', rating(series[0].id)],
        ...Object.entries(MODES).filter(([, m]) => !m.training).map(([k, m]) => [m.name, all.filter(r => r.mode === k).length])] : agg(pick.mode, rows))}
      ${rows.length ? `<h3>Form <small>${streak.length === 5 && !streak.some(r => r.won) ? 'five straight defeats — concerning' : 'latest on the right'}</small></h3>${form(rows)}` : ''}${pick.mode === 'all' ? chart(elo.hist[series[0].id] || [], 'games') : ''}
      ${pick.mode === 'all' ? `<h3>House table <small>by rating · Elo from 1000 over all matches</small></h3><table class="res"><tr><th></th><th>P</th><th>W</th><th>Win</th><th>Avg</th><th>Rating</th></tr>
        ${board.map(b => `<tr><td>${esc(b.name)}</td><td>${b.n}</td><td>${b.w}</td><td>${b.n ? Math.round(b.w / b.n * 100) + '%' : '–'}</td><td>${b.avg}</td><td>${b.r == null ? '–' : E.badge(b.r) + Math.round(b.r)}</td></tr>`).join('')}</table>`
        : trend(pick.mode, rows) + (pick.mode === 'x01' ? radar(series) : '') + (CHARTS[pick.mode]?.(rows) || '')}
      </main>${nav('stats')}`;
  },

  feedback(id) {   // my threads, or one thread as a chat with Claude
    const mode = `<h3>Feedback mode <small>long press anywhere to report a bug or an idea</small></h3>${seg([[true, 'On'], [false, 'Off']], !!db.settings.fb, 'fbset')}`;
    const l = fb.list, day = at => new Date(at).toLocaleString('en-GB', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
    if (!l) { loadFb(); return `${bar('Feedback', 'settings')}<main>${mode}<p class="mute">${cloud() ? 'Loading…' : 'Cloud sync is off: switch it on to see your feedback.'}</p></main>${nav('settings')}`; }
    const t = id && l.find(x => x.id === id);
    if (t) {
      localStorage.setItem('madhouse.fbseen', JSON.stringify({...fbSeen(), [t.id]: t.messages.filter(m => m.author === 'claude').length}));
      return `${bar(FBKIND[t.kind] || 'Feedback', 'feedback')}<main><p class="mute">${FBSTATUS[t.status] || t.status}${t.player ? ' · ' + esc(t.player) : ''}</p><div class="chat">
        <p class="me">${esc(t.text)}<small>${day(t.created_at)}</small></p>${t.messages.map(m => `<p class="${m.author === 'user' ? 'me' : 'cl'}">${esc(m.text)}<small>${m.author === 'user' ? '' : 'Claude · '}${day(m.at)}</small></p>`).join('')}</div>
        <form data-form="fbreply" data-id="${t.id}" class="stack"><textarea name="text" rows="3" placeholder="Reply" required></textarea><p class="err"></p><button class="primary">Send</button></form></main>${nav('settings')}`;
    }
    return `${bar('Feedback', 'settings')}<main>${mode}<h3>My feedback</h3>${l.length ? `<ul class="list">${l.map(t => `<li data-act="fbthread" data-id="${t.id}"><span>${esc(t.text.length > 80 ? t.text.slice(0, 80) + '…' : t.text)}<small>${FBKIND[t.kind] || ''} · ${FBSTATUS[t.status] || t.status} · ${day(t.created_at)}</small></span>${unread(t) > 0 ? `<em class="tag">${unread(t)} new</em>` : ''}${ICON.next}</li>`).join('')}</ul>`
      : '<p class="mute">Nothing sent yet. Switch on Feedback mode, then long press anywhere in the app.</p>'}</main>${nav('settings')}`;
  },

  // The Settings menu; each line opens its own page.
  settings(page) {
    const n = inbox().length, a = db.account;
    if (SETPAGE[page]) return `${bar(cap(page), 'settings')}<main>${SETPAGE[page]()}</main>${nav('settings')}`;
    const row = (v, icon, title, text, tag = '') => `<li data-act="go2" data-v="${v}"><i>${icon}</i><span>${title}<small>${text}</small></span>${tag && `<em class="tag">${tag}</em>`}${ICON.next}</li>`;
    return `${bar('Settings')}<main><ul class="list menu">
    ${row('settings,inbox', ICON.inbox, 'Inbox', n ? 'Requests, new builds and replies' : 'Nothing new', n ? `${n} new` : '')}
    ${row('account', ICON.players, 'Account', a ? `${esc(a.name)} · ${plural(a.profiles.length, 'profile')}` : 'Not signed in')}
    ${row('help', ICON.quiz, 'How it works', 'Account, groups and guests in pictures')}
    ${row('settings,general', ICON.settings, 'General', 'Design, cloud sync')}
    ${row('settings,darts', dicon(), 'Darts', 'Game screen, quick buttons, voice, vibration')}
    ${row('settings,kicker', ICON.kicker, 'Kicker', 'Positions, goals to win')}
    ${row('feedback', ICON.chat, 'Feedback', 'Report a bug or an idea, read the replies')}</ul>
    <p class="mute about">Madhouse ${BUILD}${SITE ? ` · <a href="${SITE}privacy.html" target="_blank">Privacy policy</a>` : ''}</p>
    <p class="mute about"><small>Dart icon from <a href="https://game-icons.net" target="_blank">game-icons.net</a> (CC BY 3.0)</small></p>
    </main>${nav('settings')}`;
  },
};

let shown = '';   // the view on screen: redrawing the same one keeps its scroll position
function render() {
  document.documentElement.dataset.theme = db.settings.theme;
  const key = view.join(), top = key === shown ? $('main')?.scrollTop : 0;
  app.innerHTML = VIEWS[view[0]](...view.slice(1));
  shown = key;
  if (top && $('main')) $('main').scrollTop = top;
  const on = view[0] === 'game';   // keep the screen awake while a game is on
  if (native) native('KeepAwake', on ? 'keepAwake' : 'allowSleep');
  else if (on && !lock) navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {});
  else if (!on && lock) { lock.release(); lock = null; }
}

// ---------- game flow
// A short buzz on every dart entered (Settings → Darts → Vibration): the native Haptics plugin in the app, the Vibration API in a browser.
const BUZZ = {light: ['LIGHT', 15], medium: ['MEDIUM', 30], strong: ['HEAVY', 50]};
const buzz = (b = BUZZ[db.settings.haptic]) => b && (native ? window.Capacitor.nativePromise('Haptics', 'impact', {style: b[0]}).catch(() => navigator.vibrate?.(b[1])) : navigator.vibrate?.(b[1]));
function throwDarts(ds) {
  const g = db.game;
  buzz();
  let s = replay(g);
  const out = [];   // the players eliminated by these darts, called at once
  for (const d of ds) { const was = s.ps.map(p => p.st.deaths); g.darts.push(d); s = replay(g); s.ps.forEach((p, i) => p.st.deaths > was[i] && out.push(p)); if (s.ev) break; }
  mult = 1; save('game');
  render();   // first, so the board is right whatever the voice does
  if (s.ev) { announce(s, out); eggs(s); } else if (out.length) eliminated(out);
}

function eggs(s) {
  const e = s.ev, p = s.ps[e.pi], t = p.st.turns || [];
  if (e.total === 180) flash('180');
  if (e.shanghai) flash('Shanghai', 'long');
  else if (e.tie) flash('Play-off', 'long');
  if (s.mode !== 'x01' || s.over) return;
  if (t.length >= 3 && t.slice(-3).every(x => x === 26)) toast(`${p.name}: three breakfasts in a row. Full English.`);
  if (p.left === 2 && s.cfg.out === 'double' && !e.bust) toast(`${p.name} needs double 1. Welcome to the madhouse.`);
  const n = Math.floor(e.dry / 9);
  if (n > Math.floor(e.dry0 / 9)) {
    modal(`<h2>${e.dry} darts at a double</h2><p>${esc(p.name)}, ${n > 1 ? 'this is getting hard to watch. The board has done nothing to deserve this.' : 'the double is the thin bit on the outside. Maybe stop here, or get some practice in?'}</p>`,
      [['Keep suffering'], ['Doubles training', () => begin('doubles', {...MODES.doubles.defaults, set: 'all'}, [{id: p.id, name: p.name}])], ['Abandon game', () => { db.game = null; save('game'); go('home'); }, 'danger']]);
  }
}

function begin(mode, cfg, players, run = {}) {
  db.game = {...run, id: uuid(), mode, cfg: MODES[mode].prepare?.(cfg, players.length) ?? cfg, players, darts: [], at: new Date().toISOString()};
  save('game'); mult = 1; go('game');
  const h = new Date().getHours();
  if (run.warm?.length) return;
  if (h >= 23 || h < 5) toast('Last orders were a while ago. Haven\'t you got homes to go to?');
  else if (players.some(p => /^(phil|luke|barney|mvg)/i.test(p.name))) toast('Big name on the oche tonight. No pressure.');
}

function addPlayer(p) {
  const i = db.players.findIndex(x => x.id === p.id);
  i >= 0 ? db.players[i] = p : db.players.push(p);
  save('players');
}
const taken = name => db.players.some(p => p.name.toLowerCase() === name.toLowerCase());
// Pop-up with a form; errors show inside it and it only closes once the action worked.
function sheet(form, title, body, go, cls = 'primary') {
  dlg.onclose = dlg.oncancel = null;
  dlg.innerHTML = `<form data-form="${form}"><h2>${title}</h2>${body}<p class="err"></p><div class="row"><button type="button" data-act="closedlg">Cancel</button><button class="${cls}">${go}</button></div></form>`;
  dlg.open || dlg.showModal();
}
const bg = p => p.then(render).catch(e => toast(e.message));

const ACT = {
  go(d) { go(d.v); if (d.v === 'players') freshen(); },
  setup: d => go('setup', d.mode),
  pick(d) { const s = db.setup.sel, i = s.indexOf(d.id); i >= 0 ? s.splice(i, 1) : s.push(d.id); save('setup'); render(); },
  move(d) { const s = db.setup.sel, i = +d.i, j = i + +d.d; [s[i], s[j]] = [s[j], s[i]]; save('setup'); render(); },
  addp() {
    picked = [...db.setup.sel];
    modal(`<h2>Players</h2><div class="picks">${db.players.map(p => `<button type="button" class="${picked.includes(p.id) ? 'on' : ''}" data-act="tick" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>`,
      [['OK', () => { db.setup.sel = picked; save('setup'); render(); }, 'primary wide'], ['Cancel', null, 'ghost wide']]);
  },
  tick(d, el) { picked = picked.includes(d.id) ? picked.filter(id => id !== d.id) : [...picked, d.id]; el.classList.toggle('on'); },   // new ones join at the end, taken over with OK
  newp: () => sheet('create', 'Create player', `<input name="name" placeholder="Name" maxlength="16" required>
    <div class="kind"><label><input type="radio" name="kind" value="cloud" ${cloud() && db.account ? 'checked' : 'disabled'}>Cloud profile</label><label><input type="radio" name="kind" value="local" ${cloud() && db.account ? '' : 'checked'}>This device only</label></div>
    <small class="cloudy">Stats are saved online and belong to your account.</small>${db.account || !cloud() ? '' : '<small>Cloud profiles need an <a data-act="acnew">account</a>. By invitation only.</small>'}
    <small class="localy">Stats stay on this device and are gone if the app is removed.</small>`, 'Create'),
  loadp: () => sheet('load', 'Load player', `<p>Bring a cloud profile onto this device.</p><input name="name" placeholder="Name" maxlength="16" required>
    <input name="pass" type="password" placeholder="Password" autocomplete="off" required>
    <a class="quiet" data-act="importp">Load a group</a>`, 'Load'),
  importp: () => sheet('import', 'Load a group', `<p>Load several cloud profiles at once: one per line, name and password separated by a comma.</p>
    <textarea name="list" rows="8" placeholder="Name,Password" autocomplete="off" spellcheck="false" required></textarea>
    <a class="quiet" data-act="loadp">Load a single player</a>`, 'Load'),
  updx() { U.close(); render(); },
  update() {
    const u = U.offer();
    modal(`<h2>Build ${u.build} available</h2>${u.notes.length ? `<ul class="news">${u.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<p>Download, open the file, tap Install. Players and stats stay.</p>`,
      [['Download', () => window.open(U.APK, '_system'), 'primary wide'], ['View release on GitHub', () => window.open(U.page(u.build), '_system'), 'wide'], ['Later', () => { U.close(); render(); }, 'ghost wide']]);
  },
  closedlg: () => dlg.close(),
  go2(d) { go(...d.v.split(',')); if (d.v === 'settings,inbox') lookUp(); },
  lookup: () => lookUp(true),
  random() { db.setup.random = !db.setup.random; save('setup'); render(); },
  dset(d) { const c = cfgOf('doubles').custom, n = +d.n; ACT.opt({k: 'custom', v: JSON.stringify(c.includes(n) ? c.filter(x => x !== n) : [...c, n])}); },
  answer(d) { throwDarts([{n: +d.n, m: 1, t: Date.now() - qT}]); },
  field(d) { const c = cfgOf('cricket'), n = +d.n, f = c.fields.includes(n) ? c.fields.filter(x => x !== n) : [...c.fields, n]; ACT.opt({k: 'fields', v: JSON.stringify(f.sort((a, b) => a - b))}); },
  fields(d) { ACT.opt({k: 'fields', v: JSON.stringify(d.v === 'std' ? [15, 16, 17, 18, 19, 20] : shuffle(Array.from({length: 20}, (_, i) => i + 1)).slice(0, 6).sort((a, b) => a - b))}); },
  opt(d) { const m = view[1]; db.setup.cfg[m] = {...db.setup.cfg[m], [d.k]: JSON.parse(d.v)}; save('setup'); render(); },
  start() {
    const st = db.setup, ps = st.sel.map(id => db.players.find(p => p.id === id)).filter(Boolean).map(({id, name}) => ({id, name}));
    if (!ps.length) return;
    const [[m, c], ...chain] = MODES[view[1]].steps?.(cfgOf(view[1])) || [[view[1], cfgOf(view[1])]];
    begin(m, c, st.random ? shuffle(ps) : ps, chain.length ? {chain, warm: []} : {});
  },
  dart(d) { const n = +d.n; throwDarts([{n, m: n ? +d.m || mult : 1}]); },
  combo: d => throwDarts(d.k.split(',').map(n => ({n: +n, m: 1}))),   // the usual visits around 20 and 19: 26 and 29
  mult(d) { mult = mult === +d.m ? 1 : +d.m; render(); },
  undo() { db.game.darts.pop(); mult = 1; save('game'); render(); },
  abort: () => modal('<h2>Quit this game?</h2><p>It will not be saved.</p>', [['Keep playing'], ['Quit game', () => { db.game = null; save('game'); go('home'); }, 'danger']]),
  finish() {
    const g = db.game, s = replay(g), at = new Date().toISOString(), inCloud = s.ps.filter(p => db.players.some(x => x.id === p.id && isCloud(x)));
    const mixed = inCloud.length === 1 && s.ps.length > 1 && inCloud[0].id;   // nobody else is in the cloud: does not count for the cloud's rating, see elo.js
    s.ps.forEach((p, i) => db.results.push({game_id: g.id, player_id: p.id, mode: g.mode, played_at: at, won: i === s.winner, stats: {...p.st, ...(g.mode === 'x01' && {left: p.left}), ...(g.mode === 'atc' && {at: p.target}), ...(g.mode === 'elimination' && {score: p.score}), cfg: g.cfg, vs: s.ps.map(q => q.name), ...(g.warm && {warm: true})}, ...(p.id === mixed && {mixed: true})}));
    const warm = g.warm && [...g.warm, {id: g.id, st: s.ps.map(p => p.st)}];
    save('results');
    if (g.chain?.length) { const [[m, c], ...chain] = g.chain; begin(m, c, g.players, {chain, warm}); toast(`Next up: ${MODES[m].name}`); return sync().catch(() => {}); }
    last = {g, s, warm}; db.game = null; save('game'); go('result');
    if (E.RATED.includes(g.mode) && !g.warm) { const {R, delta} = E.ratings(E.games(db.results)), d = delta.get(g.id) || {}; levelUp(E.ups(Object.fromEntries(Object.keys(d).map(id => [id, R[id] - d[id]])), R, Object.keys(d)), g.players); }
    sync().catch(() => {});
  },
  rematch() { view = ['setup', last.warm ? 'warmup' : last.g.mode]; ACT.start(); },
  voice() { db.settings.voice = !db.settings.voice; save('settings'); render(); },
  caller(d) { db.settings.caller = d.k; save('settings'); render(); },
  kswapset(d) { db.settings.kswap = d.k; save('settings'); render(); },
  fbset(d) { db.settings.fb = d.k === 'true'; save('settings'); render(); if (db.settings.fb) { toast('Long press anywhere to give feedback'); loadFb(); } },
  fbthread: d => go('feedback', d.id),
  fbopen() {
    fbClose();
    sheet('feedback', 'Feedback', `<div class="kind">${Object.entries(FBKIND).map(([k, l], i) => `<label><input type="radio" name="kind" value="${k}" ${i ? '' : 'checked'}>${l}</label>`).join('')}</div>
      <textarea name="text" rows="5" placeholder="What happened, or what would be better?" required></textarea>
      <select name="who">${['', ...db.players.map(p => p.name)].map(n => `<option value="${esc(n)}">${n ? 'From ' + esc(n) : 'Anonymous'}</option>`).join('')}</select>
      <small>Pressed: ${esc(fb.ctx.view)} · ${esc(fb.ctx.el)}</small>`, 'Send');
  },
  dicon(d) { db.settings.dicon = d.k; save('settings'); render(); },
  theme(d) { db.settings.theme = d.k; save('settings'); render(); },
  holdoff(d) { db.settings['hold' + d.m] = 0; save('settings'); render(); },
  holdpick(d) {
    const m = +d.m, ns = [...Array.from({length: 20}, (_, i) => 20 - i), ...(m === 2 ? [25] : [])];
    modal(`<h2>Long press ${['Double', 'Triple'][m - 2]}</h2>`, [...ns.map(n => [n === 25 ? 'Bull' : 'DT'[m - 2] + n, () => { db.settings['hold' + m] = n; save('settings'); render(); }, `n5 ${holdN(m) === n ? 'primary' : ''}`]), [null], ['Cancel', null, 'ghost wide']]);
  },
  throws(d) { db.settings.throws = d.k; save('settings'); render(); },
  layout(d) { db.settings.layout = d.k; save('settings'); render(); },
  haptic(d) { db.settings.haptic = d.k; save('settings'); buzz(); setTimeout(buzz, 220); render(); },   // a double buzz in the chosen strength as a test
  combos(d) { db.settings[d.k] = !db.settings[d.k]; save('settings'); render(); },
  syncset(d) { db.settings.sync = d.k === 'true'; save('settings'); render(); if (cloud()) bg(sync().then(() => toast('Synced'))); },
  sport(d) { db.settings.sport = d.k; save('settings'); render(); },
  kslot(d) {
    const k = K.kcfg(), s = +d.s, set = id => { if (id && k.slots.includes(id)) k.slots[k.slots.indexOf(id)] = k.slots[s]; k.slots[s] = id; k.made = 'manual'; save('setup'); render(); };
    modal(`<h2>${K.TEAM[s >> 1]} · ${K.POS[s & 1]}</h2>`, [...db.players.map(p => [esc(p.name) + (k.slots.includes(p.id) && k.slots[s] !== p.id ? ' <small>swap</small>' : ''), () => set(p.id), k.slots[s] === p.id ? 'on' : '']),
      [null], ['Empty', () => set(null), 'danger half' + (k.slots[s] ? '' : ' off')], ['Empty all', () => { k.slots = [null, null, null, null]; k.made = 'manual'; save('setup'); render(); }, 'danger half' + (k.slots.some(Boolean) ? '' : ' off')],
      [null], ['Cancel', null, 'ghost wide']]);
  },
  kgoal(d) {   // one tap is enough for the usual result: the loser's goals, the other team gets the winning score
    const g = K.state.goals, t = +d.t, n = +d.n, to = K.kcfg().to;
    g[t] = g[t] === n ? null : n;
    if (g[t] != null && g[t] < to && g[1 - t] == null) g[1 - t] = to;
    render();
  },
  kmove(d) { const k = K.kcfg(), s = k.slots; [s[d.a], s[d.b]] = [s[d.b], s[d.a]]; k.made = 'manual'; save('setup'); render(); },   // swap two slots (button or drag and drop)
  kto(d) { K.kcfg().to = +d.n; K.state.goals = K.state.goals.map(g => g > +d.n ? null : g); save('setup'); render(); },
  kswap() { const k = K.kcfg(); k.slots = [...k.slots.slice(2), ...k.slots.slice(0, 2)]; K.state.goals.reverse(); save('setup'); render(); },
  kshuffle(d) {   // teams and positions from whoever is in (2 → 1 v 1, 3 → 2 v 1, 4 → 2 v 2): random, or as close to 50:50 as it gets
    const k = K.kcfg(), ids = shuffle(k.slots.filter(Boolean));
    k.slots = d.k === 'fair' ? K.fair(ids) : [ids[0], ids.length > 2 ? ids[1] : null, ids.length > 2 ? ids[2] : ids[1], ids[3] ?? null];
    k.made = d.k; save('setup'); render();
  },
  klog() {
    const k = K.kcfg(), g = K.state.goals;
    if (!K.ready()) return;
    const rows = K.rows(k.slots, [...g], Object.fromEntries(k.slots.filter(Boolean).map(id => [id, db.players.find(p => p.id === id).name])), {made: k.made || 'manual', to: k.to});
    const before = K.ratings(K.matches(db.results)).R;
    db.results.push(...rows); save('results');
    levelUp(E.ups(before, K.ratings(K.matches(db.results)).R, k.slots.filter(Boolean)), db.players);
    const lost = rows.filter(r => !r.won).map(r => r.stats.names[r.player_id]);
    toast(Math.min(...g) ? `Logged ${g.join(' : ')}` : `${g.join(' : ')}. Under the table, ${lost.join(' and ')}!`);
    K.state.goals = [null, null]; render(); sync().catch(() => {});
  },
  kdel(d) {
    modal(`<h2>Delete this match?</h2><p>${K.describe(d.id)}</p>`, [['Cancel'], ['Delete', () => bg((async () => {
      const rows = db.results.filter(r => r.game_id === d.id), p = rows.filter(r => r.synced).map(r => db.players.find(x => x.id === r.player_id && isCloud(x)))[0];
      if (p) await deleteGame(d.id, p);   // gone on every device at the next sync
      db.results = db.results.filter(r => r.game_id !== d.id); save('results'); toast('Match deleted');
    })()), 'danger']]);
  },
  heat(d) { $('#heat').textContent = d.t; },
  spl(d) { const s = pick.players, i = s.indexOf(d.id); i < 0 ? s.push(d.id) : s.length > 1 && s.splice(i, 1); render(); },
  smode(d) { pick.mode = d.mode; render(); },
  sdays(d) { pick.days = +d.d; render(); },
  pmenu(d) {   // player card: both ratings, the levels, the latest games; a tap on a sport opens its details
    const p = db.players.find(x => x.id === d.id), c = Object.keys(SPORT).map(k => [k, career(p, k)]), last = c.flatMap(x => x[1].games).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 4);
    modal(`<div class="pcard">${cardHead(p)}<div class="two">${c.map(([k, {r, games: g}]) => `<button type="button" data-act="pcareer" data-id="${p.id}" data-k="${k}"><span>${SPORT[k][1]()}${SPORT[k][0]}</span>${r == null ? '<i class="lvl">–</i><b>–</b><small>no rated games yet</small>'
      : `${E.badge(r)}<b>${Math.round(r)}</b>${gauge(r)}<small>${toNext(r)}</small><small>${g.length} game${g.length === 1 ? '' : 's'} · ${Math.round(g.filter(x => x.won).length / g.length * 100)}% won</small>`}</button>`).join('')}</div>
      ${ladder(c.map(x => x[1].r))}${last.length ? `<h3>Last rated games</h3><ul class="played">${played(last)}</ul>` : ''}</div>`, [['Close', null, 'primary wide'], ['Manage profile', () => ACT.pmanage(d), 'ghost wide']]);
  },
  pcareer(d) {   // one sport in detail: rating curve and every rated game
    const p = db.players.find(x => x.id === d.id), {r, hist, games: g} = career(p, d.k);
    modal(`<div class="pcard" data-id="${p.id}">${cardHead(p)}<div class="seg">${Object.keys(SPORT).map(k => `<button type="button" class="${k === d.k ? 'on' : ''}" data-act="pcareer" data-id="${p.id}" data-k="${k}">${SPORT[k][1]()}${SPORT[k][0]}</button>`).join('')}</div>
      ${r == null ? '<p>No rated games yet.</p>' : `<div class="big">${E.badge(r)}<div><b>${Math.round(r)}</b>${gauge(r)}<small>${toNext(r)} · peak ${Math.round(Math.max(...hist))}</small></div></div>${chart(hist, d.k === 'darts' ? 'games' : 'matches')}`}
      ${ladder([r])}${g.length ? `<h3>Rated games <small>${g.length}</small></h3><ul class="played all">${played(g)}</ul>` : ''}</div>`, [['Back', () => ACT.pmenu(d), 'primary wide']]);
  },
  pmanage(d) {
    const own = db.players.find(x => x.id === d.id), by = db.play.groups.flatMap(g => g.players).find(x => x.id === d.id)?.by;
    if (isCloud(own) && !own.mine && !own.token) return modal(`<h2>${esc(own.name)}</h2><p>${own.group ? `${by ? `Managed by ${esc(by)}. ` : ''}This player is here because of a group: ${status(own)}.` : `Plays here as a guest until ${clock(own.guest)}. The results stay with both of you.`}</p>`, [...(own.guest && !own.group ? [['End guest play', () => bg(sync().then(() => A.guestEnd(own.id))), 'wide']] : []), ['Close', null, 'wide']]);
    const p = db.players.find(x => x.id === d.id), n = new Set(db.results.filter(r => r.player_id === p.id).map(r => r.game_id)).size, off = isCloud(p) && !cloud();
    modal(`<h2>${esc(p.name)}</h2><p>${status(p)} · ${n} game${n === 1 ? '' : 's'} played</p><div class="stack">
      ${isCloud(p) ? '' : `<button type="button" data-act="cloudify" data-id="${p.id}" ${cloud() ? '' : 'disabled'}>Save to the cloud</button>`}
      ${p.mine ? `<button type="button" data-act="guest" data-id="${p.id}" ${off ? 'disabled' : ''}>${ICON.phone}Play as a guest elsewhere</button><button type="button" data-act="give" data-id="${p.id}" ${off ? 'disabled' : ''}>${ICON.give}Hand over to someone</button>` : ''}
      ${p.mine ? `<button type="button" data-act="ppass" data-id="${p.id}" ${off ? 'disabled' : ''}>Password for other phones</button>` : ''}
      <button type="button" data-act="resetp" data-id="${p.id}" ${n && !off ? '' : 'disabled'}>Reset statistics</button>
      ${p.group ? '' : `<button type="button" data-act="remove" data-id="${p.id}">Remove from this device</button>`}
      ${isCloud(p) ? `<button type="button" class="danger" data-act="deletep" data-id="${p.id}" ${off ? 'disabled' : ''}>Delete cloud profile</button>` : ''}</div>
      ${off ? '<p class="mute">Cloud sync is off: switch it on to reset a cloud profile.</p>' : ''}`, [['Close']]);
  },
  resetp(d) {
    const p = db.players.find(x => x.id === d.id);
    modal(`<h2>Reset ${esc(p.name)}?</h2><p>Every result and statistic of this player is deleted${isCloud(p) ? ', on all devices' : ''}. This cannot be undone.</p>`, [['Cancel'], ['Reset', () => bg((async () => {
      if (isCloud(p)) await resetCloud(p);
      db.results = db.results.filter(r => r.player_id !== p.id); save('results'); render(); toast('Statistics reset');
    })()), 'danger']]);
  },
  deletep(d) {
    const p = db.players.find(x => x.id === d.id);
    modal(`<h2>Delete ${esc(p.name)}?</h2><p>The cloud profile and every result are deleted for good, on all devices. The name becomes free again.</p>`, [['Cancel'], ['Delete', () => bg((async () => {
      await deleteCloud(p);
      db.players = db.players.filter(x => x !== p); db.results = db.results.filter(r => r.player_id !== p.id); db.setup.sel = db.setup.sel.filter(id => id !== p.id);
      save('players'); save('results'); save('setup'); toast('Profile deleted');
    })()), 'danger']]);
  },
  remove(d) {
    const p = db.players.find(x => x.id === d.id);
    modal(`<h2>Remove ${esc(p.name)}?</h2><p>${p.mine ? 'The cloud profile stays. Load it again in Settings → Account.' : p.token ? 'The cloud profile stays and can be loaded again.' : 'This profile only exists on this device. Its stats will be deleted.'}</p>`, [['Cancel'], ['Remove', () => {
      db.players = db.players.filter(x => x !== p); db.results = db.results.filter(r => r.player_id !== p.id);
      save('players'); save('results'); render();
    }, 'danger']]);
  },
  cloudify(d) {
    const p = db.players.find(x => x.id === d.id);
    if (!db.account) return modal('<h2>Account needed</h2><p>Cloud profiles belong to an account. By invitation only.</p>', [['Create account', () => ACT.acnew(), 'primary wide'], ['Sign in', () => ACT.acin(), 'wide'], ['Cancel', null, 'ghost wide']]);
    modal(`<h2>Save ${esc(p.name)} to the cloud?</h2><p>The profile and its stats are saved online and belong to your account. Please ask ${esc(p.name)} first if that is not you.</p>`, [['Cancel'], ['Save', () => bg((async () => {
      addPlayer(await A.createPlayer(p.id, p.name)); toast('Cloud profile created'); await sync();
    })()), 'primary']]);
  },
  ppass(d) {
    const p = db.players.find(x => x.id === d.id);
    sheet('ppass', 'Password for other phones', `<p>With this password, phones without your account can load ${esc(p.name)} to play. Setting a new one signs out the phones that loaded ${esc(p.name)} with the old one. Phones in a group with ${esc(p.name)} play on.</p><input type="hidden" name="pid" value="${p.id}">
      <input name="pass" type="password" placeholder="New password, 4+ characters" minlength="4" autocomplete="off" required>`, 'Save');
  },

  // ---------- account (Settings → Account)
  acnew: d => sheet('acnew', 'Create account', `<p>One account for all the profiles you manage. By invitation only.</p>
    <input name="name" placeholder="Account name" maxlength="30" autocomplete="username" required>${newPass()}${d?.code ? `<input type="hidden" name="code" value="${esc(d.code)}"><small>The code you scanned is your invitation.</small>` : codeField()}${deviceField()}
    <a class="quiet" data-act="acin">I have an account</a>`, 'Create'),
  acin: () => sheet('acin', 'Sign in', `<input name="name" placeholder="Account name" maxlength="30" autocomplete="username" required>
    <input name="pass" type="password" placeholder="Password" autocomplete="current-password" required>${deviceField()}
    <a class="quiet" data-act="aclost">Forgot the password</a>`, 'Sign in'),
  aclost: () => sheet('aclost', 'Recover account', `<p>Your recovery code sets a new password. All other phones are signed out.</p>
    <input name="name" placeholder="Account name" maxlength="30" required><input name="code" placeholder="Recovery code" maxlength="24" autocomplete="off" autocapitalize="characters" required>${newPass()}${deviceField()}`, 'Recover'),
  pname: () => sheet('pname', 'Name this phone', `<p>Others see this name when you join a group. You see it in the list of your phones.</p>${deviceField()}`, 'Save'),
  acpass: () => sheet('acpass', 'Change password', `<p>All other phones are signed out.</p><input name="old" type="password" placeholder="Current password" autocomplete="current-password" required>${newPass()}`, 'Change'),
  acrec: () => sheet('acrec', 'New recovery code', '<p>The old code stops working.</p><input name="pass" type="password" placeholder="Password" autocomplete="current-password" required>', 'New code'),
  acdel: () => sheet('acdel', 'Delete account?', `<p>Your account and ${db.account.profiles.length ? `<b>all ${db.account.profiles.length} profiles</b> it manages, with every result,` : 'its password'} are deleted for good, on all devices. This cannot be undone.</p>
    <input name="pass" type="password" placeholder="Password" autocomplete="off" required>`, 'Delete', 'danger'),
  acout() {
    const n = db.players.filter(p => p.mine).length, wait = db.results.some(r => !r.synced && db.players.some(p => p.mine && p.id === r.player_id));
    modal(`<h2>Sign out?</h2><p>${n ? `${n} profile${n === 1 ? '' : 's'} leave${n === 1 ? 's' : ''} this phone. Everything stays in the cloud.` : 'Everything stays in the cloud.'}${wait ? ' Some results are not uploaded yet: they are sent first.' : ''}</p>`, [['Cancel'], ['Sign out', () => bg((async () => {
      await sync(); await A.signOut(); go('settings');
    })()), 'danger']]);
  },
  acload(d) { const p = db.account.profiles.find(x => x.id === d.id); addPlayer({id: p.id, name: p.name, mine: true}); render(); bg(sync()); },
  acdev(d) {
    const v = db.account.devices.find(x => x.id === d.id);
    modal(`<h2>Sign out ${esc(v.name)}?</h2><p>Your profiles leave that phone as soon as it is online.</p>`, [['Cancel'], ['Sign out', () => bg(A.removeDevice(v.id)), 'danger']]);
  },
  // New phone: show a QR code on the old one, scan it with the new one, say yes on the old one. Then it may stay signed in or not.
  aclink: () => bg((async () => {
    const code = await A.linkStart(), pic = await qrPic('link', code);
    modal(`<div class="link"><h2>Move to a new phone</h2><p>Scan this with the camera of your <b>new phone</b>. It takes over your account and all your profiles. The code works once, for 10 minutes.</p>${pic}<small>Or type it on the new phone: <b>${code.match(/.{4}/g).join(' ')}</b></small></div>`, [['Close', null, 'wide']]);
    const until = Date.now() + 6e5, open = () => dlg.open && $('.link');
    while (open() && Date.now() < until) {
      await pause(2000);
      if (!open()) return;
      await A.refreshAccount().catch(() => {});
      const v = db.account?.devices.find(x => x.pending);
      if (v && open()) return modal(`<h2>${esc(v.name)}</h2><p>Is this your new phone? It gets your account and can manage all your profiles.</p>`, [['No', () => bg(A.linkAnswer(v.id, false))], ['Allow', () => bg(A.linkAnswer(v.id, true).then(() => A.refreshAccount()).then(() => moved(v.name))), 'primary']]);
    }
    if (open()) dlg.close();
  })()),
  aclinked: d => db.account ? modal(`<h2>Already signed in</h2><p>This phone uses the account ${esc(db.account.name)}. Sign out first to use another one.</p>`, [['OK']])
    : sheet('aclinked', 'Move to this phone', `<p>${d?.code ? 'This phone takes over the account and profiles of your old phone.' : 'On your old phone, tap Settings → Account → Move to a new phone. Scan the QR code with the camera of this phone, or type the code here.'}</p><input name="code" value="${esc(d?.code || '')}" placeholder="Code" maxlength="30" autocomplete="off" autocapitalize="characters" required>${deviceField()}`, 'Continue'),

  // ---------- codes: scanned with the phone's camera (openLink) or typed here
  code: () => sheet('code', 'Use a code', `<p>Scan the QR code on the other phone with your <b>camera app</b>. Or type the code below it here.</p><input name="code" placeholder="Code" maxlength="30" autocomplete="off" autocapitalize="characters" required>
    <a class="quiet" data-act="loadp">Load a player with a password</a>`, 'Continue'),
  // ---------- groups
  grp(d) { grp = d.id; render(); },
  only(d) { only = d.k; render(); },
  mygroup(d) { db.settings.group = d.k; only = undefined; save('settings'); render(); },
  gnew: () => sheet('gnew', 'New group', '<p>Everyone in a group sees its players and their statistics and can play with them. You confirm who joins.</p><input name="name" placeholder="Group name" maxlength="20" autocomplete="off" required>', 'Create'),
  gname: d => sheet('gname', 'Rename group', `<input type="hidden" name="gid" value="${d.id}"><input name="name" value="${esc(db.play.groups.find(g => g.id === d.id).name)}" maxlength="20" autocomplete="off" required>`, 'Save'),
  ginvite: d => bg((async () => {
    const g = db.play.groups.find(x => x.id === d.id), code = await A.groupCode(d.id, !!d.fresh);
    await showCode('group', code, `Invite to ${esc(g.name)}`, 'Scan this with the camera of the other phone. You confirm everyone who joins.', 'Works for 7 days.', [['New code', () => ACT.ginvite({id: d.id, fresh: 1})]]);
    watch(async () => { await A.refreshPlay(); const m = inbox().find(m => m.group === d.id && m.yes === 'gyes'); if (m) modal(`${ask(m)}`, [['Later', null, 'ghost wide']]); return m; });
  })()),
  gyes(d) { dlg.close(); bg(A.groupAccept(d.g, d.id).then(sync)); },
  gno(d) { dlg.close(); bg(A.groupRemove(d.g, [d.id])); },
  // Members write to the admins; an answer comes back into their inbox.
  gnote(d) { const g = db.play.groups.find(x => x.id === d.id); sheet('gnote', `Message to ${g.admins?.length > 1 ? 'the admins' : esc(g.by)}`, `<p>An idea, a question, a request for ${esc(g.name)}. The answer comes to your inbox.</p><input type="hidden" name="gid" value="${g.id}"><textarea name="text" rows="4" maxlength="300" placeholder="Your message" required></textarea>`, 'Send'); },
  nreply(d) { const n = db.play.groups.flatMap(g => g.notes || []).find(n => n.id === d.id); sheet('nreply', `Reply to ${esc(n.name)}`, `<p class="said">${esc(n.text)}</p><input type="hidden" name="nid" value="${n.id}"><textarea name="text" rows="4" maxlength="300" placeholder="Your answer" required></textarea>`, 'Send'); },
  gnews(d) { (db.settings.news ||= {})[d.id] = db.play.groups.find(g => g.id === d.id).news.at(-1).at; save('settings'); go('group', d.id); },
  ndone: d => bg(A.noteClose(d.id)),
  nread(d) { const n = db.play.replies.find(n => n.id === d.id); modal(`<h2>${esc(n.group)}</h2><p>You wrote</p><p class="said">${esc(n.text)}</p><p>${esc(n.by || 'The admin')} answered</p><p class="said">${esc(n.reply)}</p>`, [['Keep'], ['Done', () => bg(A.noteClose(n.id)), 'primary']]); },
  oyes(d) {
    const o = db.play.offers.find(x => x.id === d.id);
    joinSheet({id: o.id, name: o.name, by: o.by});
  },
  ono(d) { (db.settings.notnow ||= []).push(d.id); save('settings'); render(); },
  gcancel: d => bg(A.groupRemove(d.id)),
  gadd: d => joinSheet({id: d.id, name: db.play.groups.find(g => g.id === d.id).name}),
  gmem(d) {
    const g = db.play.groups.find(x => x.id === d.g), p = g.players.find(x => x.id === d.id), here = db.players.some(x => x.id === p.id);
    if (!g.admin && !p.mine) return here && ACT.pmenu(d);
    modal(`<h2>${esc(p.name)}</h2><p>${p.mine ? 'You manage this player.' : p.by ? `Managed by ${esc(p.by)}.` : ''}</p>`, [...(here ? [['Ratings and games', () => ACT.pmenu(d), 'wide']] : []),
      ...(g.owner && !p.mine && p.by && !p.wait ? [[p.adm ? `${esc(p.by)} is no longer an admin` : `Make ${esc(p.by)} an admin`, () => modal(p.adm ? `<h2>Take back the admin rights?</h2><p>${esc(p.by)} stays a member with all players.</p>` : `<h2>Make ${esc(p.by)} an admin?</h2><p>Admins invite, let people in, take players and phones out and get the messages. Only you, the owner, can rename or delete the group and name admins.</p>`, [['Cancel'], [p.adm ? 'Take back' : 'Make admin', () => bg(A.groupDeputy(g.id, p.id, !p.adm)), 'primary']]), 'wide'],
        ['Hand over the group', () => modal(`<h2>Make ${esc(p.by)} the owner?</h2><p>The group then belongs to ${esc(p.by)}. You stay a member with your players, without admin rights.</p>`, [['Cancel'], ['Hand over', () => bg(A.groupAdmin(g.id, p.id)), 'primary']]), 'wide']] : []),
      ...(p.mine || g.owner || !p.adm ? [['Take out of the group', () => ACT.gkick({g: g.id, id: p.id, n: esc(p.name)}), 'danger wide']] : []), ['Close', null, 'ghost wide']]);
  },
  gkick(d) { modal(`<h2>Take out ${d.n}?</h2><p>The group no longer sees this ${db.play.groups.find(g => g.id === d.g).seats?.some(v => v.id === d.id) ? 'phone, and it no longer sees the group' : 'player. Results and rating stay'}.</p>`, [['Cancel'], ['Take out', () => bg(sync().then(() => A.groupRemove(d.g, [d.id])).then(sync)), 'danger']]); },
  gleave(d) { const g = db.play.groups.find(x => x.id === d.id); modal(`<h2>Leave ${esc(g.name)}?</h2><p>Your players leave the group, and its players leave this phone. All results stay saved.</p>`, [['Cancel'], ['Leave', () => bg(sync().then(() => A.groupRemove(d.id)).then(() => { grp = ''; go('players'); return sync(); })), 'danger']]); },
  gdel(d) { const g = db.play.groups.find(x => x.id === d.id); modal(`<h2>Delete ${esc(g.name)}?</h2><p>The group is gone for everyone. Players and results stay with whoever manages them.</p>`, [['Cancel'], ['Delete', () => bg(sync().then(() => A.groupDelete(d.id)).then(() => { grp = ''; go('players'); return sync(); })), 'danger']]); },
  // ---------- hand over a profile, play as a guest
  give: d => bg((async () => {
    const p = db.players.find(x => x.id === d.id), code = await A.giveStart(p.id);
    await showCode('give', code, `Hand over ${esc(p.name)}`, `Let ${esc(p.name)} scan this with the camera. From then on ${esc(p.name)} manages this player with an own account. Rating and statistics stay.`, 'Works once, for 24 hours. You confirm at the end.');
    watch(async () => { await A.refreshPlay(); const m = inbox().find(m => m.yes === 'giveyes' && m.id === p.id); if (m) modal(ask(m), [['Later', null, 'ghost wide']]); return m; });
  })()),
  giveyes(d) { dlg.close(); bg(sync().then(() => A.giveAnswer(d.id, true)).then(() => { toast('Handed over'); return sync(); })); },
  giveno(d) { dlg.close(); bg(A.giveAnswer(d.id, false)); },
  guest: d => bg((async () => {
    const p = db.players.find(x => x.id === d.id), code = await A.guestStart(p.id);
    await showCode('guest', code, 'Play as a guest', `Let the other phone scan this. ${esc(p.name)} can then play there for 24 hours.`, 'That phone sees the name and results. It cannot change the profile. Scan within 10 minutes.');
    watch(() => A.codeInfo(code).then(() => false, e => { if (!/used up/.test(e.message)) return false; dlg.close(); toast(`${p.name} can play on the other phone now`); return true; }));
  })()),
};
let grp = '';   // the group picked in Players
const qrPic = async (kind, code) => { const {default: qr} = await import('./qr.js'), q = qr(0, 'M'); q.addData(`${SITE}open.html#${kind}=${code}`); q.make(); return `<div class="qr">${q.createSvgTag({cellSize: 4, margin: 0, scalable: true})}</div>`; };
// A QR code with its text, the code to type and a button that shares the link.
async function showCode(kind, code, title, text, note, more = []) {
  const pic = await qrPic(kind, code), url = `${SITE}open.html#${kind}=${code}`, again = () => showCode(kind, code, title, text, note, more);
  const send = () => { again(); (navigator.share ? navigator.share({title: 'Madhouse', url}) : navigator.clipboard.writeText(url).then(() => toast('Link copied'))).catch(() => {}); };
  modal(`<div class="link" data-code="${code}"><h2>${title}</h2><p>${text}</p>${pic}<small>${note}<br>Or type it there: <b>${code.match(/.{4}/g).join(' ')}</b></small></div>`, [[navigator.share ? 'Share link' : 'Copy link', send, 'wide'], ...more, ['Close', null, more.length ? '' : 'wide']]);
}
// While the pop-up with this code (or this waiting note) is open: look every 3 seconds, until step returns something.
async function watch(step, until = Date.now() + 6e5) {
  const mark = $('.link')?.dataset.code, open = () => dlg.open && $('dialog .link')?.dataset.code === mark;
  while (open() && Date.now() < until) { await pause(3000); if (open() && await Promise.resolve().then(step).catch(() => false)) return; }
}
// Which of my players join? Players that are only on this phone are saved to the cloud first. The admin's own players are in at once.
function joinSheet({code = '', id = '', name, by = ''}) {
  const has = db.play.groups.find(g => g.id === id || g.name === name && g.by === by)?.players.map(p => p.id) || [], ps = db.players.filter(p => (p.mine || !isCloud(p)) && !has.includes(p.id));
  const tick = (n, v, l, s, on) => `<label class="tick"><span>${l}${s ? `<small>${s}</small>` : ''}</span><input type="checkbox" name="${n}" value="${v}" ${on ? 'checked' : ''}></label>`;
  const who = `<p>Who should be in this group?</p><div class="ticks">${ps.map(p => tick('who', p.id, esc(p.name), p.mine ? '' : 'Will be saved to the cloud', ps.length === 1)).join('')}${by ? tick('only', 1, 'Only play on this phone', 'For a shared phone, no player joins', !ps.length) : ''}</div>
    <small>The group sees the rating and all statistics of these players. You can leave at any time.</small>`;
  sheet('join', by ? `Join ${esc(name)}` : `Add to ${esc(name)}`, `${db.account ? who : `<p>This phone can then play with the group’s players.</p><input type="hidden" name="solo" value="1">`}<input type="hidden" name="code" value="${esc(code)}"><input type="hidden" name="gid" value="${id}"><input type="hidden" name="by" value="${esc(by)}">
    ${by ? `${deviceField()}<label class="field">Message to ${esc(by)}<input name="note" placeholder="e.g. Hello, it’s me, Max" maxlength="120" autocomplete="off"></label>` : ''}`, by ? 'Ask to join' : 'Add');
}
document.addEventListener('change', e => { const f = e.target.closest?.('[data-form=join]'); if (f && e.target.checked) f.querySelectorAll('.ticks input').forEach(x => { if (x !== e.target && (x.name === 'only') !== (e.target.name === 'only')) x.checked = false; }); });
// A code was scanned or typed: ask the cloud what it is, then the right question.
async function useCode(code) {
  const c = await A.codeInfo(code), account = [['Create account', () => { after = code; ACT.acnew({code}); }, 'primary wide'], ['Sign in', () => { after = code; ACT.acin(); }, 'wide']];
  if (c.kind === 'link') return ACT.aclinked({code});
  if (c.kind === 'group') return db.account ? joinSheet({code, name: c.name, by: c.by})
    : modal(`<h2>Join ${esc(c.name)}</h2><p>${esc(c.by)} invites you. With an account your own players join the group. Without one, this phone can only play with the group’s players.</p>`, [...account, ['Only play on this phone', () => joinSheet({code, name: c.name, by: c.by}), 'wide'], ['Cancel', null, 'ghost wide']]);
  if (c.kind === 'give') return modal(`<h2>Take over ${esc(c.name)}?</h2><p><b>${esc(c.name)}</b> · ${plural(c.games, 'game')}</p><p>${esc(c.by || 'Somebody')} hands this player over to you. ${db.account ? `Your account ${esc(db.account.name)} will manage it.` : 'You need an account to manage it. This code is your invitation.'}</p>`,
    db.account ? [['Cancel'], ['Take over', () => bg(A.giveClaim(code).then(() => { (db.account.want ||= []).push(c.id); save('account'); taking(c); })), 'primary']] : [...account, ['Cancel', null, 'ghost wide']]);
  if (db.players.some(p => p.id === c.id && !p.guest)) return modal(`<h2>${esc(c.name)} is here already</h2><p>You can start playing, no code needed.</p>`, [['OK']]);
  modal(`<h2>${esc(c.name)} plays along</h2><p>Guest on this phone for 24 hours.</p><p>Results count for both of you and reach ${esc(c.name)}’s phone by themselves.</p>`, [['Cancel'], [`Add ${esc(c.name)}`, () => bg(A.guestClaim(code).then(() => { go('players'); toast(`${c.name} is here until ${clock(Date.now() + 864e5)} tomorrow`); return sync(); })), 'primary']]);
}
let after = null;   // the code that led to creating an account or signing in: goes on right after
function asked(name, by) {
  if (!db.play.waiting.some(w => w.name === name && w.by === by)) { go('players'); toast(`You are in ${name}`); return sync(); }
  modal(`<div class="link"><h2>Almost there</h2><p><b>${esc(by)}</b> gets a message and lets you in. You can close this: ${esc(name)} then shows up by itself.</p></div>`, [['Close', null, 'wide']]);
  watch(async () => { await A.refreshPlay(); if (db.play.waiting.some(w => w.name === name && w.by === by)) return; dlg.close(); go('players'); toast(db.play.groups.some(g => g.name === name) ? `You are in ${name}` : `${by} said no`); await sync(); render(); return true; });
}
function taking(c) {
  modal(`<div class="link"><h2>Almost there</h2><p><b>${esc(c.by)}</b> has to confirm in the app. You can close this: ${esc(c.name)} then shows up by itself.</p></div>`, [['Close', null, 'wide']]);
  watch(async () => { await A.refreshAccount(); if (!db.account.profiles.some(p => p.id === c.id)) return; dlg.close(); go('players'); toast(`You manage ${c.name} now`); await A.refreshPlay(); await sync(); render(); return true; });
}
// Pictures for "How it works": phones, people and arrows.
const HELP = (() => {
  const man = (x, y, c = '', t = '') => `<g class="${c}"><circle cx="${x}" cy="${y}" r="8"/><path d="M${x - 14} ${y + 28}a14 14 0 0 1 28 0"/></g>${t && `<text x="${x}" y="${y + 44}">${t}</text>`}`;
  const cell = (x, c = '', t = '') => `<rect class="${c}" x="${x}" y="8" width="52" height="82" rx="8"/>${t && `<text x="${x + 26}" y="106">${t}</text>`}`, arrow = (a, b, y = 48) => `<path class="go" d="M${a} ${y}H${b}m-7-6 7 6-7 6"/>`;
  return [
    ['Account', `${man(50, 34, 'me', 'You')}${arrow(84, 128)}${man(170, 34)}${man(214, 34)}${man(258, 34)}<text x="214" y="78">Your players</text>`, 'Your name and password for the players you look after.', 'Settings → Account.', 'New phone? Sign in and everything is back.'],
    ['Group', `<rect x="78" y="6" width="164" height="78" rx="16" class="soft"/>${man(112, 30)}${man(160, 30, 'me')}${man(208, 30)}${arrow(246, 282)}${man(300, 34)}<path class="go" d="M38 48H70m-7-6 7 6-7 6"/>${man(20, 34)}<text x="160" y="104">Friends, office, club</text>`, 'People who play together. Everyone sees the same players and statistics.', 'The admin shows a QR code, you scan it with the camera, the admin says yes.', 'Every phone has all players. Nobody types in names twice.'],
    ['Hand over', `${cell(40, '', 'Dad')}${man(66, 38, 'me')}${arrow(112, 200)}${cell(220, 'me', 'Tim')}${man(246, 38, 'me')}`, 'A player gets into the hands of the real person.', 'Players → tap the name → Manage profile → Hand over to someone.', 'Tim looks after his own player. Rating and games come along.'],
    ['Rating', `${[24, 134, 244].map((x, i) => `${cell(x, '', ['Your phone', 'Tim', 'Jan'][i])}${man(x + 26, 28, 'me')}<text x="${x + 26}" y="80">1034</text>`).join('')}`, 'One number per player for darts and one for kicker. Everyone starts at 1000.', 'Win and it goes up, more so against strong players. Every match in the cloud counts.', 'The same number on every phone, whoever you play with.'],
    ['Guest', `${cell(40, '', 'Tom’s phone')}${man(66, 38, 'me')}${arrow(112, 200)}<rect x="212" y="8" width="72" height="82" rx="8"/><text x="248" y="106">Jan’s phone</text>${man(231, 38)}${man(265, 38, 'me')}<text x="156" y="38">24 h</text>`, 'You play on a friend’s phone with your own player.', 'Players → tap your name → Manage profile → Play as a guest elsewhere. Your friend scans the code.', 'The game counts for both of you. A day later you are gone from that phone.'],
  ];
})();
const moved = name => modal(`<h2>${esc(name)} is ready</h2><p>Your account and profiles are on the new phone. Do you still use this one?</p>`, [['Sign out this phone', () => bg((async () => { await sync(); await A.signOut(); go('settings'); toast('Signed out'); })()), 'primary wide'], ['Keep using both', null, 'ghost wide']]);
const pause = ms => new Promise(r => setTimeout(r, ms));
const newPass = () => '<input name="pass" type="password" placeholder="New password, 8+ characters" minlength="8" autocomplete="new-password" required><input name="pass2" type="password" placeholder="Repeat password" autocomplete="new-password" required>';
const same = f => { if (f.pass.value !== f.pass2.value) throw Error('The two passwords are not the same'); };
// The user names the phone, so that others know whose it is. Asked for before anybody gets to see it.
const deviceField = () => `<label class="field">Name of this phone<input name="device" value="${esc(db.settings.phone || '')}" placeholder="e.g. Max’s phone" minlength="2" maxlength="30" autocomplete="off" required></label>`;
const device = f => { const n = f.device.value.trim(); if (n.length < 2) throw Error('Give this phone a name'); return n; };
const named = n => { db.settings.phone = n; save('settings'); };
const nameless = () => !db.settings.phone && A.known() && cloud();
// The recovery code is shown once. It only closes with the button.
function showRecovery(code, done) {
  const c = code.match(/.{4}/g).join('-');
  modal(`<h2>Your recovery code</h2><p>It is the only way back if you forget your password. Write it down or save it outside this phone. It is not shown again.</p><div class="code">${c}</div>`,
    [['I have saved it', done, 'primary wide'], ['Copy', () => { navigator.clipboard?.writeText(c).then(() => toast('Copied'), () => toast('Please write it down')); showRecovery(code, done); }, 'ghost wide']]);
  dlg.oncancel = e => e.preventDefault();
}
// A QR code opens docs/open.html, whose button opens madhouse://<kind>/<code>.
function openLink(url) { const [, kind, code] = /^madhouse:\/\/(link|group|give|guest)\/([A-Z0-9]{20})$/.exec(url || '') || []; if (code) kind === 'link' ? ACT.aclinked({code}) : bg(useCode(code)); }

// After any sign-in: load the results, show the account. A form may return a function: it runs once the pop-up is closed.
const signedIn = a => () => { const code = after, next = code && (() => bg(useCode(code))); after = null; go('account'); a.recovery ? showRecovery(a.recovery, next) : (toast(`Signed in as ${a.name}`), next?.()); A.refreshPlay().then(sync).then(() => dlg.open || render()).catch(e => toast(e.message)); };
const FORMS = {
  async feedback(f) { await sendFeedback(f.who.value || null, f.kind.value, f.text.value, fb.ctx); toast('Thanks! Feedback sent'); fb.list = null; loadFb(); },
  async fbreply(f) { await replyFeedback(f.dataset.id, f.text.value); fb.list = await myFeedback(); },
  async create(f) {
    const name = f.name.value.trim(), online = f.kind.value === 'cloud';
    if (taken(name)) throw Error('Name already on this device');
    addPlayer(online ? await A.createPlayer(uuid(), name) : {id: uuid(), name});
  },
  async code(f) { const c = f.code.value; await A.codeInfo(c); return () => bg(useCode(c)); },
  async gnew(f) { const n = f.name.value.trim(); await A.groupCreate(n); const g = db.play.groups.find(g => g.admin && g.name === n); grp = g.id; return () => go('group', g.id); },
  async gnote(f) { await A.groupNote(f.gid.value, f.text.value); toast('Message sent'); },
  async nreply(f) { await A.noteClose(f.nid.value, f.text.value); toast('Answer sent'); },
  async gname(f) { await A.groupRename(f.gid.value, f.name.value); },
  async join(f) {
    const ids = [...f.querySelectorAll('[name=who]:checked')].map(x => x.value), name = f.querySelector('h2').textContent.replace(/^(Join|Add to) /, '');
    if (!ids.length && !f.only?.checked && !f.solo) throw Error('Pick at least one');
    for (const p of db.players.filter(p => ids.includes(p.id) && !isCloud(p))) await A.createPlayer(p.id, p.name).then(addPlayer, e => { throw Error(`${p.name}: ${e.message}`); });
    await A.groupJoin({code: f.code.value || null, id: f.gid.value || null, players: ids, ...(f.by.value && {device: device(f), note: f.note.value})}); if (f.by.value) named(device(f)); sync().catch(() => {});
    if (f.by.value) return () => asked(name, f.by.value);
    toast('Done');
  },
  async ppass(f) { await A.playerPassword(f.pid.value, f.pass.value); toast('Password saved'); },
  async acnew(f) { same(f); const a = await A.registerAccount(f.name.value, f.pass.value, f.code.value, device(f)); named(device(f)); return signedIn(a); },
  async acin(f) { const a = await A.loginAccount(f.name.value, f.pass.value, device(f)); named(device(f)); return signedIn(a); },
  async aclost(f) { same(f); const a = await A.recoverAccount(f.name.value, f.code.value, f.pass.value, device(f)); named(device(f)); return signedIn(a); },
  async acpass(f) { same(f); await A.changePassword(f.old.value, f.pass.value); toast('Password changed'); },
  async acrec(f) { const c = await A.newRecovery(f.pass.value); return () => showRecovery(c); },
  async acdel(f) { await A.deleteAccount(f.pass.value); view = ['settings']; toast('Account deleted'); },
  async pname(f) { const n = device(f); await A.renamePhone(n); named(n); toast('Name saved'); },
  async aclinked(f) {
    const a = await A.linkClaim(f.code.value, device(f)); named(device(f));
    return async () => {
      modal(`<div class="link"><h2>Almost there</h2><p>Tap <b>Allow</b> on your old phone. Then the account <b>${esc(a.name)}</b> is on this phone.</p></div>`, [['Cancel']]);
      for (const until = Date.now() + 6e5; Date.now() < until;) {
        await pause(2000);
        if (!dlg.open || !$('.link')) return;
        try { await A.linkWait(a); } catch (e) {
          if (/signed out/.test(e.message)) { dlg.close(); return toast('The old phone said no'); }
          continue;   // still waiting, or no connection for a moment
        }
        dlg.close(); return signedIn(a)();
      }
      dlg.close(); toast('That took too long. Please show a new code');
    };
  },
  async import(f) {   // loads existing profiles only: a typo must never create a new one
    const rows = f.list.value.split('\n').map(l => l.split(/[,;\t]/).map(x => x.trim())).filter(r => r[0]), missing = [];
    let n = 0;
    for (const [name, pass = ''] of rows) {
      if (taken(name)) { n++; continue; }
      try { addPlayer(await login(name, pass)); n++; }
      catch (e) { if (!/Wrong name/.test(e.message)) throw e; missing.push(name); }
    }
    render(); sync().then(render).catch(() => {});
    if (missing.length) throw Error(`${n} loaded. Not found or wrong password: ${missing.join(', ')}`);
    toast(`${n} player${n === 1 ? '' : 's'} loaded`);
  },
  async load(f) {
    const name = f.name.value.trim();
    addPlayer(await login(name, f.pass.value)); await sync(); toast(`${name} loaded`);
  },
};

// ---------- feedback: with Feedback mode on, a long press anywhere offers "Give feedback"; the form keeps where it was pressed.
const FBKIND = {bug: 'Bug', idea: 'Idea', other: 'Other'}, FBSTATUS = {new: 'Sent', question: 'Question for you', planned: 'Planned', done: 'Done', declined: 'Not planned'};
const fb = {list: null, pop: null, ctx: null};
const fbSeen = () => JSON.parse(localStorage.getItem('madhouse.fbseen') || '{}');
const unread = t => t.messages.filter(m => m.author === 'claude').length - (fbSeen()[t.id] || 0);
const fbNew = () => (fb.list || []).reduce((a, t) => a + Math.max(0, unread(t)), 0);
const loadFb = () => cloud() && myFeedback().then(l => { fb.list = l; render(); }).catch(e => { fb.list = []; toast(e.message); });
function where(el) {   // a readable name for what was pressed
  const a = el.closest?.('[data-act]'), txt = x => (x?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), t = txt(a || el);
  return (a ? a.dataset.act + Object.entries(a.dataset).filter(([k]) => k !== 'act').map(([k, v]) => ` ${k}=${v}`).join('') : el.tagName?.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '')) + (t ? ` "${t}"` : '');
}
const fbClose = () => { fb.pop?.remove(); fb.pop = null; };
function fbPop(x, y, el) {
  fb.ctx = {view: view.join('/'), sport: db.settings.sport || 'darts', el: where(el), x: Math.round(x), y: Math.round(y), w: innerWidth, h: innerHeight, build: BUILD, ...(view[0] === 'game' && db.game && {mode: db.game.mode})};
  fbClose();
  fb.pop = Object.assign(document.createElement('div'), {className: 'fbpop', innerHTML: `<button data-act="fbopen" style="left:${Math.min(x, innerWidth - 180)}px;top:${Math.max(8, y - 64)}px">${ICON.chat}Give feedback</button>`});
  document.body.append(fb.pop);
}
let fbt = 0, fbAt = null;

// Long press on Double or Triple throws that field at once (Settings → Darts → Long press; default T20 only, D off).
const holdN = m => db.settings['hold' + m] ?? (m === 3 ? 20 : 0);
const holdName = m => holdN(m) === 25 ? 'Bull' : 'DT'[m - 2] + holdN(m);
// Long press on Miss: the rest of the visit is missed too.
let hold = 0, held = false;
document.addEventListener('pointerdown', e => {
  held = false; clearTimeout(hold); clearTimeout(fbt); kdrag('pointerdown', e);
  if (db.settings.fb && !e.target.closest?.('.miss, dialog, input, textarea, select, .fbpop') && !(K.dnd() && e.target.closest?.('.slot.set'))) {
    const {clientX: x, clientY: y, target} = e; fbAt = [x, y];
    fbt = setTimeout(() => { held = true; fbPop(x, y, target); }, 700);
  }
  const md = e.target.closest?.('.pad [data-act=mult]'), m = md && +md.dataset.m, n = m && holdN(m);
  if (n && $(`.pad [data-act=dart][data-n="${n}"]:not(:disabled)`)) hold = setTimeout(() => { held = true; mult = 1; throwDarts([{n, m}]); }, 450);
  if (e.target.closest?.('.miss')) hold = setTimeout(() => { held = true; throwDarts(Array.from({length: 3 - replay(db.game).turn.length}, () => ({n: 0, m: 1}))); }, 450);
});
for (const ev of ['pointerup', 'pointercancel', 'pointermove']) document.addEventListener(ev, e => { (ev !== 'pointermove' || !e.target.closest?.('.miss, .pad [data-act=mult]')) && clearTimeout(hold); if (ev !== 'pointermove' || Math.hypot(e.clientX - fbAt?.[0], e.clientY - fbAt?.[1]) > 10) clearTimeout(fbt); kdrag(ev, e); });
// Kicker: drag a name onto another slot to swap the two (also across teams).
let drag = null;
const under = e => document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains('slot') && x !== drag.el);
function kdrag(ev, e) {
  if (ev === 'pointerdown') { const el = K.dnd() && e.target.closest?.('.slot.set'); drag = el && {el, x: e.clientX, y: e.clientY}; return; }
  if (!drag) return;
  if (ev === 'pointermove') {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on && Math.hypot(dx, dy) < 10) return;
    drag.on = true; drag.el.classList.add('drag'); drag.el.style.translate = `${dx}px ${dy}px`;
    const t = under(e); document.querySelectorAll('.slot').forEach(x => x.classList.toggle('over', x === t));
    return;
  }
  if (drag.on) { held = true; const t = ev === 'pointerup' && under(e); t ? ACT.kmove({a: drag.el.dataset.s, b: t.dataset.s}) : render(); }   // held: the click after the drop is swallowed
  drag = null;
}
document.addEventListener('contextmenu', e => (db.settings.fb || e.target.closest?.('.miss, .pad [data-act=mult]')) && e.preventDefault());
// Back: Android's back gesture (swipe in from the edge) or button closes an open popup first, then goes one view back, and leaves the app from the menu.
// In a browser a swipe from the left edge to the right closes popups the same way.
function back(popupsOnly) {
  const sub = $('dialog[open] .pcard[data-id]');   // details of a player card: back to the card
  if (sub) return ACT.pmenu(sub.dataset);
  if (dlg.open) return dlg.oncancel || dlg.close();   // oncancel: only its button closes it
  if (fb.pop) return fbClose();
  if (popupsOnly) return;
  const up = $('.bar [data-act=go]');
  if (up) return ACT.go(up.dataset);
  if (view[0] !== 'home') return go('home');
  window.Capacitor?.nativeCallback?.('App', 'exitApp', {});
}
document.addEventListener('backbutton', () => back());
let edge = null;
document.addEventListener('touchstart', e => { const t = e.touches[0]; edge = t.clientX < 30 ? [t.clientX, t.clientY] : null; }, {passive: true});
document.addEventListener('touchend', e => { const t = e.changedTouches[0]; if (edge && t.clientX - edge[0] > 80 && Math.abs(t.clientY - edge[1]) < 60) back(true); edge = null; }, {passive: true});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (held) return held = false;   // the click that ends a long press
  if (fb.pop && !e.target.closest('.fbpop')) fbClose();
  if (el && !el.disabled) ACT[el.dataset.act](el.dataset, el);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]');
  if (!f) return;
  e.preventDefault();
  const err = f.querySelector('.err');
  err.textContent = '';
  Promise.resolve().then(() => FORMS[f.dataset.form](f)).then(next => { dlg.close(); render(); typeof next === 'function' && next(); }).catch(x => err.textContent = x.message);
});

if (!native) navigator.serviceWorker?.register('sw.js');
document.addEventListener('toggle', e => { if (e.target.id === 'adv') adv = e.target.open; }, true);
// A build that is too old for the database gets a blocking notice; a newer one in the store gets a hint.
const checkVersion = () => cloud() && appInfo().then(a => {
  if (!a) return;
  if (BUILD < a.min_build) { modal(`<h2>Update needed</h2><p>${esc(a.message || 'This version of Madhouse is too old. Please update it.')}</p>`, [['Update', () => { window.open(CHANNEL === 'play' ? STORE : U.APK, '_system'); checkVersion(); }, 'primary']]); dlg.oncancel = e => e.preventDefault(); }
  else if (CHANNEL === 'play' && BUILD < a.latest_build) toast('A new version is waiting in the Play Store');
}).catch(() => {});

const checkUpdate = () => U.check().then(yes => yes && $('nav') && !dlg.open && render()).catch(() => {});
// The inbox asks at once: quietly when it opens, with an answer after a tap on "Check for updates".
const lookUp = say => { freshen(); return U.check(true).then(yes => { if (view.join() === 'settings,inbox' && !dlg.open) render(); say && toast(yes ? `Build ${U.offer().build} is available` : `Build ${BUILD} is the latest`); })
  .catch(() => say && toast('Could not check. Please try again later')); };
// Groups, requests and who manages what: asked for again when the app comes back to the front and when the inbox or the players open.
let asked4 = Date.now();
function freshen() {
  if (Date.now() - asked4 < 1e4 || !cloud()) return;
  asked4 = Date.now();
  A.refreshAccount().catch(() => {}).then(A.refreshPlay).then(sync).then(() => ['stats', 'players', 'group', 'account', 'settings'].includes(view[0]) && !dlg.open && render()).catch(() => {});
}
document.addEventListener('visibilitychange', () => document.hidden || (checkUpdate(), freshen()));

render();
checkVersion();
checkUpdate();
A.refreshAccount().catch(() => {}).then(A.refreshPlay).catch(() => {}).then(sync).then(() => ['home', 'stats', 'players', 'group', 'account', 'settings'].includes(view[0]) && !dlg.open && render()).then(() => {
  if (nameless() && !db.settings.phoneAsked && !dlg.open && $('nav')) { db.settings.phoneAsked = true; save('settings'); ACT.pname(); }   // once by itself, after that the inbox reminds
}).catch(() => {});
// Opened by a QR code: at the start, or while the app is running.
if (native) { native('App', 'getLaunchUrl').then(r => openLink(r?.url)); window.Capacitor.addListener?.('App', 'appUrlOpen', r => openLink(r?.url)); }
if (db.settings.fb) loadFb();
