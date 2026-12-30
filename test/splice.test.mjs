import test from 'node:test';
import assert from 'node:assert/strict';
import {tidy, plan} from '../www/js/splice.js';

const R = 1000, clip = (...p) => Float32Array.from(p.flatMap(([sec, v]) => Array.from({length: sec * R}, (_, i) => i % 2 ? v : -v)));   // [seconds, level] …
const near = (a, b) => assert.ok(Math.abs(a - b) < .03, `${a} ≈ ${b}`), len = p => p.reduce((a, [x, y]) => a + y - x, 0);

test('silence around a clip is cut, a long pause inside shortened', () => {
  const x = clip([.5, 0], [.4, .5], [.8, 0], [.3, .5], [.9, 0]);
  near(len(tidy(x, R, true).parts), .4 + .16 + .3 + .07); assert.equal(tidy(x, R, true).parts.length, 2);
  near(len(tidy(x, R, false).parts), .4 + .8 + .3 + .07);   // a remark keeps its pause
  assert.deepEqual(tidy(clip([1, 0]), R).parts, []);
});
test('the parts follow each other, quiet ones are lifted without clipping', () => {
  const p = plan([clip([.3, 0], [.5, .8], [.6, 0]), clip([.5, .2], [.4, 0]), clip([.5, .8])], R, 2);
  near(p[1].at, p[0].len + .07); near(p[2].at, p[1].at + p[1].len + .3);
  assert.equal(p[0].gain, 1); near(p[1].gain, 3); assert.ok(p[1].gain * .2 <= 1);
});
