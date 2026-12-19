// Read and answer app feedback (for Claude sessions). Needs the project's secret key: in a Claude cloud session the
// network proxy adds it to every request to the Supabase host; elsewhere set SUPABASE_SECRET.
//   node tools/feedback.mjs list [all]          open threads (all: also done / declined)
//   node tools/feedback.mjs show <id>           one thread with context and messages (id: the first characters are enough)
//   node tools/feedback.mjs reply <id> <text>   answer as Claude; a new thread becomes "question"
//   node tools/feedback.mjs status <id> <new|question|planned|done|declined>
// Run with NODE_USE_ENV_PROXY=1 behind a proxy.
import {CONFIG} from '../www/js/config.js';

const key = process.env.SUPABASE_SECRET || 'sb_secret_placeholder';
const api = async (path, method = 'GET', body) => {
  const r = await fetch(`${CONFIG.url}/rest/v1/${path}`, {method, body: body && JSON.stringify(body), headers: {apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal'}});
  if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
};
const all = () => api('feedback?select=*,feedback_messages(*)&order=created_at.desc');
const find = async id => { const f = (await all()).filter(x => x.id.startsWith(id)); if (f.length !== 1) throw Error(`${f.length} threads match "${id}"`); return f[0]; };
const msgs = f => f.feedback_messages.sort((a, b) => a.created_at < b.created_at ? -1 : 1);
const day = at => at.slice(0, 16).replace('T', ' ');

const [cmd = 'list', id, ...rest] = process.argv.slice(2);
if (cmd === 'list') {
  for (const f of (await all()).filter(f => id === 'all' || !['done', 'declined'].includes(f.status))) {
    const m = msgs(f), waiting = m.length && m.at(-1).author === 'user' ? ' · REPLY WAITING' : '';
    console.log(`${f.id.slice(0, 8)}  ${day(f.created_at)}  ${f.kind.padEnd(5)} ${f.status.padEnd(8)} ${f.player || 'anonymous'}${waiting}\n          ${f.text.replace(/\s+/g, ' ').slice(0, 110)}`);
  }
} else if (cmd === 'show') {
  const f = await find(id);
  console.log(`${f.id}\n${f.kind} · ${f.status} · ${f.player || 'anonymous'} · ${day(f.created_at)}\ncontext: ${JSON.stringify(f.context)}\n\n${f.text}\n`);
  for (const m of msgs(f)) console.log(`[${m.author} ${day(m.created_at)}] ${m.text}`);
} else if (cmd === 'reply') {
  const f = await find(id);
  await api('feedback_messages', 'POST', {feedback_id: f.id, author: 'claude', text: rest.join(' ')});
  if (f.status === 'new') await api(`feedback?id=eq.${f.id}`, 'PATCH', {status: 'question'});
  console.log('sent');
} else if (cmd === 'status') {
  const f = await find(id);
  await api(`feedback?id=eq.${f.id}`, 'PATCH', {status: rest[0]});
  console.log(`${f.id.slice(0, 8)} → ${rest[0]}`);
} else console.log('list [all] | show <id> | reply <id> <text> | status <id> <status>');
