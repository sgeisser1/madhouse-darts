// The caller: recorded clips of a darts referee, with the device's speech engine as fallback.
import {db} from './store.js';
import {moment, facts, required, sting, standing} from './moment.js';
import {named} from './names.js';
import {splice, hush} from './splice.js';

// Inside the Android app the WebView has no speech synthesis, so native plugins are called through the Capacitor bridge.
export const native = window.Capacitor?.isNativePlatform?.() ? (plugin, method, opts) => window.Capacitor.nativePromise(plugin, method, opts).catch(() => {}) : null;
const synth = window.speechSynthesis;
let voice;
function pickVoice() {
  const v = synth.getVoices(), gb = v.filter(x => /en[-_]GB/i.test(x.lang));
  voice = gb.find(x => /male|daniel|george|arthur|oliver/i.test(x.name) && !/female/i.test(x.name)) || gb[0] || v.find(x => /^en/i.test(x.lang));
}
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

// mood: -1 (crushed) … 1 (ecstatic)
export function say(text, mood = 0) {
  if (!db.settings.voice) return;
  const pitch = 1 + mood * .5, rate = mood < 0 ? 1 + mood * .25 : 1 + mood * .12;
  if (native) return native('TextToSpeech', 'stop').then(() => native('TextToSpeech', 'speak', {text, lang: 'en-GB', rate, pitch}));
  if (!synth) return;
  const u = Object.assign(new SpeechSynthesisUtterance(text), {lang: 'en-GB', rate, pitch});
  if (voice) u.voice = voice;
  synth.cancel(); synth.speak(u);
}

