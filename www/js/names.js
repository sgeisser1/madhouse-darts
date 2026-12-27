// Clips that say a player's name. They come from the cloud, only for players this phone may play with, and stay on the phone (Cache API).
import {db, cloud, isCloud, loadClips, onSync} from './store.js';

const urls = {};   // urls: player/voice/key → blob address
const store = () => caches.open('madhouse-names'), id = req => new URL(req.url).pathname.replace(/^.*\/name\//, '');
const show = (k, blob) => { if (urls[k]) URL.revokeObjectURL(urls[k]); urls[k] = URL.createObjectURL(blob); };

// The clip for this moment (you, win, good, bad, bust, out) in the chosen voice, if there is one
export const named = (player, key) => urls[`${player}/${db.settings.caller}/${key}`];
async function openNames() {
  if (typeof caches === 'undefined') return;
  const c = await store();
  for (const req of await c.keys()) show(id(req), await (await c.match(req)).blob());
}
// After a sync: fetch what is new, forget the players that left this phone.
async function syncNames() {
  if (typeof caches === 'undefined' || !cloud()) return;
  const c = await store(), here = new Set(db.players.filter(isCloud).map(p => p.id)), have = [];
  for (const req of await c.keys()) {
    const k = id(req);
    if (here.has(k.split('/')[0])) have.push((await c.match(req)).headers.get('x-v'));
    else { await c.delete(req); URL.revokeObjectURL(urls[k]); delete urls[k]; }
  }
  for (let rows = [0]; here.size && rows.length;) {
    rows = await loadClips(have);
    for (const r of rows) {
      const k = `${r.player_id}/${r.voice}/${r.key}`, res = new Response(Uint8Array.from(atob(r.mp3), x => x.charCodeAt(0)), {headers: {'Content-Type': 'audio/mpeg', 'x-v': r.v}});
      show(k, await res.clone().blob()); await c.put('name/' + k, res); have.push(r.v);
    }
  }
}
let busy = openNames().catch(() => {});   // one after the other; no name is no problem
onSync(() => busy = busy.then(syncNames).catch(() => {}));
