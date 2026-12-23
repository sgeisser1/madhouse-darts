// Local-first storage with optional Supabase sync (plain PostgREST calls, no SDK).
import {CONFIG} from './config.js';

const ls = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('madhouse.' + k) || 'null') : localStorage.setItem('madhouse.' + k, JSON.stringify(v));

export const db = {
  players: ls('players') || [],   // {id, name, token?, mine?}  mine = managed by this phone's account, token = loaded with its password to play, neither = this device only
  account: ls('account'),         // {name, key, profiles, devices} while this phone is signed in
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
  if (!r.ok) {
    if (body?.p_key && body.p_key === db.account?.key && /signed out/.test(j?.message)) dropAccount();   // signed out on another phone
    throw Error(j?.message || r.statusText || 'Cloud error');
  }
  return j;
}

export const isCloud = p => !!(p.token || p.mine);
const key = () => db.account?.key, proof = p => p.mine ? {p_key: key()} : {p_token: p.token};   // what allows this phone to write for a player
export const resetCloud = p => api('rpc/reset_results', {p_id: p.id, ...proof(p)});
export const deleteCloud = p => api('rpc/delete_player', {p_id: p.id, ...proof(p)});
export const deleteGame = (g, p) => api('rpc/delete_game', {p_game: g, p_id: p.id, ...proof(p)});

// ---------- account: name + password for the profiles you manage. Each phone has its own key.
const signIn = a => { db.account = {name: a.name, key: a.key, profiles: [], devices: []}; save('account'); return refreshAccount(true).then(() => a); };
export const registerAccount = (name, pass, code, device) => api('rpc/register_account', {p_name: name, p_pass: pass, p_code: code, p_device: device}).then(signIn);
export const loginAccount = (name, pass, device) => api('rpc/login_account', {p_name: name, p_pass: pass, p_device: device}).then(signIn);
export const recoverAccount = (name, code, pass, device) => api('rpc/recover_account', {p_name: name, p_recovery: code, p_pass: pass, p_device: device}).then(signIn);
export const changePassword = (old, pass) => api('rpc/change_password', {p_key: key(), p_old: old, p_new: pass}).then(() => refreshAccount());
export const newRecovery = pass => api('rpc/new_recovery', {p_key: key(), p_pass: pass}).then(r => r.recovery);
export const deleteAccount = pass => api('rpc/delete_account', {p_key: key(), p_pass: pass}).then(() => dropAccount(true));
export const signOut = () => api('rpc/remove_device', {p_key: key(), p_id: null}).then(() => dropAccount());
export const removeDevice = id => api('rpc/remove_device', {p_key: key(), p_id: id}).then(() => refreshAccount());
export const linkStart = () => api('rpc/link_start', {p_key: key()}).then(r => r.code);
export const linkClaim = (code, device) => api('rpc/link_claim', {p_code: code, p_device: device});
export const linkAnswer = (id, ok) => api('rpc/link_answer', {p_key: key(), p_id: id, p_ok: ok});
export const linkWait = a => api('rpc/account_info', {p_key: a.key}).then(() => signIn(a));   // throws "Waiting …" until the other phone said yes
export const createPlayer = (id, name) => api('rpc/create_player', {p_key: key(), p_id: id, p_name: name}).then(p => { refreshAccount().catch(() => {}); return {...p, mine: true}; });
export const playerPassword = (id, pass) => api('rpc/set_player_password', {p_key: key(), p_id: id, p_pass: pass}).then(() => refreshAccount());

// Who is managed by the account? all: also load the profiles that are not on this phone yet.
export async function refreshAccount(all) {
  if (!db.account) return;
  const k = key(), a = await api('rpc/account_info', {p_key: k});
  if (key() !== k) return;
  Object.assign(db.account, a); save('account');
  const mine = Object.fromEntries(a.profiles.map(p => [p.id, p.name]));
  db.players = db.players.filter(p => !p.mine || mine[p.id]).map(p => mine[p.id] ? {id: p.id, name: mine[p.id], mine: true} : p);
  if (all) for (const p of a.profiles) db.players.some(x => x.id === p.id) || db.players.push({id: p.id, name: p.name, mine: true});
  save('players');
}
// This phone is no longer signed in: the managed profiles leave it. Results that were not uploaded yet wait for the next sign-in.
function dropAccount(forGood) {
  const gone = new Set(db.players.filter(p => p.mine).map(p => p.id));
  db.account = null; db.players = db.players.filter(p => !gone.has(p.id)); db.setup.sel = db.setup.sel.filter(id => !gone.has(id));
  db.results = db.results.filter(r => !gone.has(r.player_id) || !forGood && !r.synced);
  ['account', 'players', 'setup', 'results'].forEach(save);
}

export const sendFeedback = (player, kind, text, context) => api('rpc/send_feedback', {p_device: dev, p_player: player, p_kind: kind, p_text: text, p_context: context});
export const replyFeedback = (id, text) => api('rpc/reply_feedback', {p_device: dev, p_id: id, p_text: text});
export const myFeedback = () => api('rpc/my_feedback', {p_device: dev});
export const appInfo = () => api('app_config?select=min_build,latest_build,message&limit=1').then(r => r[0]);
export const login = (name, pass) => api('rpc/login_player', {p_name: name, p_pass: pass});

export async function sync() {
  if (!cloud()) return;
  const tok = Object.fromEntries(db.players.filter(isCloud).map(p => [p.id, p.token || 'mine'])), ids = Object.keys(tok);
  if (!ids.length) return;
  const out = db.results.filter(r => !r.synced && tok[r.player_id]);
  if (out.length) {
    await api('rpc/save_results', {p_rows: out.map(({synced, ...r}) => ({...r, ...(tok[r.player_id] !== 'mine' && {token: tok[r.player_id]})})), ...(key() && {p_key: key()})});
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
