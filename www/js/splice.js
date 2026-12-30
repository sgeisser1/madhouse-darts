// Several clips as one sentence: silence cut off, long pauses inside shortened, quiet clips lifted, played without a gap by the audio clock.
const STEP = .01, GAP = .07, PAUSE = .3, INNER = .16;   // seconds: measuring window, between parts, before a remark, longest pause inside a part

// samples of one clip → {parts: [[from, to] in seconds] to play in a row, rms, peak}. tight: shorten the pauses inside, too (not in remarks, the pause is the joke).
export function tidy(x, rate, tight) {
  const n = Math.round(rate * STEP), lv = [];
  let peak = 0;
  for (let i = 0; i < x.length; i += n) { let s = 0, m = Math.min(n, x.length - i); for (let j = i; j < i + m; j++) { s += x[j] * x[j]; peak = Math.max(peak, Math.abs(x[j])); } lv.push(Math.sqrt(s / m)); }
  const loud = lv.map((v, i) => v > peak * .02 ? i : -1).filter(i => i >= 0);
  if (!loud.length) return {parts: [], rms: 0, peak: 0};
  const parts = [[loud[0] - 2, loud[0]]];
  for (const i of loud) { const p = parts.at(-1); if (tight && (i - p[1]) * STEP > INNER) { p[1] += INNER / 2 / STEP; parts.push([i - INNER / 2 / STEP, i]); } else p[1] = i; }
  parts.at(-1)[1] += 5;   // let the last sound fade
  return {parts: parts.map(([a, b]) => [Math.max(0, a) * STEP, Math.min(x.length / rate, (b + 1) * STEP)]), rms: Math.sqrt(loud.reduce((a, i) => a + lv[i] ** 2, 0) / loud.length), peak};
}
// Clips as samples → what to play when: [{i, at, from, len, gain}]. remark: index of the first remark.
export function plan(clips, rate, remark = clips.length) {
  const t = clips.map((x, i) => tidy(x, rate, i < remark)), top = Math.max(...t.map(c => c.rms)), out = [];
  let at = 0;
  t.forEach((c, i) => {
    if (i) at += i === remark ? PAUSE : GAP;
    const gain = Math.max(1, Math.min(3, top * .75 / c.rms, .98 / c.peak));
    for (const [a, b] of c.parts) { out.push({i, at, from: a, len: b - a, gain}); at += b - a; }
  });
  return out;
}

let ctx, on = [], run = 0;
const cache = {};   // the last clips, decoded
export function hush() { run++; on.forEach(s => s.stop()); on = []; }
export async function splice(urls, remark) {   // rejects when the device cannot do it
  hush();
  const me = run;
  ctx ||= new AudioContext();
  if (ctx.state !== 'running') await ctx.resume();
  const bufs = await Promise.all(urls.map(u => cache[u] ||= fetch(u).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(e => { delete cache[u]; throw e; })));
  for (const k of Object.keys(cache).slice(0, -40)) delete cache[k];
  if (me !== run) return;   // something newer is being said
  const t0 = ctx.currentTime + .03;
  on = plan(bufs.map(b => b.getChannelData(0)), bufs[0].sampleRate, remark).map(({i, at, from, len, gain}) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), a = t0 + at, f = Math.min(.008, len / 4);
    s.buffer = bufs[i]; s.connect(g).connect(ctx.destination);
    g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(gain, a + f); g.gain.setValueAtTime(gain, a + len - f); g.gain.linearRampToValueAtTime(0, a + len);   // no clicks at the cuts
    s.start(a, from, len);
    return s;
  });
}
