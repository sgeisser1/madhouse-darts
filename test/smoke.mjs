// Headless smoke test of app.js with a minimal DOM stub: catches runtime errors in views and actions.
const store = {}, handlers = {}, said = [], toasts = [];
const app = {innerHTML: ''}, dlg = {innerHTML: '', close() { dlg.open = false; }, showModal() { dlg.open = true; }, querySelector: () => ({value: 'pass1'})};
globalThis.localStorage = {getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v};
globalThis.document = {
  documentElement: {dataset: {}},
  querySelector: s => s === '#app' ? app : dlg,
  addEventListener: (t, f) => handlers[t] = f,
  createElement: () => ({remove() {}}),
  body: {append: el => toasts.push(el.textContent)},
};
globalThis.window = globalThis;
globalThis.fetch = async u => { calls.push(String(u)); throw Error('offline'); };   // never the real database: a test profile ended up there once
const calls = [];
globalThis.scrollTo = () => {};
globalThis.innerWidth = 393; globalThis.innerHeight = 851;
globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
globalThis.speechSynthesis = {getVoices: () => [], cancel() {}, speak: u => said.push(`${u.text} [pitch ${u.pitch.toFixed(2)}]`)};

await import('../www/js/app.js');
const act = (a, d = {}) => handlers.click({target: {closest: () => ({dataset: {act: a, ...d}})}});
const submit = async (form, vals, how) => { handlers.submit({preventDefault() {}, submitter: {value: how}, target: {closest: () => ({dataset: {form}, querySelector: () => ({}), ...Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, {value: v}]))})}}); await new Promise(r => setTimeout(r, 5)); };
const players = () => JSON.parse(store['madhouse.players']);
const has = (s, why) => { if (!app.innerHTML.includes(s)) throw Error(`missing "${s}" (${why})`); };
const closeDlg = v => { dlg.returnValue = String(v); dlg.onclose(); };

has('house', 'home');
act('setup', {mode: 'x01'});
has('Create players first', 'setup without players');
act('go', {v: 'players'});
act('newp'); if (!dlg.innerHTML.includes('This device only')) throw Error('create sheet');
for (const n of ['Stephan', 'Mia']) await submit('create', {name: n, pass: '', kind: 'local'});
act('setup', {mode: 'x01'});
for (const p of players()) act('pick', {id: p.id});
has('Mia', 'setup order'); act('move', {i: '0', d: '1'}); act('move', {i: '0', d: '1'});
act('opt', {k: 'start', v: '301'}); act('random');
act('start'); has('301', 'x01 board');
for (let i = 0; i < 3; i++) { act('mult', {m: '3'}); act('dart', {n: '20'}); }
act('combo', {k: '20,5,1'}); has('121', 'after 180'); has('275', 'after 26');
act('mult', {m: '3'}); act('dart', {n: '20'}); act('mult', {m: '3'}); act('dart', {n: '7'});
has('<small>Checkout</small><span class="route"><span class="dc m2">D20</span></span>', 'checkout hint');
for (let i = 0; i < 4; i++) act('dart', {n: '0'});   // 1 + 3 (Mia) ... Stephan again
act('undo'); act('undo'); act('undo');               // back to Mia's turn start
for (let i = 0; i < 3; i++) act('dart', {n: '0'});
for (let i = 0; i < 8; i++) { act('dart', {n: '0'}); if (i % 3 === 2) for (let j = 0; j < 3; j++) act('dart', {n: '0'}); }
act('dart', {n: '0'});
if (!dlg.open || !dlg.innerHTML.includes('10 darts at a double')) throw Error('double easter egg missing: ' + dlg.innerHTML.slice(0, 80));
closeDlg(0);
for (let j = 0; j < 3; j++) act('dart', {n: '0'});
act('mult', {m: '2'}); act('dart', {n: '20'});
has('Game shot', 'win overlay'); act('finish'); has('takes it', 'result'); has('Back to menu', 'result choices'); act('go2', {v: 'result,stats'}); has('Checkout rate', 'result table');
act('rematch'); has('301', 'rematch'); act('abort'); closeDlg(1); has('house', 'home after quit');

