// Started by account.e2e.sh.
const {chromium} = require('playwright'), {execSync} = require('child_process'), assert = require('assert/strict');
const sql = q => execSync(`${process.env.DB} -c "${q}"`).toString().trim();
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async name => {
    const c = await b.newContext({viewport: {width: 393, height: 780}, deviceScaleFactor: 2, serviceWorkers: 'block', userAgent: `Mozilla/5.0 (Linux; Android 16; ${name} Build/X) Chrome/140 Mobile`}), p = await c.newPage();
    p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    await c.route(/supabase\.co\/rest\/v1/, async r => { const q = r.request(), u = q.url().replace(/.*\/rest\/v1/, 'http://127.0.0.1:5488'); const a = await fetch(u, {method: q.method(), body: q.postData() || undefined, headers: {'Content-Type': 'application/json'}}); await r.fulfill({status: a.status, contentType: 'application/json', body: await a.text()}); });
    await p.goto('http://127.0.0.1:5487/');
    p.shot = async n => { await p.waitForTimeout(250); if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/${n}.png`}); };
    p.act = a => p.click(`[data-act=${a}]`);
    p.tab = v => p.click(`nav [data-v=${v}]`);
    p.fill1 = async o => { for (const [k, v] of Object.entries(o)) await p.fill(`dialog [name=${k}]`, v); };
    p.ok = () => p.click('dialog button.primary');
    p.text = s => p.waitForSelector(`text=${s}`, {timeout: 8000});
    p.store = k => p.evaluate(k => JSON.parse(localStorage['madhouse.' + k] || 'null'), k);
    return p;
  };
  const [one, two] = [await phone('Pixel 8'), await phone('SM-S921B')];

  // a profile loaded with its password before there was an account, one that is only on this phone
  await one.tab('players'); await one.act('loadp'); await one.fill1({name: 'Roland', pass: 'play1'}); await one.ok(); await one.text('Roland loaded');
  await one.act('newp'); await one.shot('0-new-player-no-account'); await one.fill1({name: 'Mia'}); await one.ok(); await one.waitForSelector('dialog', {state: 'hidden'});

  await one.tab('settings'); await one.shot('1-settings'); await one.click('main [data-v=account]'); await one.shot('1b-account'); await one.act('acnew'); await one.shot('2-create');
  await one.fill1({name: 'Stephan', pass: 'longsecret', pass2: 'longsecert', code: 'WRONG'}); await one.ok(); await one.text('are not the same'); await one.shot('2b-typo'); await one.fill1({pass2: 'longsecret'}); await one.ok(); await one.text('not valid');
  await one.fill1({code: 'test-code'}); await one.ok(); await one.text('Your recovery code'); await one.shot('3-recovery');
  const rec = await one.textContent('.code'); await one.keyboard.press('Escape'); assert(await one.isVisible('.code'), 'the recovery code must not close by accident');
  await one.ok();

  // today's profiles are assigned; the phone takes them over and forgets the token
  sql("update players set account_id = (select id from accounts)"); await one.reload(); await one.waitForTimeout(500);
  assert.deepEqual((await one.store('players')).map(p => [p.name, !!p.mine, !!p.token]), [['Roland', true, false], ['Mia', false, false]]);
  await one.tab('players'); await one.click('li:has-text("Mia")'); await one.click('dialog button:has-text("Manage")'); await one.act('cloudify'); await one.ok(); await one.text('Cloud profile created');
  await one.act('newp'); await one.shot('4-new-player'); await one.fill1({name: 'Tom'}); await one.ok(); await one.waitForSelector('li:has-text("Tom")');
  await one.click('li:has-text("Tom")'); await one.click('dialog button:has-text("Manage")'); await one.shot('5-manage'); await one.act('ppass'); await one.fill1({pass: 'tompass'}); await one.ok(); await one.text('Password saved');

  // a game counts for managed profiles without any token
  await one.evaluate(() => { const ps = JSON.parse(localStorage['madhouse.players']), id = crypto.randomUUID(); localStorage['madhouse.results'] = JSON.stringify(ps.map((p, i) => ({game_id: id, player_id: p.id, mode: 'x01', played_at: new Date().toISOString(), won: !i, stats: {names: {}}}))); });
  await one.reload(); await one.waitForTimeout(600); assert.equal(sql('select count(*) from results'), '3');

  // second phone by QR code
  await one.tab('settings'); await one.shot('6-settings-signed-in'); for (const v of ['general', 'darts', 'kicker']) { await one.click(`main [data-v="settings,${v}"]`); await one.shot(`6-${v}`); await one.click('.bar [data-act=go]'); } await one.click('main [data-v=feedback]'); await one.shot('6-feedback'); await one.click('.bar [data-act=go]'); await one.click('main [data-v=account]'); await one.shot('6-account'); await one.act('aclink'); await one.waitForSelector('.qr svg'); await one.shot('8-qr');
  const code = (await one.textContent('.link small b')).replace(/ /g, '');
  await two.tab('settings'); await two.click('main [data-v=account]'); await two.act('aclinked'); await two.shot('7-type'); await two.click('dialog [data-act=closedlg]'); await two.act('acin'); await two.shot('7-sign-in'); await two.click('dialog [data-act=closedlg]');
  await two.evaluate(c => { const el = document.createElement('i'); el.dataset.act = 'aclinked'; el.dataset.code = c; el.id = 'fake'; document.querySelector('main').append(el); el.click(); }, code);   // what openLink does in the app
  await two.shot('9-new-phone'); assert.equal(await two.inputValue('dialog [name=device]'), 'SM-S921B'); await two.ok(); await two.text('Almost there'); await two.shot('10-waiting');
  await one.text('Is this your new phone'); await one.shot('11-allow'); await one.ok(); await one.text('is ready'); await one.shot('11b-ready'); await one.click('dialog button.ghost');
  await two.text('Signed in as Stephan'); await two.waitForTimeout(500); await two.shot('12-account');
  assert.deepEqual((await two.store('players')).map(p => p.name).sort(), ['Jan', 'Mia', 'Roland', 'Tom']); assert.equal((await two.store('results')).length, 3);

  // sign it out from the first phone: profiles and results leave it, results that were not uploaded wait
  await two.evaluate(() => { const r = JSON.parse(localStorage['madhouse.results']); r.push({...r[0], game_id: crypto.randomUUID(), synced: undefined}); localStorage['madhouse.results'] = JSON.stringify(r); });
  await one.waitForSelector('[data-act=acdev]'); await one.act('acdev'); await one.click('dialog button.danger'); await one.waitForTimeout(400);
  await two.reload(); await two.waitForTimeout(600);
  assert.equal(await two.store('account'), null); assert.deepEqual(await two.store('players'), []); assert.equal((await two.store('results')).length, 1);

  // recovery code on the second phone: the first one is out, the waiting result is uploaded
  await two.tab('settings'); await two.click('main [data-v=account]'); await two.act('acin'); await two.act('aclost'); await two.fill1({name: 'stephan', code: rec, pass: 'secondsecret', pass2: 'secondsecret'}); await two.ok(); await two.text('Your recovery code'); await two.ok(); await two.waitForTimeout(600);
  assert.equal(sql('select count(*) from results'), '4'); await one.reload(); await one.waitForTimeout(500); assert.equal(await one.store('account'), null);
  await two.act('acpass'); await two.fill1({old: 'secondsecret', pass: 'thirdsecret', pass2: 'thirdsecret'}); await two.ok(); await two.text('Password changed');
  await two.act('acout'); await two.click('dialog button.danger'); await two.waitForTimeout(500); assert.deepEqual(await two.store('players'), []); assert.equal(sql('select count(*) from players'), '4'); await two.click('main [data-v=account]');
  await two.act('acin'); await two.fill1({name: 'Stephan', pass: 'thirdsecret'}); await two.ok(); await two.text('Signed in as Stephan'); await two.waitForTimeout(400);
  await two.act('acdel'); await two.shot('13-delete'); await two.fill1({pass: 'thirdsecret'}); await two.click('dialog button.danger'); await two.text('Account deleted'); assert.equal(sql('select count(*) from players'), '0');
  assert.deepEqual(errs, []); console.log('ACCOUNT E2E OK'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
