import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = globalThis; globalThis.localStorage = {getItem: () => null, setItem() {}};
const {parse, offer} = await import('../www/js/update.js');

test('release → build and notes', () => {
  const r = {tag_name: 'build-70', body: '**Darts**\n- New: **big** thing\n- Fix\n\ntext', assets: [{name: 'Madhouse.apk'}]};
  assert.deepEqual(parse(r), {build: 70, notes: ['New: big thing', 'Fix']});
  assert.equal(parse({...r, assets: [{name: 'Madhouse.aab'}]}), null);
  assert.equal(parse({...r, tag_name: 'v1'}), null);
  assert.equal(parse(null), null);
});
test('banner only for a newer build that was not put off', () => {
  assert.ok(offer({build: 70}, 69));
  assert.equal(offer({build: 70}, 70), null);
  assert.equal(offer({build: 70, skip: 70}, 69), null);
  assert.ok(offer({build: 71, skip: 70}, 69));
  assert.equal(offer({}, 69), null);
});