const P = players().map(p => p.id);
for (const [m, ds] of [['cricket', [20, 20, 19, 18, 25, 0, 20]], ['elimination', [20, 5, 1, 20, 5, 1]], ['shanghai', [1, 0, 1, 1]], ['atc', [1, 2, 0, 1]]]) {
  act('setup', {mode: m}); act('start');
  for (const n of ds) act('dart', {n: String(n)});
  if (m === 'elimination') has('1 kill', 'elimination kill');
  act('go', {v: 'home'}); act('go', {v: 'game'}); act('abort'); closeDlg(1);
}
// Shanghai: a visit with 0 or 1 marks is shown at once and hands over to the next player
act('setup', {mode: 'shanghai'}); act('start');
const row = () => app.innerHTML.match(/class="(?:rowp|card) on[^>]*>.*?<span>([^<]*)/)[1], first = row();
for (let i = 0; i < 3; i++) act('dart', {n: '0'});
if (row() === first) throw Error('shanghai: three misses do not hand over');
for (const n of [1, 0, 0]) act('dart', {n: String(n), m: '1'});
if (row() !== first) throw Error('shanghai: one mark does not hand over'); has('Round <b>2</b>', 'shanghai round 2');
act('abort'); closeDlg(1);
// solo around the clock to the end
act('setup', {mode: 'atc'}); act('pick', {id: P[1]}); act('start');
for (let n = 1; n <= 20; n++) act('dart', {n: String(n)});
has('Game shot', 'atc win'); act('finish');
act('go', {v: 'stats'}); has('House table', 'stats all');
for (const m of ['x01', 'cricket', 'shanghai', 'atc', 'elimination']) act('smode', {mode: m});
act('spl', {id: P[1]}); has('<table class="res">', 'compare'); act('smode', {mode: 'x01'}); has('X01 profile', 'radar'); act('go', {v: 'players'}); has('This device only', 'players');
await submit('create', {name: 'Cloudy', pass: 'secret', kind: 'cloud'});
await submit('create', {name: 'Local', pass: '', kind: 'local'});
act('loadp'); await submit('load', {name: 'Nobody', pass: 'wrong'});
act('remove', {id: P[1]}); closeDlg(1);
act('go', {v: 'settings'}); has('Not signed in', 'settings menu'); act('go2', {v: 'settings,darts'}); has('Quick buttons', 'darts settings'); act('go2', {v: 'settings,inbox'}); has('Nothing new', 'inbox'); act('go2', {v: 'settings,general'}); act('syncset', {k: 'false'}); has('Paused', 'sync off'); act('go', {v: 'account'}); has('Create account', 'signed out'); act('go2', {v: 'settings,general'}); act('theme', {k: 'classic'}); act('voice');
if (players().length !== 2) throw Error('player list wrong: ' + store['madhouse.players']);
// kicker: 2 v 1, log, stats, compare, delete
await submit('create', {name: 'Kim', pass: '', kind: 'local'});
const Q = players().map(p => p.id);
act('go', {v: 'home'}); act('sport', {k: 'kicker'}); has('Team 1', 'kicker play'); has('Pick players and score', 'log disabled');
act('kslot', {s: '0'}); closeDlg(0); act('kslot', {s: '1'}); closeDlg(1); act('kslot', {s: '2'}); closeDlg(2);
act('kgoal', {t: '0', n: '10'}); act('kgoal', {t: '1', n: '0'}); has('Log 10 : 0', 'log ready'); act('klog');
if (!toasts.at(-1).includes('Under the table, Kim')) throw Error('nil toast: ' + toasts.at(-1));
act('kswap'); act('kmove', {a: '0', b: '1'}); act('kgoal', {t: '0', n: '6'}); has('Log 6 : 10', 'one tap fills the winner'); act('klog'); has('Last matches', 'recent');
act('kshuffle'); act('kto', {n: '6'}); has('data-n="6"', 'goals to win');
act('go', {v: 'stats'}); has('Rating', 'kicker table'); act('spl', {id: Q[0]}); has('By position', 'single'); has('Partners', 'partners');
act('spl', {id: Q[2]}); has('Head to head', 'h2h'); has('Best duos', 'duos');
const kres = () => JSON.parse(store['madhouse.results']).filter(r => r.mode === 'kicker');
const game = kres()[0].game_id; act('kdel', {id: game}); closeDlg(1); await new Promise(r => setTimeout(r, 5));
if (kres().some(r => r.game_id === game) || kres().length !== 3) throw Error('kicker delete');
act('sport', {k: 'darts'}); act('spl', {id: Q[2]}); act('smode', {mode: 'all'}); has('House table', 'darts stats without kicker'); if (app.innerHTML.includes('NaN')) throw Error('NaN in darts stats');
act('go', {v: 'records'}); has('This week', 'darts records'); act('sport', {k: 'kicker'}); has('Most matches', 'kicker records'); act('go2', {v: 'settings,kicker'}); has('Goals to win', 'kicker settings'); act('kswapset', {k: 'drag'}); act('go', {v: 'home'}); if (app.innerHTML.includes('class="kx"')) throw Error('swap button in drag mode'); act('go', {v: 'settings'}); act('kswapset', {k: 'button'}); act('sport', {k: 'darts'}); act('go', {v: 'home'}); has('Training', 'darts home');
// feedback: switch on, long press, popover, form
act('go', {v: 'feedback'}); act('fbset', {k: 'true'}); has('Feedback mode', 'feedback settings');
handlers.pointerdown({clientX: 120, clientY: 300, target: {closest: () => null, tagName: 'DIV', className: 'board', textContent: 'Kim'}});
await new Promise(r => setTimeout(r, 750));
handlers.pointerdown({target: {closest: s => s.includes('.fbpop') ? {} : null}}); act('fbopen'); if (!dlg.innerHTML.includes('Pressed: feedback · div.board &#34;Kim&#34;')) throw Error('feedback form: ' + dlg.innerHTML.slice(-200));
act('fbset', {k: 'false'});
if (!calls.some(u => u.includes('login_player'))) throw Error('the cloud calls did not go through the stub');
console.log('SMOKE OK\n' + said.join('\n') + '\ntoasts: ' + toasts.join(' | '));
process.exit(0);
