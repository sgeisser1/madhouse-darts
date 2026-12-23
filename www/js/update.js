// New version on GitHub? The APK build shows a banner on the menu; the Play Store build must not (Play only allows its own updates).
import {BUILD, CHANNEL, REPO} from './config.js';
import {native} from './voice.js';

const KEY = 'madhouse.update', HOURS = 6;   // GitHub allows 60 questions an hour per network, so a phone asks every 6 hours at most
export const APK = `https://github.com/${REPO}/releases/latest/download/Madhouse.apk`;
const load = () => JSON.parse(localStorage.getItem(KEY) || '{}'), store = o => localStorage.setItem(KEY, JSON.stringify({...load(), ...o}));

// GitHub's release → {build, notes}, or null if it is no Madhouse build with an APK
export function parse(r) {
  const build = +/^build-(\d+)$/.exec(r?.tag_name)?.[1];
  if (!build || !r.assets?.some(a => a.name === 'Madhouse.apk')) return null;
  return {build, notes: (r.body || '').split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).replace(/\*\*/g, '').trim())};
}
export const offer = (s = load(), now = BUILD) => s.build > now && s.skip !== s.build ? s : null;   // what the banner shows
export const skip = build => store({skip: build});

export async function check() {   // true: there is something new to show
  if (!native || CHANNEL !== 'apk' || Date.now() - (load().at || 0) < HOURS * 36e5) return false;
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {headers: {Accept: 'application/vnd.github+json'}});
  if (!r.ok) return false;
  store({at: Date.now(), ...parse(await r.json())});
  return !!offer();
}
