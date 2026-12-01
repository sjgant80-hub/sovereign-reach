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

import { recall } from './chambers.mjs';
const mem = (q, call = 'TOOL: x()') => ({ q, call });

test('recall picks the remembered calls that share the most words with the question, best first', () => {
  const m = [mem('what day was it'), mem('what is nine times seven'), mem('is nine a prime'), mem('what is six times seven')];
  assert.deepEqual(recall(m, 'what is two times seven', 2).map((x) => x.q), ['what is nine times seven', 'what is six times seven']);
  assert.deepEqual(recall(m, 'what is two times seven', 4).map((x) => x.q), ['what is nine times seven', 'what is six times seven', 'what day was it', 'is nine a prime']);
  assert.deepEqual(recall([mem('a b'), mem('a b c'), mem('a')], 'a b c d', 3).map((x) => x.q), ['a b c', 'a b', 'a'], 'three different scores, out of order in the memory');
  assert.equal(recall(m, 'what is two times seven', 2)[0], m[1], 'the remembered call itself is handed back, not a copy');
});

test('recall keeps the memory\'s own order between equal scores, and stops at k', () => {
  const m = [mem('add one'), mem('add two'), mem('add three')];
  assert.deepEqual(recall(m, 'add nine', 2).map((x) => x.q), ['add one', 'add two']);
  assert.deepEqual(recall(m, 'add nine', 0), []);
  assert.equal(recall(m, 'add nine', 1).length, 1);
  assert.equal(recall(m, 'add nine').length, 3, 'with no k, all of it');
});

test('recall never uses a memory of the very same question', () => {
  const m = [mem('what is two times seven'), mem('what is six times seven')];
  assert.deepEqual(recall(m, 'what is two times seven', 4).map((x) => x.q), ['what is six times seven']);
});

test('recall counts words whatever their case, and ignores digits and marks', () => {
  const m = [mem('zebra 17 23 ?!'), mem('IS 1009 PRIME')];
  assert.deepEqual(recall(m, 'is 17 prime?', 1).map((x) => x.q), ['IS 1009 PRIME'], 'shared words win; shared digits count for nothing');
  assert.deepEqual(recall([mem('nothing shared'), mem('Prime')], 'PRIME', 1).map((x) => x.q), ['Prime']);
  assert.deepEqual(recall([mem('cat cat cat dog'), mem('cat bird fish')], 'cat bird', 1).map((x) => x.q), ['cat bird fish'], 'a word said three times counts once');
});

test('recall skips what is not a remembered call, and never throws', () => {
  const good = mem('add two');
  assert.deepEqual(recall([null, undefined, 7, 'add', {}, { q: 5 }, { q: null }, good], 'add nine', 9), [good]);
  for (const bad of [null, undefined, 7, 'memory', {}, { length: 2 }]) assert.deepEqual(recall(bad, 'add nine', 3), []);
  assert.deepEqual(recall([good], null, 3), [good]);
  assert.deepEqual(recall([good], 1234, 3), [good], 'a question with no word in it still gets the memory, in order');
  assert.deepEqual(recall([], 'add', 3), []);
});
