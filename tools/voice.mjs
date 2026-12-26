// Generates the voice clips with ElevenLabs (texts in lines.mjs). Take 1 is <key>.mp3, further takes <key>-2.mp3, <key>-3.mp3 …
// Existing files are kept, so a rerun only fills gaps (delete a file to redo it). Cost: ~1 credit per character.
// Usage (repo root): NODE_USE_ENV_PROXY=1 [NARRATOR_ID=…] node tools/voice.mjs <caller|narrator> [key …] [--index] [--cost]
//   --index: only rebuild index.json (no ElevenLabs call) · --cost: only print what is missing and its credits
import {readdirSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {VOICES} from './lines.mjs';

const [name, ...args] = process.argv.slice(2), v = VOICES[name];
if (!v) throw new Error('voice: caller or narrator');
const only = args.filter(a => !a.startsWith('--'));
const file = (k, i) => i ? `${k}-${i + 1}` : k;
const jobs = args.includes('--index') ? [] : (only.length ? only : Object.keys(v.lines))
  .flatMap(k => v.lines[k].map((t, i) => [t.replace(/ @\w+$/, ''), file(k, i)])).filter(([, f]) => !existsSync(`${v.dir}/${f}.mp3`));
if (args.includes('--cost')) { console.log(jobs.length, 'clips,', jobs.reduce((a, [t]) => a + t.length, 0), 'credits'); process.exit(); }
if (jobs.length && !v.id) throw new Error('set NARRATOR_ID to the voice id from ElevenLabs');
mkdirSync(v.dir, {recursive: true});

async function tts(text, f, tries = 0) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.id}?output_format=mp3_44100_96`, {
    method: 'POST', headers: {'xi-api-key': process.env.ELEVEN_KEY || 'x', 'Content-Type': 'application/json'},
    body: JSON.stringify({text, model_id: 'eleven_v3', voice_settings: {stability: .5}}),
  });
  if ((r.status === 429 || r.status >= 500) && tries < 4) { await new Promise(ok => setTimeout(ok, 3000 * (tries + 1))); return tts(text, f, tries + 1); }
  if (!r.ok) throw new Error(`${f}: ${r.status} ${await r.text()}`);
  writeFileSync(`${v.dir}/${f}.mp3`, Buffer.from(await r.arrayBuffer()));
  console.log(f, '←', text);
}
const worker = async () => { for (let j; (j = jobs.shift());) await tts(...j); };
try { await Promise.all([1, 2, 3, 4].map(worker)); } finally {   // Creator plan: up to 5 requests at once
  // index.json: key → number of takes (consecutive files from take 1)
  const have = new Set(readdirSync(v.dir).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)));
  const index = {};
  for (const k of Object.keys(v.lines)) if (have.has(k)) { let n = 1; while (have.has(`${k}-${n + 1}`)) n++; index[k] = n; }
  // _rare: takes the app plays less often (throat clearing, "hmm hmm"), as key → take numbers
  const rare = {};
  for (const k in index) if (!/^r/.test(k)) v.lines[k].slice(0, index[k]).forEach((t, i) => /clears throat|hmm|mm-mm/i.test(t) && (rare[k] ||= []).push(i + 1));
  // _if: takes that are only true in some cases, as key → {take: case}
  const when = {};
  for (const k in index) v.lines[k].slice(0, index[k]).forEach((t, i) => { const c = / @(\w+)$/.exec(t)?.[1]; if (c) (when[k] ||= {})[i + 1] = c; });
  writeFileSync(`${v.dir}/index.json`, JSON.stringify({...index, _rare: rare, _if: when}) + '\n');
}
