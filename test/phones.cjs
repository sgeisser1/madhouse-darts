// Phones (browsers) for the tests started by account.e2e.sh.
const {chromium} = require('playwright'), {execSync} = require('child_process');
exports.sql = q => execSync(`${process.env.DB} -c "${q}"`).toString().trim();
exports.start = async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async name => {
    const c = await b.newContext({viewport: {width: 393, height: 780}, deviceScaleFactor: 2, serviceWorkers: 'block', userAgent: `Mozilla/5.0 (Linux; Android 16; ${name} Build/X) Chrome/140 Mobile`}), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    await c.route(/supabase\.co\/rest\/v1/, async r => { const q = r.request(), u = q.url().replace(/.*\/rest\/v1/, `http://127.0.0.1:${process.env.REST || 5488}`); const a = await fetch(u, {method: q.method(), body: q.postData() || undefined, headers: {'Content-Type': 'application/json'}}); await r.fulfill({status: a.status, contentType: 'application/json', body: await a.text()}); });
    await p.goto(`http://127.0.0.1:${process.env.WEBP || 5487}/`);
    p.shot = async n => { await p.waitForTimeout(250); if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/${n}.png`}); };
    p.act = a => p.click(`[data-act=${a}]`);
    p.tab = v => p.click(`nav [data-v=${v}]`);
    p.fill1 = async o => { for (const [k, v] of Object.entries(o)) await p.fill(`dialog [name=${k}]`, v); };
    p.ok = () => p.click('dialog button.primary');
    p.text = s => p.waitForSelector(`text=${s}`, {timeout: 8000});
    p.store = k => p.evaluate(k => JSON.parse(localStorage['madhouse.' + k] || 'null'), k);
    return p;
  };
  return {b, errs, phone};
};
