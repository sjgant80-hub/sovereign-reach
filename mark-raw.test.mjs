// mark-raw.test.mjs — the two raw marks, pure. Run: node --test mark-raw.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import R, { strict, present, rawCounts } from './mark-raw.mjs';

test('present: the answer stands as a whole number or word, never inside a longer one', () => {
  assert.equal(present('the answer is 391', '391'), true);
  assert.equal(present('391', '391'), true);
  assert.equal(present('maybe 390, or 391, or 392', '391'), true, 'anywhere in the reply');
  assert.equal(present('3917', '391'), false, 'not the start of a longer number');
  assert.equal(present('1391', '391'), false, 'not the end of a longer number');
  assert.equal(present('39.1', '391'), false);
  assert.equal(present('answer: 42.25 exactly', '42.25'), true, 'a decimal answer matches whole');
  assert.equal(present('142.25', '42.25'), false, 'not inside a longer decimal');
  assert.equal(present('42.250', '42.25'), false);
  assert.equal(present('YES', 'yes'), true, 'case does not matter');
  assert.equal(present('yesterday', 'yes'), false, 'not inside a longer word');
  assert.equal(present('none of them', 'no'), false);
  assert.equal(present('no', 'no'), true);
  assert.equal(present('it is greater than that', 'greater'), true);
  assert.equal(present('1a2b3c4d is the hash', '1a2b3c4d'), true);
  assert.equal(present('1a2b3c4de is the hash', '1a2b3c4d'), false);
});

test('present: empty or missing never matches, and nothing throws', () => {
  assert.equal(present('anything', ''), false);
  assert.equal(present('', '5'), false);
  assert.equal(present(null, '5'), false);
  assert.equal(present('5', null), false);
  assert.equal(present(undefined, undefined), false);
  assert.equal(R.present(5, 5), true, 'numbers are read as their text');
});

test('strict: only when the first line, on its own, is the answer', () => {
  assert.equal(strict('391', '391'), true);
  assert.equal(strict('  391  ', '391'), true, 'spaces do not count');
  assert.equal(strict('391\nbecause 17 times 23 is 391', '391'), true, 'only the first line is read');
  assert.equal(strict('The answer is 391', '391'), false, 'words around the answer fail the strict mark');
  assert.equal(strict('= 391', '391'), false);
  assert.equal(strict('yes', 'yes'), true);
  assert.equal(strict('', '5'), false);
});

test('rawCounts: both marks per body, straight from a record of replies', () => {
  const rec = { raw: { 'm': { a: 'the answer is 5', b: '7', c: 'nope, 9 maybe' } }, expected: { a: '5', b: '7', c: '9' } };
  assert.deepEqual(rawCounts(rec), { m: { strict: 1, present: 3 } });
  const two = { raw: { x: { a: '5' }, y: { a: 'it is 5' } }, expected: { a: '5' } };
  assert.deepEqual(rawCounts(two), { x: { strict: 1, present: 1 }, y: { strict: 0, present: 1 } });
});
