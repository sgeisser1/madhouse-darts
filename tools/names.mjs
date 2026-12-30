// Records the lines with a player's name and puts them into the cloud table player_clips. Names never go into this repository: it is public.
// names.local.json (ignored by git): {"<player id>": "<name, the way it is spoken>"}. "de:Jan" = read it as German, "/ˈjan/" = IPA. Both keep the English voice. Different per voice: {"caller": …, "narrator": …}
// Usage (repo root): NODE_USE_ENV_PROXY=1 node tools/names.mjs <record|upload> [voice/key …] [--cost]   (voice/key, like narrator/you: only these) · record keeps existing files in names.local/, delete one to redo it
// upload needs the secret key: SUPABASE_SECRET=… (or a proxy that adds it)
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {VOICES} from './lines.mjs';
import {CONFIG} from '../www/js/config.js';

const up = n => n[0] === '/' ? n : n.toUpperCase();   // capitals would break the IPA

// Only short openings: the app plays them in front of a normal remark, so the variety stays. you = before "You require 40" and the points in Cricket, good = 100+, bad = under 20,
// takes, gives, leads = Cricket, one take up to the number that follows: got points, gave points to everybody, is in front although all is closed,
// out, out2, out3 = thrown out in Elimination (back to zero, still in the game).
const LINES = {
  caller: {you: n => `[confident] ${n}...`, win: n => `[screaming] GAME SHOT, ${up(n)}!!!`, good: n => `[shouting] OH, ${up(n)}!!!`, bad: n => `[groans] Oh, ${n}...`, bust: n => `[sighs] No, ${n}. No.`,
    takes: n => `[amused, quick] And ${n} takes...`, gives: n => `[amused, quick] ${n} gives everyone...`, leads: n => `[teasing, quick] All closed! But ${n} leads by...`,
    out: n => `[shouting] ${up(n)}! ELIMINATED!`, out2: n => `[laughs] Bye bye, ${n}!`, out3: n => `[dramatic] ${n}! Back to zero!`},
  narrator: {you: n => `[calmly] ${n}…`, win: n => `And the winner… is ${n}.`, good: n => `[in awe] And this… is ${n}!`, bad: n => `And this… is ${n}.`, bust: n => `[sighs] Oh… ${n}.`,
    takes: n => `[amused] And ${n} receives…`, gives: n => `[amused] ${n} gives everyone…`, leads: n => `[calmly] All closed, but ${n} leads by…`,
    out: n => `And we say goodbye… to ${n}.`, out2: n => `[sighs] Poor ${n}. Eliminated.`, out3: n => `${n}… starts again. From nothing.`},
};
const names = JSON.parse(readFileSync('names.local.json')), file = (id, v, k) => `names.local/${id}/${v}-${k}.mp3`;
const only = process.argv.slice(3).filter(a => !a.startsWith('--'));
const all = Object.entries(names).flatMap(([id, name]) => Object.entries(LINES).flatMap(([v, l], _, __, n = name[v] || name) => Object.entries(l).map(([k, f]) => ({id, v, k, de: n.startsWith('de:'), say: f(n.replace(/^de:/, '')), path: file(id, v, k)})))).filter(j => !only.length || only.includes(`${j.v}/${j.k}`));
if (process.argv[2] === 'record') {
  const jobs = all.filter(j => !existsSync(j.path));
  console.log(jobs.length, 'clips,', jobs.reduce((a, j) => a + j.say.length, 0), 'credits');
  if (!process.argv.includes('--cost')) await Promise.all([1, 2, 3, 4].map(async () => { for (let j; (j = jobs.shift());) {
    let r;
    for (let i = 0; i < 5; i++) {
      r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICES[j.v].id}?output_format=mp3_44100_64`, {method: 'POST', headers: {'xi-api-key': process.env.ELEVEN_KEY || 'x', 'Content-Type': 'application/json'}, body: JSON.stringify({text: j.say, model_id: 'eleven_v3', voice_settings: {stability: .5}, ...(j.de && {language_code: 'de'})})});
      if (r.status !== 429 && r.status < 500) break;
      await new Promise(ok => setTimeout(ok, 3000 * (i + 1)));
    }
    if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
    mkdirSync(`names.local/${j.id}`, {recursive: true}); writeFileSync(j.path, Buffer.from(await r.arrayBuffer()));
  } }));
} else {
  const key = process.env.SUPABASE_SECRET || 'sb_secret_placeholder', rows = all.map(j => ({player_id: j.id, voice: j.v, key: j.k, say: j.say, mp3: readFileSync(j.path).toString('base64')}));
  for (let i = 0; i < rows.length; i += 20) {
    const r = await fetch(`${CONFIG.url}/rest/v1/player_clips`, {method: 'POST', headers: {apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates'}, body: JSON.stringify(rows.slice(i, i + 20))});
    if (!r.ok) throw Error(`${r.status} ${await r.text()}`);
  }
  console.log(rows.length, 'clips uploaded');
}
