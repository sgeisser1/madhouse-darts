// Started by "account.e2e.sh group": founding, joining, playing, handing over and guests on five phones.
const assert = require('assert/strict'), {sql, start} = require('./phones.cjs');
(async () => {
  const {b, errs, phone} = await start();
  sql('delete from players');
  const [boss, jan, tab, tom, roland] = [await phone('Pixel 8'), await phone('SM-S921B'), await phone('SM-X210'), await phone('CPH2581'), await phone('Pixel 6a')];
  const account = async (p, name, code = 'TESTCODE') => { await p.tab('settings'); await p.click('main [data-v=account]'); await p.act('acnew'); await p.fill1({name, pass: 'longsecret', pass2: 'longsecret', code, device: name + ' phone'}); await p.ok(); await p.text('Your recovery code'); await p.ok(); await p.waitForSelector('dialog', {state: 'hidden'}); };
  const player = async (p, name) => { await p.tab('players'); await p.act('newp'); await p.fill1({name}); if (await p.isVisible('dialog [name=kind][value=cloud]')) await p.check('dialog [name=kind][value=cloud]', {force: true}); await p.ok(); await p.waitForSelector(`li:has-text("${name}")`); };
  const manage = async (p, name) => { await p.tab('players'); await p.click(`.list li:has-text("${name}")`); await p.click('dialog button:has-text("Manage")'); };
  const code = async p => { await p.waitForSelector('.qr svg'); return (await p.textContent('.link small b')).replace(/ /g, ''); };
  const use = async (p, c) => { await p.tab('players'); await p.act('code'); await p.fill1({code: c}); await p.ok(); };
  const names = async p => (await p.store('players')).map(x => x.name).sort().join();
  const play = p => p.evaluate(() => { const ps = JSON.parse(localStorage['madhouse.players']), id = crypto.randomUUID(), r = JSON.parse(localStorage['madhouse.results'] || '[]'); localStorage['madhouse.results'] = JSON.stringify([...r, ...ps.map((p, i) => ({game_id: id, player_id: p.id, mode: 'shanghai', played_at: new Date().toISOString(), won: !i, stats: {score: 90 - i, cfg: {}, vs: ps.map(q => q.name)}}))]); });
  const again = async p => { await p.reload(); await p.waitForTimeout(700); };
  const shut = p => p.waitForSelector('dialog', {state: 'hidden'});

  await account(boss, 'geistx'); await player(boss, 'Stephan'); await player(boss, 'Roland');
  assert.equal(await boss.isVisible('[data-act=gnew]'), false, 'only founders start groups'); sql('update accounts set founder = true'); await again(boss);
  await boss.tab('players'); await boss.act('gnew'); await boss.shot('g1-new'); await boss.fill1({name: 'Office'}); await boss.ok(); await boss.waitForSelector('.bar .admin'); await boss.shot('g2-empty');
  await boss.act('gadd'); await boss.shot('g3-add'); await boss.check('.tick:has-text("Stephan") input'); await boss.check('.tick:has-text("Roland") input'); await boss.ok(); await shut(boss); await boss.text('2 players on 1 phone');
  await boss.act('ginvite'); const c = await code(boss); await boss.shot('g4-invite');

  await boss.click('dialog button:has-text("Close")'); await boss.act('gname'); await boss.fill1({name: 'Rohrbertos Erben'}); await boss.ok(); await boss.waitForSelector('h2:has-text("Rohrbertos Erben")'); await boss.shot('g4b-renamed'); await boss.act('gname'); await boss.fill1({name: 'Office'}); await boss.ok(); await shut(boss); await boss.act('ginvite'); assert.equal(await code(boss), c, 'same code');

  // Jan has a player on the phone only and no account: the code invites
  await player(jan, 'Jan'); await use(jan, 'NOPE'); await jan.text('too old'); await jan.click('dialog [data-act=closedlg]');
  await use(jan, c); await jan.text('invites you'); await jan.shot('g5-join-no-account'); await jan.ok(); await jan.shot('g6-account'); await jan.fill1({name: 'Jan S', pass: 'longsecret', pass2: 'longsecret', device: 'Jans phone'}); await jan.ok(); await jan.text('Your recovery code'); await jan.ok();
  await jan.text('Who should be in this group'); await jan.shot('g7-join'); await jan.check('[name=only]'); assert.equal(await jan.isChecked('[name=who]'), false); await jan.check('[name=who]'); assert.equal(await jan.isChecked('[name=only]'), false);
  assert.equal(await jan.inputValue('dialog [name=device]'), 'Jans phone'); await jan.fill1({note: 'Hello, it is me <b>Jan</b>'}); await jan.shot('g7b-note'); await jan.ok(); await jan.text('gets a message'); await jan.shot('g8-asked'); assert.equal(await names(jan), 'Jan');
  await boss.text('wants to join Office'); assert.equal(await boss.textContent('.req q'), 'Hello, it is me <b>Jan</b>'); assert.match(await boss.textContent('.req small'), /Jans phone · managed by Jan S/); await boss.shot('g9-ask'); await boss.click('.req .yes'); await jan.text('You are in Office'); await jan.waitForTimeout(500);
  assert.equal(await names(jan), 'Jan,Roland,Stephan'); await jan.shot('g10-players'); await again(boss); assert.equal(await names(boss), 'Jan,Roland,Stephan');

  // a tablet without an account: it asks, the admin finds it in the inbox
  await use(tab, c); await tab.click('dialog button:has-text("Only play")'); await tab.shot('g10b-tablet'); await tab.ok(); assert(await tab.isVisible('dialog [name=device]'), 'no name, no way in'); await tab.fill1({device: 'Bar tablet', note: 'The one next to the board'}); await tab.ok(); await tab.text('gets a message'); await tab.click('dialog button:has-text("Close")'); await tab.text('Waiting for geistx'); await tab.shot('g11-waiting');
  await again(boss); assert(await boss.isVisible('nav .dot')); await boss.tab('settings'); await boss.shot('g12-settings'); await boss.click('[data-v="settings,inbox"]'); await boss.text('Bar tablet wants to play'); await boss.shot('g13-inbox'); await boss.click('.req .yes'); await boss.text('Nothing new');
  await again(tab); assert.equal(await names(tab), 'Jan,Roland,Stephan');
  await play(tab); await again(tab); assert.equal(sql('select count(*) from results'), '3', 'the tablet plays for the group'); await again(jan); assert.equal((await jan.store('results')).length, 3);
  await tab.tab('players'); await tab.click('.list li:has-text("Jan")'); await tab.click('dialog button:has-text("Manage")'); await tab.text('because of a group'); assert.equal(await tab.isVisible('dialog [data-act=resetp]'), false); await tab.shot('g14-group-player'); await tab.click('dialog button:has-text("Close")');

  // a phone from the time before groups: every player loaded with a password. It is offered the group, one tap, no code.
  sql("update players set pass_hash = extensions.crypt('play1', extensions.gen_salt('bf'))");
  const old = await phone('SM-A546B'); for (const n of ['Stephan', 'Roland', 'Jan']) { await old.tab('players'); await old.act('code'); await old.act('loadp'); await old.fill1({name: n, pass: 'play1'}); await old.ok(); await old.waitForSelector(`.list li:has-text("${n}")`); await shut(old); }
  await again(old); await old.text('Join Office'); await old.shot('g14b-offer'); assert.equal((await old.store('results')).length, 3); await old.click('.req .yes'); await old.fill1({device: 'Kitchen phone'}); await old.ok(); await old.text('gets a message'); await old.click('dialog button:has-text("Close")');
  assert.equal((await old.store('players')).filter(p => p.token).length, 3, 'plays on while waiting'); await again(boss); await boss.tab('settings'); await boss.click('[data-v="settings,inbox"]'); await boss.text('Kitchen phone wants to play'); await boss.click('.req .yes'); await boss.text('Nothing new');
  await again(old); assert.deepEqual((await old.store('players')).map(p => [p.name, p.token, p.group]).sort(), [['Jan', null, true], ['Roland', null, true], ['Stephan', null, true]].map(x => [x[0], undefined, true]), 'the group replaces the passwords'); assert.equal((await old.store('results')).length, 3);
  // renamed on the phone itself; a phone from an older version is asked for its name once, then the inbox reminds
  await old.tab('settings'); await old.click('[data-v="settings,general"]'); await old.act('pname'); await old.fill1({device: 'Hall phone'}); await old.ok(); await old.waitForSelector('li:has-text("Hall phone")'); await old.shot('g14c-name'); await again(boss);
  await old.evaluate(() => { const s = JSON.parse(localStorage['madhouse.settings']); delete s.phone; localStorage['madhouse.settings'] = JSON.stringify(s); }); await again(old); await old.text('Name this phone'); await old.shot('g14d-ask-name'); await old.click('dialog [data-act=closedlg]'); await again(old); assert.equal(await old.isVisible('dialog'), false); await old.tab('settings'); await old.click('[data-v="settings,inbox"]'); await old.click('[data-act=pname]'); await old.fill1({device: 'Hall phone'}); await old.ok(); await old.text('Nothing new');
  await boss.tab('players'); await boss.click('.chips button:has-text("Office")'); await boss.click('main [data-act=go2]'); await boss.shot('g14e-seats'); await boss.click('li:has-text("Hall phone") button'); await boss.click('dialog button:has-text("Take out")'); await boss.waitForTimeout(500); await again(old); assert.deepEqual([await names(old), (await old.store('results')).length], ['', 0], 'taken out: nothing stays'); await boss.tab('players'); await boss.click('.chips button:has-text("All")');

  // the tablet writes to the admin, the answer comes back; Jan becomes an admin and loses it again
  const page = async p => { await p.tab('players'); await p.click('.chips button:has-text("Office")'); await p.click('main [data-act=go2]'); };
  await again(tab); await page(tab); await tab.shot('g14f-member'); await tab.act('gnote'); await tab.fill1({text: 'Can we play <b>Cricket</b> on Friday?'}); await tab.shot('g14g-write'); await tab.ok(); await tab.text('Message sent');
  await again(boss); await page(boss); await boss.click('.list li:has-text("Jan")'); await boss.shot('g14h-jan'); await boss.click('dialog button:has-text("an admin")'); await boss.shot('g14i-make'); await boss.click('dialog button:has-text("Make admin")'); await boss.waitForSelector('.who .by:has-text("geistx, Jan S")');
  await again(jan); await jan.tab('settings'); await jan.click('[data-v="settings,inbox"]'); assert.equal(await jan.textContent('.req q'), 'Can we play <b>Cricket</b> on Friday?'); await jan.shot('g14j-note'); await jan.text('is new in Office').catch(() => jan.text('new in Office')); await jan.act('gnews'); await jan.waitForSelector('.bar .admin'); await jan.tab('settings'); await jan.click('[data-v="settings,inbox"]'); assert.equal(await jan.isVisible('[data-act=gnews]'), false, 'seen'); await jan.act('nreply'); await jan.fill1({text: 'Sure, at five!'}); await jan.ok(); await jan.text('Nothing new');
  await page(jan); await jan.waitForSelector('.bar .admin'); assert.equal(await jan.isVisible('[data-act=gdel]'), false); await jan.shot('g14k-deputy');
  await again(tab); await tab.tab('settings'); await tab.click('[data-v="settings,inbox"]'); await tab.text('Jan S answered'); await tab.shot('g14m-news'); await tab.act('nread'); await tab.text('Sure, at five!'); await tab.shot('g14l-answer'); await tab.ok(); await tab.waitForSelector('[data-act=nread]', {state: 'detached'}); await tab.text('Kitchen phone is new in Office'); await tab.act('gnews');
  await page(boss); await boss.click('.list li:has-text("Jan")'); await boss.click('dialog button:has-text("no longer")'); await boss.click('dialog button:has-text("Take back")'); await boss.waitForSelector('.who .by:text-is("geistx")'); await boss.tab('players'); await boss.click('.chips button:has-text("All")'); await again(jan); await jan.tab('players'); await jan.click('.chips button:has-text("All")');

  // Tom is not in the group: guest on Jan's phone. The game reaches both, a day later he is gone, the game stays.
  await account(tom, 'Tom S'); await player(tom, 'Tom'); await manage(tom, 'Tom'); await tom.shot('g15-manage'); await tom.act('guest'); const gc = await code(tom); await tom.shot('g16-guest');
  await use(jan, gc); await jan.text('plays along'); await jan.shot('g17-add-guest'); await jan.ok(); await jan.waitForSelector('li:has-text("Guest until")'); await jan.shot('g18-guest-here'); await tom.text('can play on the other phone now');
  await play(jan); await again(jan); assert.equal(sql('select count(*) from results'), '7'); await again(tom); assert.equal((await tom.store('results')).length, 4, 'whole match'); assert.equal(await names(tom), 'Tom');
  await play(jan); sql("update guests set until = now() + interval '1 second'"); await jan.waitForTimeout(1100); await again(jan); assert.equal(sql('select count(*) from results'), '11', 'played in time, uploaded late'); await again(jan); assert.equal(await names(jan), 'Jan,Roland,Stephan'); assert.equal((await jan.store('results')).length, 11, 'the matches stay');

  // one rating for everyone: Tom's phone never saw the first match, still it shows the same numbers as Jan's
  const elo = p => p.evaluate(async () => { const E = await import('./js/elo.js'), {R} = E.ratings(E.games(JSON.parse(localStorage['madhouse.results']))); return Object.values(R).map(r => r.toFixed(6)).sort(); });
  await again(tom); assert.deepEqual(await elo(tom), await elo(jan)); assert.equal((await elo(tom)).length, 4); assert((await jan.store('results')).length > (await tom.store('results')).length);

  // Roland takes over his player; his account comes from the same code
  await manage(boss, 'Roland'); await boss.act('give'); const rc = await code(boss); await boss.shot('g19-give');
  await use(roland, rc); await roland.text('Take over Roland'); await roland.shot('g20-take'); await roland.ok(); await roland.fill1({name: 'Roland R', pass: 'longsecret', pass2: 'longsecret', device: 'Rolands phone'}); await roland.ok(); await roland.text('Your recovery code'); await roland.ok(); await roland.text('will manage it'); await roland.ok(); await roland.text('has to confirm');
  await boss.text('takes over Roland'); await boss.shot('g21-confirm'); await boss.click('.req .yes'); await roland.text('You manage Roland now'); await roland.waitForTimeout(500); await roland.shot('g22-mine');
  assert.equal(await names(roland), 'Jan,Roland,Stephan', 'he is in the group with his player'); assert.equal((await roland.store('results')).length, 11);
  await again(boss); assert.deepEqual((await boss.store('players')).filter(p => p.mine).map(p => p.name), ['Stephan']); assert.equal(await names(boss), 'Jan,Roland,Stephan');

  // group page, filter, help
  // Stats and Records of one group
  await player(boss, 'Solo'); await boss.tab('stats'); assert.equal(await boss.locator('.chips button').count(), 4); await boss.click('.seg button:has-text("Office")'); assert.equal(await boss.locator('.chips button').count(), 3); await boss.shot('g22b-stats');
  await boss.tab('records'); await boss.shot('g22c-records'); await boss.tab('settings'); await boss.click('[data-v="settings,general"]'); await boss.click('[data-act=mygroup]:has-text("Office")'); await boss.shot('g22d-general');
  await again(boss); await boss.tab('stats'); assert.equal(await boss.locator('.chips button').count(), 3, 'remembered'); sql("delete from players where name = 'Solo'"); await boss.evaluate(() => { localStorage['madhouse.players'] = JSON.stringify(JSON.parse(localStorage['madhouse.players']).filter(p => p.name !== 'Solo')); }); await again(boss);
  await boss.tab('players'); await boss.shot('g23-all'); await boss.click('.chips button:has-text("Office")'); await boss.shot('g24-filter'); await boss.click('main [data-act=go2]'); await boss.text('4 phones'); await boss.shot('g25-group');
  await boss.click('.list li:has-text("Jan")'); await boss.shot('g26-member'); await boss.click('dialog button:has-text("Hand over")'); await boss.click('dialog button:has-text("Hand over")'); await boss.waitForSelector('.who .by:has-text("Jan S")'); assert.equal(await boss.isVisible('.bar .admin'), false); await boss.shot('g26b-not-admin');
  await boss.act('gleave'); await boss.click('dialog button:has-text("Leave")'); await boss.waitForTimeout(600); assert.equal(await names(boss), 'Stephan');
  await again(jan); await jan.tab('players'); await jan.click('.chips button:has-text("Office")'); await jan.click('main [data-act=go2]'); await jan.act('gkick'); await jan.click('dialog button:has-text("Take out")'); await jan.waitForTimeout(500); await again(tab); assert.deepEqual([await names(tab), (await tab.store('results')).length], ['', 0]);
  await jan.act('gdel').catch(async () => { await jan.tab('players'); await jan.click('.chips button:has-text("Office")'); await jan.click('main [data-act=go2]'); await jan.act('gdel'); }); await jan.click('dialog button:has-text("Delete")'); await jan.waitForTimeout(500); assert.equal(await names(jan), 'Jan'); assert.equal(sql('select count(*) from players'), '4'); assert.equal(sql('select count(*) from results'), '11');
  await boss.tab('settings'); await boss.click('[data-v=help]'); await boss.shot('g27-help'); await boss.evaluate(() => { document.querySelector('main').scrollTop = 9999; }); await boss.shot('g28-help');
  assert.deepEqual(errs, []); console.log('GROUP E2E OK'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
