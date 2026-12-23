import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = globalThis; globalThis.localStorage = {getItem: () => null, setItem() {}};
const {parse, offer, loud, close} = await import('../www/js/update.js');

test('release → build and notes', () => {
  const r = {tag_name: 'build-70', body: '**Darts**\n- New: **big** thing\n- Fix\n\ntext', assets: [{name: 'Madhouse.apk'}]};
  assert.deepEqual(parse(r), {build: 70, important: false, notes: ['New: big thing', 'Fix']});
  assert.equal(parse({...r, assets: [{name: 'Madhouse.aab'}]}), null);
  assert.equal(parse({...r, tag_name: 'v1'}), null);
  assert.equal(parse({...r, body: '**Important**\n- x'}).important, true);
  assert.equal(parse(null), null);
});
test('inbox: any newer build; banner: important, or after a week, until closed', () => {
  assert.ok(offer({build: 70}, 69));
  assert.equal(offer({build: 70}, 70), null);
  assert.equal(offer({}, 69), null);
  const now = Date.now(), day = 864e5;
  assert.equal(loud(null), false);
  assert.equal(loud({since: now - 6 * day}, now), false);
  assert.equal(loud({since: now - 8 * day}, now), true);
  assert.equal(loud({since: now, important: true}, now), true);
  close();
  assert.equal(loud({since: now, important: true}, now), false);
  assert.equal(loud({since: now, important: true}, now + day), true);
});
