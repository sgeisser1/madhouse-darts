// Local-first storage with optional Supabase sync (plain PostgREST calls, no SDK).
import {CONFIG} from './config.js';

const ls = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('madhouse.' + k) || 'null') : localStorage.setItem('madhouse.' + k, JSON.stringify(v));

export const db = {
  players: ls('players') || [],   // {id, name, mine?, token?, group?, guest?}  mine = managed by this phone's account, token = loaded with its password, group = in one of the groups, guest = here until then, none = this device only
  account: ls('account'),         // {name, key, profiles, devices} while this phone is signed in
  play: ls('play') || {groups: [], waiting: [], offers: [], guests: [], gives: []},   // groups, guests and hand-overs as the cloud last told them (play_info)
  results: ls('results') || [],   // one row per player per finished game
  game: ls('game'),               // game in progress
  setup: {sel: [], random: true, cfg: {}, ...ls('setup')},
  settings: {voice: true, caller: 'narrator', haptic: 'light', theme: 'mono', layout: 'list', sync: true, c26: true, c29: true, ...ls('settings'), ...CONFIG},   // the cloud connection is built in, not user-editable
};
export const save = k => ls(k, db[k]);
let dev = ls('device');   // random id of this install: owns its feedback threads (there is no login)
if (!dev) ls('device', dev = crypto.randomUUID());
let phone = ls('phone');   // secret key of this phone: lets it play in groups and with guests without an account
if (!phone) ls('phone', phone = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, ''));
if (!(db.settings.v >= 3)) {   // new defaults reach existing installs too, once: cut-throat (v2, build 28), Minimal design (v3, build 31)
  if (!(db.settings.v >= 2)) { (db.setup.cfg.cricket ||= {}).variant = 'cutthroat'; save('setup'); }
  Object.assign(db.settings, {theme: 'mono', v: 3}); save('settings');
}
if (!(db.settings.v >= 4)) { (db.setup.cfg.atc ||= {}).skip = true; save('setup'); db.settings.v = 4; save('settings'); }   // skip ahead is the default now (build 39)
if (!(db.settings.v >= 5)) { db.settings.caller = 'narrator'; db.settings.v = 5; save('settings'); }   // the narrator is the default now (build 68); the old default was stored like a choice, so everyone moves once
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

export const isCloud = p => !!(p.token || p.mine || p.group || p.guest);
const key = () => db.account?.key, me = () => ({p_phone: phone, ...(key() && {p_key: key()})}), proof = p => p.mine ? {p_key: key()} : {p_token: p.token};   // what allows this phone to change a player
export const resetCloud = p => api('rpc/reset_results', {p_id: p.id, ...proof(p)});
export const deleteCloud = p => api('rpc/delete_player', {p_id: p.id, ...proof(p)});
export const deleteGame = (g, p) => api('rpc/delete_game', {p_game: g, p_id: p.id, ...(p.token && {p_token: p.token}), ...me()});

