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

import { ladder, sameCall, remember } from './chambers.mjs';
const T = (tool, answer, extra = {}) => ({ ok: true, via: 'tool', tool, answer, args: [1, 2], ...extra });

test('the ladder always starts at the first chamber and skips unloaded ones only with seats on', () => {
  const c = ['s', 'm', 'l'], recs = { s: { shots: 6, misfires: 5 } };
  assert.deepEqual(ladder(c, {}, false), ['s', 'm', 'l']);
  assert.deepEqual(ladder(c, recs, true), ['m', 'l']);
  assert.deepEqual(ladder(c, recs, false), ['s', 'm', 'l']);
});
test('sameCall: same tool and same answer agree; anything else does not', () => {
  assert.equal(sameCall(T('add', 5), T('add', '5')), true);
  assert.equal(sameCall(T('add', 5), T('add', 6)), false);
  assert.equal(sameCall(T('add', 5), T('multiply', 5)), false);
  assert.equal(sameCall(T('add', 5), { ok: false, via: 'tool', tool: 'add', answer: 5 }), false);
  assert.equal(sameCall({ ok: false, via: 'tool', tool: 'add', answer: 5 }, T('add', 5)), false);
  assert.equal(sameCall(T('add', 5), { ok: true, via: 'direct', tool: 'add', answer: 5 }), false);
  assert.equal(sameCall({ ok: true, via: 'direct', tool: 'add', answer: 5 }, T('add', 5)), false);
  assert.equal(sameCall(null, T('add', 5)), false);
  assert.equal(sameCall(T('add', 5), null), false);
});
test('remember writes the call back only for a real, passed tool shot', () => {
  assert.deepEqual(remember('What is 1 plus 2?', T('add', 3)), { q: 'What is 1 plus 2?', call: 'TOOL: add(1, 2)' });
  assert.equal(remember('', T('add', 3)), null);
  assert.equal(remember(7, T('add', 3)), null);
  assert.equal(remember('q', null), null);
  assert.equal(remember('q', T('add', 3, { ok: false })), null);
  assert.equal(remember('q', T('add', 3, { via: 'direct' })), null);
  assert.equal(remember('q', T('add', 3, { args: 'x' })), null);
});
