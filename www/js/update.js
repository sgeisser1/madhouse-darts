// New version on GitHub? It waits in the inbox; the menu shows a banner only for an important build or once it has waited a week.
// Only in the APK build: Play does not allow any other way to update.
import {BUILD, CHANNEL, REPO} from './config.js';
import {native} from './voice.js';

const KEY = 'madhouse.update', HOURS = 6, WAIT = 7 * 864e5;   // GitHub allows 60 questions an hour per network, so a phone asks every 6 hours at most by itself
export const APK = `https://github.com/${REPO}/releases/latest/download/Madhouse.apk`;
export const page = build => `https://github.com/${REPO}/releases/tag/build-${build}`;   // for those who want to see what they download
const load = () => JSON.parse(localStorage.getItem(KEY) || '{}'), store = o => localStorage.setItem(KEY, JSON.stringify({...load(), ...o}));

// GitHub's release → {build, notes}, or null if it is no Madhouse build with an APK
export function parse(r) {
  const build = +/^build-(\d+)$/.exec(r?.tag_name)?.[1];
  if (!build || !r.assets?.some(a => a.name === 'Madhouse.apk')) return null;
  return {build, important: /^\*\*Important\*\*/m.test(r.body || ''), notes: (r.body || '').split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).replace(/\*\*/g, '').trim())};
}
export const offer = (s = load(), now = BUILD) => s.build > now ? s : null;   // what the inbox shows
let closed = 0;   // the banner was closed: it is back at the next start, or after half a day if the app stays open
export const close = () => closed = Date.now();
export const loud = (o = offer(), now = Date.now()) => !!o && (o.important || now - o.since > WAIT) && now - closed > 432e5;

export const on = native && CHANNEL === 'apk';
export async function check(now) {   // true: there is something new to show. now: the inbox is open, so ask again after a minute already
  if (!on || Date.now() - (load().at || 0) < (now ? 6e4 : HOURS * 36e5)) return !!now && !!offer();
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {headers: {Accept: 'application/vnd.github+json'}});
  if (!r.ok) throw Error('GitHub does not answer');
  const n = parse(await r.json());
  store({at: Date.now(), ...n, ...(n && n.build !== load().build && {since: Date.now()})});
  return !!offer();
}
