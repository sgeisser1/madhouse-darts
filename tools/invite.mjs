// Invite codes for new cloud profiles. Needs the project's secret key, like tools/feedback.mjs.
//   node tools/invite.mjs list
//   node tools/invite.mjs new <note> [uses=1] [days=30]
//   node tools/invite.mjs revoke <code>
// Run with NODE_USE_ENV_PROXY=1 behind a proxy.
import {randomInt} from 'node:crypto';
import {CONFIG} from '../www/js/config.js';

const key = process.env.SUPABASE_SECRET || 'sb_secret_placeholder';
const api = async (path, method = 'GET', body) => {
  const r = await fetch(`${CONFIG.url}/rest/v1/${path}`, {method, body: body && JSON.stringify(body), headers: {apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation'}});
  if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', show = c => `${c.slice(0, 4)}-${c.slice(4)}`;   // no I, L, O, 0, 1

const [cmd = 'list', arg, uses = 1, days = 30] = process.argv.slice(2);
if (cmd === 'new' && arg) {
  const code = Array.from({length: 8}, () => ABC[randomInt(ABC.length)]).join('');
  await api('invites', 'POST', {code, note: arg, uses: +uses, expires_at: new Date(Date.now() + days * 864e5).toISOString()});
  console.log(`${show(code)}  ${uses} use(s), ${days} days`);
} else if (cmd === 'revoke' && arg) {
  const gone = await api(`invites?code=eq.${encodeURIComponent(arg.toUpperCase().replace(/[^A-Z0-9]/g, ''))}`, 'DELETE');
  console.log(gone.length ? 'revoked' : 'no such code');
} else if (cmd === 'list') {
  for (const i of await api('invites?order=created_at.desc')) console.log(`${show(i.code)}  ${i.uses} left  until ${i.expires_at.slice(0, 10)}  ${i.note}`);
} else console.log('list | new <note> [uses] [days] | revoke <code>');