// Recorded clips, two voices: the caller (voice/) and the narrator (voice/narrator/), picked in Settings.
// index.json maps each key ("0" … "180", "gameshot", "r0" … remark pools) to its number of takes: <key>.mp3, <key>-2.mp3 …
// A key the narrator lacks uses the caller's clip; a key nobody has falls back to the device's speech engine.
const packs = {caller: {dir: '', clips: {}}, narrator: {dir: 'narrator/', clips: {}}};
let audio;
for (const p of Object.values(packs)) fetch(`voice/${p.dir}index.json`).then(r => r.json()).then(l => p.clips = Array.isArray(l) ? Object.fromEntries(l.map(k => [k, 1])) : l).catch(() => {});
const pack = k => db.settings.caller === 'narrator' && packs.narrator.clips[k] ? packs.narrator : packs.caller;
const has = k => k.startsWith('blob:') || k[0] !== '_' && !!pack(k).clips[k];
const own = k => !!(packs[db.settings.caller] || packs.caller).clips[k];   // without borrowing from the other voice
// What was said lately stays out for a while, also after a restart: no line comes back before most of its pool was heard.
let fact = {}, heard = {};
try { heard = JSON.parse(localStorage.getItem('madhouse.heard')) || {}; } catch {}
function take(k) {   // a random take that is true right now (_if); one that hits the nail on the head counts three times, "rare" ones (throat clearing) only 20 % of the time. Nothing fits: null
  if (k.startsWith('blob:')) return k;   // a clip with a name
  const p = pack(k), id = p.dir + k, rare = p.clips._rare?.[k] || [], when = p.clips._if?.[k] || {}, was = heard[id] ||= [];
  const fit = Array.from({length: p.clips[k]}, (_, i) => i + 1).filter(i => !when[i] || fact[when[i]]), keep = Math.floor(fit.length * .6) || +(fit.length > 1);
  if (!fit.length) return null;
  const old = was.filter(i => fit.includes(i)).slice(-keep), free = fit.filter(i => !keep || !old.includes(i));
  const [few, most] = [free.filter(i => rare.includes(i)), free.filter(i => !rare.includes(i))], from = (few.length && (!most.length || Math.random() < .2) ? few : most).flatMap(i => when[i] ? [i, i, i] : [i]);
  const i = from[Math.floor(Math.random() * from.length)];
  heard[id] = [...was.filter(x => x !== i), i];
  try { localStorage.setItem('madhouse.heard', JSON.stringify(heard)); } catch {}
  return p.dir + (i > 1 ? `${k}-${i}` : k);
}
const src = f => f.startsWith('blob:') ? f : `voice/${f}.mp3`;
function play(files, fallback, remark) {   // one clip, or several as one sentence (splice.js); remark: index of the first remark
  if (!db.settings.voice) return;
  if (typeof Audio === 'undefined') return fallback?.();
  audio?.pause(); hush();
  files = [files].flat();
  if (files.length > 1 && typeof AudioContext !== 'undefined') return void splice(files.map(src), remark).catch(() => queue(files, fallback));
  queue(files, fallback);
}
function queue([file, ...rest], fallback) {   // the plain way, one after the other
  const a = audio = new Audio(src(file));
  if (rest.length) a.onended = () => audio === a && queue(rest);
  a.play().catch(() => fallback?.());
}
// Remarks: a line without numbers after the score. The moment in the game comes first (moment.js: set up, missed, madhouse …), then the
// band of the score. Kept short and rare: likely where it is deserved, otherwise now and then an anecdote (rfun). After a remark the
// next three calls stay plain, except for the rare moments (chance from .8). The narrator talks a bit more than the caller.
const BANDS = [0, 19, 39, 59, 79, 99, 139, 179, 180], low = {};
// 1.25: always, also for the caller (see the .8 in remark())
const CHANCE = {rwin: .8, rcomeback: 1, rclose: .9, rthrash: .9, rmadwin: 1, rfish: 1, rfinish: .9, rmad: .8, rstillmad: .4, rbust: .5, rmissed: .35, rdrought: .5, rsetup: .35, rslump: .7, rwake: .9, left4: .7, left32: .4, left40: .4, left50: .4, left170: .8, leftbogey: .5, rnotin: .35, rkill: .8, rrevenge: 1, rclosed: .35, rdealt: .5, rflood: 1.25, rdenied: 1.25, rsilent: .8, rshanghai: 1, rstuck: .6, rflying: .4};
const WIN = ['rcomeback', 'rclose', 'rthrash', 'rmadwin', 'rfish', 'rfinish'];
const NAMED = {r0: 'bad', r1: 'bad', rslump: 'bad', r6: 'good', r7: 'good', r8: 'good', rbust: 'bust'};   // here the player's name can come before the remark
let quiet = 0;
function remark(pool, eq, pi) {   // pool null: this visit needs no comment
  let bad = 0;
  if (pi != null && pool === undefined) { bad = low[pi] || 0; low[pi] = eq < 20 ? bad + 1 : 0; }
  if (pool === undefined) pool = eq >= 100 && bad >= 2 && has('rwake') ? 'rwake' : low[pi] >= 3 && has('rslump') ? 'rslump' : undefined;
  if (['rflood', 'rdenied'].includes(pool) && !has(pool)) pool = 'rdealt';
  if (pool && !has(pool)) pool = WIN.includes(pool) ? 'rwin' : null;
  const chance = pool ? CHANCE[pool] : pool === null ? 0 : eq === 180 ? .9 : low[pi] >= 3 ? .7 : eq >= 140 ? .5 : eq >= 100 ? .3 : eq === 0 ? .35 : eq < 20 ? .25 : .1;
  if (quiet > 0 && chance < .8) { quiet--; return []; }
  if (Math.random() >= chance * (db.settings.caller === 'narrator' ? 1 : .8)) return [];
  const k = pool || (eq >= 20 && eq < 100 && has('rfun') && Math.random() < .4 ? 'rfun' : 'r' + BANDS.findIndex(m => eq <= m));
  if (!has(k)) return [];
  fact.three = low[pi] === 3;
  const line = take(k), who = Math.random() < .4 && named(fact.id, NAMED[k]);
  if (!line) return [];
  quiet = 3; if (low[pi] >= 3) low[pi] = 0;
  return who ? [who, line] : [line];
}
// "You require 40": the caller tells the next player, unless there was a remark. The same number again only now and then.
let need = [], told = {};
function after(said) {
  const [n, id] = need;
  if (said.length || !n || !own('req' + n) || told[id] === n && Math.random() > .35) return said;
  told[id] = n;
  const you = Math.random() < .6 && named(id, 'you');   // "Max … you require 40"
  return [...(you ? [you] : []), take('req' + n)];
}
// keys: a clip name, or a list of clip names spoken one after the other; eq: the visit as an X01 score, for the remark
function call(keys, text, mood, eq, pool, pi) {   // pool: undefined = by the score, null = no remark
  keys = [keys].flat().map(String);
  keys.every(has) ? play([...keys.map(take), ...after(eq != null || pool ? remark(pool, eq, pi) : [])], () => say(text, mood), keys.length) : say(text, mood);
}
// Cricket, cut-throat: who got the most points in this visit, in as few pieces as possible. One or two players by name ("Max … seventeen!"), everybody else as
// "Max gives everyone … seventeen!" (gives: the thrower's name), otherwise nobody. Pleased, or plain where it changes little (sting()); from 60 up the clips get wilder.
function dealt(s) {
  const by = {}, others = s.ps.length - 1, hurt = sting(s), level = {}, me = s.ps[s.ev.pi];
  for (const [i, n] of Object.entries(s.ev.to || {})) { (by[n] ||= []).push(s.ps[i]); level[n] = Math.max(level[n] || 0, hurt[i]); }
  const [n, ps] = Object.entries(by).sort((a, b) => level[b[0]] - level[a[0]] || b[0] - a[0])[0] || [];
  if (!n) return {clips: [], text: ''};
  const num = n < 60 && level[n] && has('up' + n) ? 'up' + n : n, all = others > 1 && ps.length === others;
  const who = all ? [named(me.id, 'gives') || own('each') && 'each'] : ps.length > 2 ? [null] : ps.length === 1 && named(ps[0].id, 'takes') ? [named(ps[0].id, 'takes')] : ps.map(p => named(p.id, 'you'));
  return {clips: who.every(Boolean) ? [...who, num] : others === 1 ? [num] : [], text: all ? ` ${me.name} gives everyone ${n}.` : ps.length > 2 ? '' : ` ${n} for ${ps.map(p => p.name).join(' and ')}.`};
}
// "Only twenty left." or "All closed, but Max leads by … forty." The latter only when the gap is new, otherwise it would come with every visit.
let gap = '';
function stands(s, n) {
  const {last, ahead, by} = standing(s), at = last === 25 ? 'the bull' : last, none = {clips: [], text: ''};
  if (last) return n ? {clips: [has('last' + last) ? 'last' + last : 'on' + last], text: ` Only ${at} left.`} : {clips: [0, 'still' + last], text: ` No score. Still on ${at}.`};
  const key = ahead && `${s.ps[s.ev.pi].id} ${ahead.id} ${by}`, who = ahead && named(ahead.id, 'leads'), num = by < 40 && own('calm' + by) ? 'calm' + by : by;
  if (!ahead || !by || key === gap) return none;
  gap = key;
  const text = ` All closed, but ${ahead.name} leads by ${by}.`;
  if (who && by < 100) return {clips: [who, num], text};
  const you = named(ahead.id, 'you');
  return you && own('shut') && own('front') ? {clips: ['shut', you, 'front'], text} : none;
}
const marks = n => n ? `${n} mark${n === 1 ? '' : 's'}` : 'No score', tone = n => n >= 7 ? 1 : n >= 5 ? .7 : n >= 3 ? .15 : n ? -.45 : -1, eq = n => [0, 15, 30, 45, 60, 70, 85, 120, 140, 180][n] ?? 180;
export const bustSound = () => play('bust');

