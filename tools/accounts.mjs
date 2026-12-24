// Which account manages which profile. Needs the project's secret key, like tools/invite.mjs.
//   node tools/accounts.mjs list
//   node tools/accounts.mjs assign <account> all|<name,name>      only profiles nobody manages yet
//   node tools/accounts.mjs founder <account> on|off               may this account start groups?
//   node tools/accounts.mjs minbuild <n>                           older apps must update (65: they can no longer read results)
// Run with NODE_USE_ENV_PROXY=1 behind a proxy.
import {CONFIG} from '../www/js/config.js';

const key = process.env.SUPABASE_SECRET || 'sb_secret_placeholder';
const api = async (path, method = 'GET', body) => {
  const r = await fetch(`${CONFIG.url}/rest/v1/${path}`, {method, body: body && JSON.stringify(body), headers: {apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation'}});
  if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const [cmd = 'list', who, names] = process.argv.slice(2);
const accounts = await api('accounts?select=id,name,founder&order=name'), players = await api('players?select=id,name,account_id&order=name');
const show = id => players.filter(p => p.account_id === id).map(p => p.name).join(', ') || '–';

if (cmd === 'list') {
  for (const a of accounts) console.log(`${a.name}${a.founder ? ' (may start groups)' : ''}: ${show(a.id)}`);
  console.log(`(nobody): ${show(null)}`);
} else if (cmd === 'assign' && who && names) {
  const a = accounts.find(x => x.name.toLowerCase() === who.toLowerCase());
  if (!a) throw Error(`No account "${who}"`);
  const want = names.toLowerCase().split(',').map(x => x.trim()), ids = players.filter(p => !p.account_id && (names === 'all' || want.includes(p.name.toLowerCase()))).map(p => p.id);
  const done = ids.length ? await api(`players?select=name&account_id=is.null&id=in.(${ids})`, 'PATCH', {account_id: a.id}) : [];
  console.log(`${a.name} now also manages ${done.length}: ${done.map(p => p.name).join(', ') || '–'}`);
} else if (cmd === 'founder' && who && ['on', 'off'].includes(names)) {
  const [a] = await api(`accounts?select=name,founder&id=eq.${accounts.find(x => x.name.toLowerCase() === who.toLowerCase())?.id}`, 'PATCH', {founder: names === 'on'});
  console.log(`${a.name}: founder ${a.founder ? 'on' : 'off'}`);
} else if (cmd === 'minbuild' && +who) {
  console.log('min_build', (await api('app_config?id=eq.1', 'PATCH', {min_build: +who}))[0].min_build);
} else console.log('list | assign <account> all|<name,name> | founder <account> on|off | minbuild <n>');