// ---------- account: name + password for the profiles you manage. Each phone has its own key.
const signIn = a => { db.account = {name: a.name, key: a.key, profiles: [], devices: []}; save('account'); return refreshAccount(true).then(() => a); };
export const registerAccount = (name, pass, code, device) => api('rpc/register_account', {p_name: name, p_pass: pass, p_code: code, p_device: device}).then(signIn);
export const loginAccount = (name, pass, device) => api('rpc/login_account', {p_name: name, p_pass: pass, p_device: device}).then(signIn);
export const recoverAccount = (name, code, pass, device) => api('rpc/recover_account', {p_name: name, p_recovery: code, p_pass: pass, p_device: device}).then(signIn);
export const changePassword = (old, pass) => api('rpc/change_password', {p_key: key(), p_old: old, p_new: pass}).then(() => refreshAccount());
export const newRecovery = pass => api('rpc/new_recovery', {p_key: key(), p_pass: pass}).then(r => r.recovery);
export const deleteAccount = pass => api('rpc/delete_account', {p_key: key(), p_pass: pass}).then(() => dropAccount(true)).then(refreshPlay);
export const signOut = () => api('rpc/remove_device', {p_key: key(), p_id: null}).then(() => dropAccount()).then(refreshPlay);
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
  db.players = db.players.filter(p => !p.mine || mine[p.id] || p.group).map(({mine: was, ...p}) => mine[p.id] ? {id: p.id, name: mine[p.id], mine: true, ...(p.group && {group: true})} : p);
  const want = db.account.want || [];   // taken over from someone else: comes to this phone as soon as the other side has said yes
  db.account.want = want.filter(id => !mine[id]); save('account');
  for (const p of a.profiles) if (all || want.includes(p.id)) db.players.some(x => x.id === p.id) || db.players.push({id: p.id, name: p.name, mine: true});
  save('players');
}
// This phone is no longer signed in: the managed profiles and the groups leave it (refreshPlay brings back what it may still play with). Results that were not uploaded yet wait for the next sign-in.
function dropAccount(forGood) {
  const gone = new Set(db.players.filter(p => p.mine || p.group && !p.token).map(p => p.id));
  db.account = null; db.play = {groups: [], waiting: [], offers: [], guests: [], gives: []}; db.players = db.players.filter(p => !gone.has(p.id)); db.setup.sel = db.setup.sel.filter(id => !gone.has(id));
  db.results = db.results.filter(r => !gone.has(r.player_id) || !forGood && !r.synced);
  ['account', 'play', 'players', 'setup', 'results'].forEach(save);
}

// ---------- groups, handing over a profile, playing as a guest. A code comes from a QR code; codeInfo tells what it stands for.
const tokens = () => Object.fromEntries(db.players.filter(p => p.token).map(p => [p.id, p.token]));   // of players loaded with a password
const then = p => p.then(r => refreshPlay().then(() => r));
export const codeInfo = code => api('rpc/code_info', {p_code: code});
export const groupCreate = name => then(api('rpc/group_create', {p_key: key(), p_name: name}));
export const groupRename = (id, name) => then(api('rpc/group_rename', {p_key: key(), p_group: id, p_name: name}));
export const groupCode = (id, fresh) => api('rpc/group_code', {p_key: key(), p_group: id, p_new: fresh}).then(r => r.code);
export const groupJoin = ({code = null, id = null, players = [], device = '', note = ''}) => then(api('rpc/group_join', {p_code: code, p_group: id, p_players: players, p_key: key() || null, p_phone: phone, p_device: device, p_note: note, p_tokens: tokens()}));
export const known = () => !!db.account || db.play.waiting.length > 0 || db.play.groups.some(g => g.only);   // others see this phone in a list
export const renamePhone = name => known() ? then(api('rpc/rename_device', {p_name: name, ...me()})).then(() => refreshAccount()) : Promise.resolve();
export const groupAccept = (g, id) => then(api('rpc/group_accept', {p_key: key(), p_group: g, p_id: id}));
export const groupRemove = (g, ids = null) => then(api('rpc/group_remove', {p_group: g, p_ids: ids, p_key: key() || null, p_phone: phone}));
export const groupAdmin = (g, player) => then(api('rpc/group_admin', {p_key: key(), p_group: g, p_player: player}));
export const groupDeputy = (g, player, on) => then(api('rpc/group_deputy', {p_key: key(), p_group: g, p_player: player, p_on: on}));
export const groupNote = (g, text) => api('rpc/group_note', {p_group: g, p_text: text, ...me()});
export const noteClose = (id, reply = null) => then(api('rpc/group_note_close', {p_id: id, p_reply: reply, ...me()}));   // answer it, or put it away
export const groupDelete = g => then(api('rpc/group_delete', {p_key: key(), p_group: g}));
export const giveStart = id => api('rpc/give_start', {p_key: key(), p_player: id}).then(r => r.code);
export const giveClaim = code => api('rpc/give_claim', {p_key: key(), p_code: code});
export const giveAnswer = (id, ok) => then(api('rpc/give_answer', {p_key: key(), p_player: id, p_ok: ok}).then(() => refreshAccount()));
export const guestStart = id => api('rpc/guest_start', {p_key: key(), p_player: id}).then(r => r.code);
export const guestClaim = code => then(api('rpc/guest_claim', {p_code: code, p_phone: phone}));
export const guestEnd = id => then(api('rpc/guest_end', {p_player: id, p_key: null, p_phone: phone}));
export const guestEndAll = id => api('rpc/guest_end', {p_player: id, p_key: key(), p_phone: null});