// Just the score, the way a caller does it; only the tone changes: crushed, unimpressed, warming up, fired up, losing it.
const mood = n => n < 10 ? -1 : n < 40 ? -.45 : n < 80 ? .15 : n < 140 ? .7 : 1;
const words = (n, like = n) => n === 0 ? 'No score' : n === 180 ? 'One hundred and eighty!!!' : n + (like >= 140 ? '!!!' : like >= 80 ? '!' : '.');

// Who was thrown out, by name where there is a recording, each time in other words. Players without one share a "Player eliminated!".
let turn = 0;
function outs(ps) {
  const clip = p => { const l = ['out', 'out2', 'out3'].map(k => named(p.id, k)).filter(Boolean); return l[turn++ % l.length]; }, l = ps.map(clip);
  return [...l.filter(Boolean), ...(l.every(Boolean) ? [] : ['eliminated'])];
}
const gone = ps => `${ps.map(p => p.name).join(' and ')} eliminated!`;
export const eliminated = ps => (need = [], fact = {}, call(outs(ps), gone(ps), 1));

export function announce(s, out = s.ps.filter(p => s.ev.killed?.includes(p.name))) {   // out: who was eliminated just now, without those already called earlier in the visit
  const e = s.ev, n = e.total;
  if (e.quiet) return;
  const {pool, calm} = moment(s);
  fact = {...facts(s), id: s.ps[e.pi].id}; need = [required(s), s.ps[s.cur].id];
  if (e.win) return call(Math.random() < .7 && named(s.ps[s.winner].id, 'win') || 'gameshot', `Game shot, and the match, ${s.ps[s.winner].name}!`, 1, null, pool);
  if (e.leg) return call('leg', `Game shot, and the leg, ${e.name}!`, .8, null, pool);
  if (e.co) return call('gameshot', 'Game shot!', 1);
  if (e.bust) return play(['bust', ...after(remark(pool))], null, 1);
  if (e.mute) return;
  if (e.shanghai) return call('shanghai', 'Shanghai!', 1, null, pool);
  if (out.length) return call([n, ...outs(out)], `${n}. ${gone(out)}`, 1, null, pool);
  if (s.mode === 'target') return call(n ? 'marks' + n : 0, marks(n), tone(n), eq(n), pool, e.pi);
  if (s.mode === 'cricket') {   // the marks, unless there is better news: who got points when it hurts, or where the thrower stands
    const to = dealt(s), at = stands(s, n), plain = !at.clips.length && !(pool === 'rdenied' && to.clips.length);
    return call([...(plain ? [n ? 'marks' + n : 0] : []), ...to.clips, ...at.clips], (plain ? marks(n) + '.' : '') + to.text + at.text, Math.max(tone(n), pool === 'rflood' ? 1 : pool === 'rdenied' ? .7 : -1), eq(n), at.clips.length ? pool || null : pool, e.pi);
  }
  if (s.mode === 'atc') {   // how far it went and the number to hit next: "Three. Now on four."
    const u = e.up, at = e.now === 25 ? 'the bull' : e.now, k = !u ? 'still' : e.last && has('last' + e.now) ? 'last' : 'on';
    return call([u ? 'go' + u : 0, k + e.now], `${u ? words(u, u * 20) : 'No score.'} ${{still: 'Still on', on: 'Now on', last: 'Only'}[k]} ${at}${k === 'last' ? ' left' : ''}.`, u ? Math.min(1, u * .2 - .3) : -1, [0, 30, 45, 60, 70, 85][u] ?? 120, pool, e.pi);
  }
  if (s.mode === 'shanghai') {   // judged by marks in the round, not the raw score: three 1s is a top visit
    const m = e.marks ?? e.hits, k = m >= 4 ? 'hype' + n : m >= 2 ? 'up' + n : String(n);
    return call(has(k) ? k : n, words(n), [-1, -.45, .15, .15, .8, .8][m] ?? 1, m >= 4 ? 120 : m >= 2 ? 60 : m ? 10 : 0, pool, e.pi);
  }
  call(calm && n && own('calm' + n) ? 'calm' + n : n, words(n), calm ? Math.max(.15, mood(n)) : mood(n), n, pool, e.pi);
}
