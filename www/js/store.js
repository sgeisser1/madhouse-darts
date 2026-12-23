// Local-first storage with optional Supabase sync (plain PostgREST calls, no SDK).
import {CONFIG} from './config.js';

const ls = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('madhouse.' + k) || 'null') : localStorage.setItem('madhouse.' + k, JSON.stringify(v));

export const db = {
  players: ls('players') || [],   // {id, name, token?}  token = cloud profile
  results: ls('results') || [],   // one row per player per finished game
  game: ls('game'),               // game in progress
  setup: {sel: [], random: true, cfg: {}, ...ls('setup')},
  settings: {voice: true, caller: 'caller', theme: 'mono', layout: 'list', sync: true, c26: true, c29: true, ...ls('settings'), ...CONFIG},   // the cloud connection is built in, not user-editable
};
export const save = k => ls(k, db[k]);
let dev = ls('device');   // random id of this install: owns its feedback threads (there is no login)
if (!dev) ls('device', dev = crypto.randomUUID());
if (!(db.settings.v >= 3)) {   // new defaults reach existing installs too, once: cut-throat (v2, build 28), Minimal design (v3, build 31)
  if (!(db.settings.v >= 2)) { (db.setup.cfg.cricket ||= {}).variant = 'cutthroat'; save('setup'); }
  Object.assign(db.settings, {theme: 'mono', v: 3}); save('settings');
}
if (!(db.settings.v >= 4)) { (db.setup.cfg.atc ||= {}).skip = true; save('setup'); db.settings.v = 4; save('settings'); }   // skip ahead is the default now (build 39)
if (!['mono', 'classic'].includes(db.settings.theme)) { db.settings.theme = 'mono'; save('settings'); }   // the neon designs are gone (build 37)
export const cloud = () => !!(db.settings.sync && db.settings.url && db.settings.key);   // off = paused: nothing is deleted, results queue up

async function api(path, body) {
  if (!cloud()) throw Error('Cloud sync is off — switch it on in Settings');
  const {url, key} = db.settings;
  const r = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json'},
    body: body && JSON.stringify(body),
  }).catch(() => { throw Error('No connection to the cloud — check the internet'); });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Error(j?.message || r.statusText || 'Cloud error');
  return j;
}

export const register = (id, name, pass, code) => api('rpc/register_player', {p_id: id, p_name: name, p_pass: pass, p_code: code.trim()})
  .then(p => { db.settings.invite = code.trim(); save('settings'); return p; });   // a code for several players stays filled in
export const resetCloud = p => api('rpc/reset_results', {p_id: p.id, p_token: p.token}).catch(e => { throw Error(/find the function/.test(e.message) ? 'The database needs the reset update first' : e.message); });
export const deleteCloud = p => api('rpc/delete_player', {p_id: p.id, p_token: p.token}).catch(e => { throw Error(/find the function/.test(e.message) ? 'The database needs the delete update first' : e.message); });
export const deleteGame = (g, p) => api('rpc/delete_game', {p_game: g, p_id: p.id, p_token: p.token}).catch(e => { throw Error(/find the function/.test(e.message) ? 'The database needs the delete update first' : e.message); });
export const sendFeedback = (player, kind, text, context) => api('rpc/send_feedback', {p_device: dev, p_player: player, p_kind: kind, p_text: text, p_context: context});
export const replyFeedback = (id, text) => api('rpc/reply_feedback', {p_device: dev, p_id: id, p_text: text});
export const myFeedback = () => api('rpc/my_feedback', {p_device: dev});
export const appInfo = () => api('app_config?select=min_build,latest_build,message&limit=1').then(r => r[0]);
export const login = (name, pass) => api('rpc/login_player', {p_name: name, p_pass: pass});

export async function sync() {
  if (!cloud()) return;
  const tok = Object.fromEntries(db.players.filter(p => p.token).map(p => [p.id, p.token])), ids = Object.keys(tok);
  if (!ids.length) return;
  const out = db.results.filter(r => !r.synced && tok[r.player_id]);
  if (out.length) {
    await api('rpc/save_results', {p_rows: out.map(({synced, ...r}) => ({...r, token: tok[r.player_id]}))});
    out.forEach(r => r.synced = true);
    save('results');
  }
  const have = new Set(db.results.map(r => r.game_id + r.player_id)), there = new Set();
  for (let off = 0, rows; ; off += 1000) {
    rows = await api(`results?select=*&player_id=in.(${ids})&order=played_at,game_id&limit=1000&offset=${off}`);
    rows.forEach(r => { there.add(r.game_id + r.player_id); have.has(r.game_id + r.player_id) || db.results.push({...r, synced: true}); });
    if (rows.length < 1000) break;
  }
  // The cloud is the truth for cloud profiles: rows deleted there (stats reset) disappear here too.
  db.results = db.results.filter(r => !r.synced || !tok[r.player_id] || there.has(r.game_id + r.player_id));
  save('results');
}