// Groups and guests: their players come to this phone and leave it again. Who still has results to upload stays until they are sent.
export async function refreshPlay() {
  if (!cloud()) return;
  const k = key(), x = await api('rpc/play_info', {p_key: k || null, p_phone: phone, p_tokens: tokens()});
  if (key() !== k) return;
  db.play = x; save('play');
  const mine = new Set(db.account?.profiles.map(p => p.id)), group = {}, managed = new Set(), guest = Object.fromEntries(x.guests.map(g => [g.id, g]));
  for (const g of x.groups) for (const p of g.players) if (!p.wait) { group[p.id] = p.name; if (p.by) managed.add(p.id); }
  const wait = new Set(db.results.filter(r => !r.synced).map(r => r.player_id));
  db.players = db.players.filter(p => !(p.group || p.guest) || p.mine || p.token || group[p.id] || guest[p.id] || wait.has(p.id)).map(p => {
    if (!isCloud(p) || wait.has(p.id) && !p.mine && !p.token && !group[p.id] && !guest[p.id]) return p;
    const {group: _, guest: __, ...rest} = p;
    if (managed.has(p.id)) delete rest.token;   // the group replaces the password: whoever leaves it, leaves with nothing
    return {...rest, name: group[p.id] || guest[p.id]?.name || p.name, ...(group[p.id] && {group: true}), ...(guest[p.id] && {guest: guest[p.id].until})};
  });
  const have = new Set(db.players.map(p => p.id));
  for (const [id, name] of Object.entries(group)) if (!have.has(id)) db.players.push({id, name, group: true, ...(mine.has(id) && {mine: true})});
  for (const g of x.guests) if (!have.has(g.id) && !group[g.id]) db.players.push({id: g.id, name: g.name, guest: g.until});
  save('players');
}

export const sendFeedback = (player, kind, text, context) => api('rpc/send_feedback', {p_device: dev, p_player: player, p_kind: kind, p_text: text, p_context: context});
export const replyFeedback = (id, text) => api('rpc/reply_feedback', {p_device: dev, p_id: id, p_text: text});
export const myFeedback = () => api('rpc/my_feedback', {p_device: dev});
export const appInfo = () => api('app_config?select=min_build,latest_build,message&limit=1').then(r => r[0]);
export const login = (name, pass) => api('rpc/login_player', {p_name: name, p_pass: pass});

export const loadClips = have => api('rpc/load_clips', {p_ids: db.players.filter(isCloud).map(p => p.id), p_have: have, p_tokens: tokens(), ...me()});

let synced = () => {};
export const onSync = f => synced = f;
export async function sync() {
  if (!cloud()) return;
  const all = db.players.filter(isCloud), known = new Set(all.map(p => p.id)), tk = tokens();
  if (!all.length) { db.results = db.results.filter(r => !r.synced); return save('results'); }   // e.g. taken out of the only group
  const out = db.results.filter(r => !r.synced && known.has(r.player_id));
  if (out.length) {
    await api('rpc/save_results', {p_rows: out.map(({synced, ...r}) => ({...r, ...(tk[r.player_id] && {token: tk[r.player_id]})})), ...me()});
    out.forEach(r => r.synced = true);
    save('results');
  }
  const id = r => r.game_id + r.player_id, have = new Map(db.results.map(r => [id(r), r])), there = new Set();
  for (let off = 0, rows; ; off += 1000) {
    rows = await api('rpc/load_results', {p_ids: [...known], p_tokens: tk, p_off: off, ...me()});
    rows.forEach(r => { there.add(id(r)); const x = have.get(id(r)); x ? Object.assign(x, {elo: r.elo, elo_d: r.elo_d}) : db.results.push({...r, synced: true}); });   // a rating can change later: somebody uploads an older match
    if (rows.length < 1000) break;
  }
  // The cloud is the truth for everything that came from there: rows deleted in it, or no longer visible to this phone, disappear here too.
  db.results = db.results.filter(r => !r.synced || there.has(id(r)));
  save('results');
  synced();
}
