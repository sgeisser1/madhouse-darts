// Generates the caller clips with ElevenLabs: up to 5 takes per call, picked at random in the app.
// Take 1 is <key>.mp3, takes 2–5 are <key>-2.mp3 … <key>-5.mp3. Existing files are kept, so a rerun only fills gaps
// (delete a file to redo it).
// Usage (repo root): ELEVEN_KEY=... NODE_USE_ENV_PROXY=1 node tools/voice.mjs [key ...] [--index]   → www/voice/*.mp3 + index.json
// Cost: ~1 credit per character, ~35 per clip (free plan: 10k credits a month).
import {readdirSync, writeFileSync, existsSync} from 'node:fs';

const DIR = 'www/voice', VOICE = 'YiFqsKOOu0887VStMjSy';   // "Darts Announcer"
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const two = n => n < 20 ? ONES[n] : TENS[n / 10 | 0] + (n % 10 ? '-' + ONES[n % 10] : '');
const word = (n, a = 'One') => n < 100 ? two(n) : `${a} hundred` + (n % 100 ? ' and ' + two(n % 100) : '');
const cap = s => s[0].toUpperCase() + s.slice(1);

// Five takes per score band: delivery tag + wording. w = "One hundred and forty", a = "A hundred and forty". From 100 on he goes nuts.
const BANDS = [
  [0, () => ['[disappointed] No score.', '[sighs] No score...', '[deadpan] No score.', '[clears throat] Hmm hmm... no score.', '[tsk] Mm-mm. No score.']],
  [19, w => [`[unimpressed] ${w}.`, `[sighs] ${w}...`, `[deadpan] Just ${w.toLowerCase()}.`, `[clears throat] Hmm hmm... ${w.toLowerCase()}.`, `[skeptical] Hmm. ${w}...`]],
  [39, w => [`${w}.`, `[flatly] ${w}.`, `[neutral] ${w}.`, `[bored] ${w}.`, `[clears throat] Hmm hmm. ${w}.`]],
  [59, w => [`${w}!`, `[calm] ${w}.`, `[neutral] ${w}!`, `${w}.`, `[matter-of-fact] ${w}.`]],
  [79, w => [`[pleased] ${w}!`, `[warmly] ${w}!`, `[pleased] ${w}!`, `[upbeat] ${w}!`, `[confident] ${w}!`]],
  [99, w => [`[excited] ${w}!`, `[excited] ${w}!`, `[enthusiastic] ${w}!`, `[upbeat] ${w}!`, `[loudly] ${w}!`]],
  [139, (w, a) => [`[screaming] ${w.toUpperCase()}!!!`, `[laughing maniacally] ${a}!!`, `[ecstatic, shouting] ${w}!!!`, `[hysterical] OH YES! ${w}!!`, `[roaring] ${w.toUpperCase()}!!!`]],
  [179, (w, a) => [`[screaming at the top of his lungs] ${w.toUpperCase()}!!!`, `[losing his mind] YES! YES! ${w.toUpperCase()}!!!`, `[howling] ${a}!!!`, `[laughing hysterically] ${w}!! UNBELIEVABLE!`, `[ecstatic screaming] OHHH! ${w.toUpperCase()}!!!`]],
  [180, () => ['[screaming at the top of his lungs] ONE HUNDRED AND EIGHTYYYYY!!!', '[losing his mind] ONE! HUNDRED! AND! EIGHTY!!!', '[ecstatic screaming] OHHHH! ONE HUNDRED AND EIGHTY!!!', '[hysterical laughter] A HUNDRED AND EIGHTYYY!!!', '[roaring] ONE-EIGHTYYYY!!! [laughs maniacally]']],
];
const score = n => {
  const w = cap(word(n)), a = cap(word(n, 'A'));
  const t = BANDS.find(([max]) => n <= max)[1](w, a);
  if (n === 100) t[4] = '[screaming] TONNNN!!!';
  return t;
};
const many = (n, one, s) => cap(two(n)) + ' ' + (n === 1 ? one : s);
const swap = (t, w) => {   // keep the tag and the punctuation of a score take, swap the words
  const [, tag = '', end] = t.match(/^(\[[^\]]+\] )?.*?([.!]*)$/);
  return tag + (/[A-Z]{4}/.test(t) ? w.toUpperCase() : w) + (end || '!!!');
};
const SPECIAL = {
  gameshot: ['[screaming] GAME SHOT, AND THE MATCH!!!', '[losing his mind] GAME SHOT! AND THE MATCH!!!', '[laughing maniacally] Game shot, and the MATCH!!', '[roaring] GAME SHOT... AND THE MATCH!!!', '[ecstatic screaming] OHHH! GAME SHOT, AND THE MATCH!!!'],
  leg: ['[excited] Game shot, and the leg!', '[excited] Game shot, and the leg!', '[confident] Game shot, and the leg.', '[upbeat] Game shot! And the leg!', '[pleased] Game shot, and the leg!'],
  shanghai: ['[screaming] SHANGHAIIII!!!', '[losing his mind] SHANG! HAI!!!', '[hysterical] IT\'S A SHANGHAI!!!', '[roaring] SHANGHAIII!!!', '[laughing hysterically] Shanghai! SHANGHAI!!!'],
  eliminated: ['[excited] Player eliminated!', '[dramatic] Eliminated!', '[shouting] Player eliminated!', '[laughs] Gone! Eliminated!', '[excited] And... eliminated!'],
};
for (let n = 1; n <= 9; n++) SPECIAL['marks' + n] = score([0, 15, 30, 45, 60, 70, 85, 120, 140, 180][n]).map(t => swap(t, many(n, 'mark', 'marks')));
for (let n = 1; n <= 3; n++) SPECIAL['hits' + n] = score([0, 30, 70, 120][n]).map(t => swap(t, many(n, 'hit', 'hits')));

