import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEAT_MIN, loaded, order } from './chambers.mjs';

test('a chamber is loaded with no record, and until it has fired SEAT_MIN shots', () => {
  assert.equal(loaded(undefined), true);
  assert.equal(loaded({ shots: SEAT_MIN - 1, misfires: SEAT_MIN - 1 }), true);
});
test('at SEAT_MIN shots: exactly half misfires stays loaded, more than half is unloaded', () => {
  assert.equal(loaded({ shots: 4, misfires: 2 }), true);
  assert.equal(loaded({ shots: 4, misfires: 3 }), false);
  assert.equal(loaded({ shots: 10, misfires: 5 }), true);
  assert.equal(loaded({ shots: 10, misfires: 6 }), false);
});
test('order rotates the starting chamber with the task number and wraps', () => {
  const c = ['a', 'b', 'c'];
  assert.deepEqual(order(0, c, {}, false), ['a', 'b', 'c']);
  assert.deepEqual(order(1, c, {}, false), ['b', 'c', 'a']);
  assert.deepEqual(order(5, c, {}, false), ['c', 'a', 'b']);
});
test('with seats on an unloaded chamber is skipped; with seats off it still fires', () => {
  const c = ['a', 'b', 'c'], recs = { b: { shots: 4, misfires: 4 } };
  assert.deepEqual(order(0, c, recs, true), ['a', 'c']);
  assert.deepEqual(order(1, c, recs, true), ['c', 'a']);
  assert.deepEqual(order(0, c, recs, false), ['a', 'b', 'c']);
});
test('garbage never throws', () => {
  for (const g of [null, undefined, 3, 'x', {}, [], NaN]) {
    assert.doesNotThrow(() => loaded(g));
    assert.doesNotThrow(() => order(g, g, g, g));
  }
  assert.deepEqual(order(-1, ['a', 'b'], null, true), ['b', 'a']);   // -1 wraps to the last chamber
  assert.deepEqual(order(1.5, ['a', 'b'], null, false), ['a', 'b']);
});
