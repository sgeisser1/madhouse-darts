// The caller: recorded clips of a darts referee, with the device's speech engine as fallback.
import {db} from './store.js';

// Inside the Android app the WebView has no speech synthesis, so native plugins are called through the Capacitor bridge.
export const native = window.Capacitor?.isNativePlatform?.() ? (plugin, method, opts) => window.Capacitor.nativePromise(plugin, method, opts).catch(() => {}) : null;
const synth = window.speechSynthesis;
let voice;
function pickVoice() {
  const v = synth.getVoices(), gb = v.filter(x => /en[-_]GB/i.test(x.lang));
  voice = gb.find(x => /male|daniel|george|arthur|oliver/i.test(x.name) && !/female/i.test(x.name)) || gb[0] || v.find(x => /^en/i.test(x.lang));
}
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

// mood: -1 (crushed) … 1 (ecstatic)
export function say(text, mood = 0) {
  if (!db.settings.voice) return;
  const pitch = 1 + mood * .5, rate = mood < 0 ? 1 + mood * .25 : 1 + mood * .12;
  if (native) return native('TextToSpeech', 'stop').then(() => native('TextToSpeech', 'speak', {text, lang: 'en-GB', rate, pitch}));
  if (!synth) return;
  const u = Object.assign(new SpeechSynthesisUtterance(text), {lang: 'en-GB', rate, pitch});
  if (voice) u.voice = voice;
  synth.cancel(); synth.speak(u);
}

// Recorded caller clips: voice/index.json lists the available keys ("0" … "180", "26b", "gameshot", "leg", "shanghai").
// Any key without a clip falls back to the device's speech engine.
let clips = new Set(), audio;
fetch('voice/index.json').then(r => r.json()).then(l => clips = new Set(l)).catch(() => {});
function play(files, fallback) {   // one clip, or several back to back
  if (!db.settings.voice) return;
  if (typeof Audio === 'undefined') return fallback?.();
  audio?.pause();
  const [file, ...rest] = [files].flat(), a = audio = new Audio(`voice/${file}.mp3`);
  if (rest.length) a.onended = () => audio === a && play(rest);
  a.play().catch(() => fallback?.());
}
// keys: a clip name, or a list of clip names spoken one after the other
function call(keys, text, mood) {
  keys = [keys].flat().map(k => clips.has(k + 'b') && Math.random() < .5 ? k + 'b' : String(k));   // some calls have a second take (26, eliminated)
  keys.every(k => clips.has(k)) ? play(keys, () => say(text, mood)) : say(text, mood);
}
export const bustSound = () => play('bust');

// Just the score, the way a caller does it; only the tone changes: crushed, unimpressed, warming up, fired up, losing it.
const mood = n => n < 10 ? -1 : n < 40 ? -.45 : n < 80 ? .15 : n < 140 ? .7 : 1;
const words = n => n === 0 ? 'No score' : n === 180 ? 'One hundred and eighty!!!' : n + (n >= 140 ? '!!!' : n >= 80 ? '!' : '.');

export const eliminated = () => call('eliminated', 'Eliminated!', 1);

export function announce(s, kill = true) {   // kill: false when the elimination was already called earlier in the visit
  const e = s.ev, n = e.total;
  if (e.quiet) return;
  if (e.win) return call('gameshot', `Game shot, and the match, ${s.ps[s.winner].name}!`, 1);
  if (e.leg) return call('leg', `Game shot, and the leg, ${e.name}!`, .8);
  if (e.co) return call('gameshot', 'Game shot!', 1);
  if (e.bust) return bustSound();
  if (e.mute) return;
  if (e.shanghai) return call('shanghai', 'Shanghai!', 1);
  if (e.killed?.length && kill) return call([n, 'eliminated'], `${n}. ${e.killed.join(' and ')} eliminated!`, 1);
  if (s.mode === 'cricket' || s.mode === 'target') return call(n ? 'marks' + n : 0, n ? `${n} mark${n === 1 ? '' : 's'}` : 'No score', n >= 7 ? 1 : n >= 5 ? .7 : n >= 3 ? .15 : n ? -.45 : -1);
  if (s.mode === 'atc') return call(n ? 'hits' + n : 0, n ? `${n} hit${n === 1 ? '' : 's'}` : 'No score', [-1, -.45, .15, .8][n]);
  if (s.mode === 'shanghai') return call(n, words(n), e.hits ? [-.45, .15, .8][e.hits - 1] : -1);
  call(n, words(n), mood(n));
}