// Shanghai: a low score can be a great visit (three 1s = 3), so those numbers get extra takes in a happy or nuts tone.
for (let r = 1; r <= 20; r++) for (let m = 2; m <= 9; m++) {
  const n = m * r, [k, like] = m < 4 ? ['up' + n, 60] : ['hype' + n, 120];
  if (n < (m < 4 ? 40 : 100)) SPECIAL[k] = score(like).slice(0, 3).map(t => swap(t, cap(word(n))));
}

const IMPOSSIBLE = [163, 166, 169, 172, 173, 175, 176, 178, 179];
const keys = [...Array(181).keys()].filter(n => !IMPOSSIBLE.includes(n)).map(String).concat(Object.keys(SPECIAL));
const texts = k => SPECIAL[k] || score(+k);

async function tts(text, file) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_96`, {
    method: 'POST', headers: {'xi-api-key': process.env.ELEVEN_KEY || 'x', 'Content-Type': 'application/json'},
    body: JSON.stringify({text, model_id: 'eleven_v3', voice_settings: {stability: .5}}),
  });
  if (!r.ok) throw new Error(`${file}: ${r.status} ${await r.text()}`);
  writeFileSync(`${DIR}/${file}.mp3`, Buffer.from(await r.arrayBuffer()));
  console.log(file, '←', text);
}

const args = process.argv.slice(2), only = args.filter(a => a !== '--index');   // --index: just rebuild index.json
const jobs = args.includes('--index') ? [] : (only.length ? only : keys).flatMap(k =>
  texts(k).map((t, i) => [t, i ? `${k}-${i + 1}` : k]).filter(([, f]) => !existsSync(`${DIR}/${f}.mp3`)));
const worker = async () => { for (let j; (j = jobs.shift());) await tts(...j); };
try { await Promise.all([worker(), worker()]); } finally {
  // index.json: key → number of takes (counts only consecutive files from take 1)
  const have = new Set(readdirSync(DIR).filter(f => f.endsWith('.mp3')).map(f => f.slice(0, -4)));
  const index = {};
  for (const k of keys) if (have.has(k)) { let n = 1; while (have.has(`${k}-${n + 1}`)) n++; index[k] = n; }
  writeFileSync(`${DIR}/index.json`, JSON.stringify(index) + '\n');
}
