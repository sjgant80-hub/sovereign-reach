// saving.test.mjs — the buyer's sum. Run: node --test saving.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import S, { measured, saving } from './saving.mjs';

const RUN = { seeds: [1, 2, 3], n: 32, summary: { bigShots: { A: 96, D: 18 }, shots: { A: 96, D: 210 }, right: { A: 96, D: 95 }, unfinished: { A: 0, D: 1 }, wrongPassed: { A: 0, D: 2 } } };
const M = { tasks: 96, bigBefore: 96, bigAfter: 18, smallAfter: 192, rightBefore: 96, rightAfter: 95, unanswered: 1, wrongAfter: 2 };

test('measured reads the counts of the two set-ups out of a run', () => {
  assert.deepEqual(measured(RUN), M);
  assert.deepEqual(S.measured(RUN), M);
});

test('measured of the real round 2 file matches the totals in that file', () => {
  const run = JSON.parse(readFileSync(new URL('./runs/revolver2-20261205_20261206_20261207.json', import.meta.url), 'utf8'));
  const m = measured(run);
  assert.equal(m.tasks, run.seeds.length * run.n);
  assert.equal(m.bigBefore, run.summary.bigShots.A);
  assert.equal(m.bigAfter + m.smallAfter, run.summary.shots.D);
});

test('measured refuses what is not a run', () => {
  for (const bad of [null, undefined, 7, 'x', {}, { summary: {} }, { summary: RUN.summary, seeds: 'abc', n: 32 }, { summary: RUN.summary, seeds: [1], n: 0 }, { summary: RUN.summary, seeds: [1], n: -4 }, { summary: RUN.summary, seeds: [1] }]) assert.equal(measured(bad), null);
});

test('saving applies the measured share to a buyer\'s own numbers', () => {
  assert.deepEqual(saving(9600, 0.5, M), { ok: true, bigBefore: 9600, bigAfter: 1800, small: 19200, costBefore: 4800, costAfter: 900, saved: 3900 });
  assert.deepEqual(S.saving('9600', '0.5', M), saving(9600, 0.5, M), 'typed numbers are read as numbers');
  assert.deepEqual(saving(0, 3, M), { ok: true, bigBefore: 0, bigAfter: 0, small: 0, costBefore: 0, costAfter: 0, saved: 0 });
  assert.deepEqual(saving(100, 0, M), { ok: true, bigBefore: 100, bigAfter: 19, small: 200, costBefore: 0, costAfter: 0, saved: 0 });
});

test('saving rounds calls to whole calls and money to two places', () => {
  const r = saving(10, 0.333, M);            // 10 before; 10 × 18 / 96 = 1.875 → 2; small 20
  assert.deepEqual(r, { ok: true, bigBefore: 10, bigAfter: 2, small: 20, costBefore: 3.33, costAfter: 0.67, saved: 2.66 });
  assert.equal(saving(8, 1, M).bigAfter, 2, '8 × 18 / 96 = 1.5 rounds up to 2');
  assert.equal(saving(7, 1, M).bigAfter, 1, '7 × 18 / 96 = 1.3125 rounds down to 1');
  assert.equal(saving(3, 0.125, { ...M, bigBefore: 96 }).costBefore, 0.38, '0.375 rounds to 0.38');
  assert.equal(saving(96, 0.111, { ...M, bigBefore: 48, bigAfter: 96 }).saved, -5.33, 'a set-up that needs more big calls shows a loss, not a saving');
});

test('saving refuses what is not a plain number, and says why', () => {
  assert.deepEqual(saving(100, 1, null), { ok: false, why: 'no measured run to work from' });
  assert.deepEqual(saving(100, 1, { ...M, tasks: 0 }), { ok: false, why: 'no measured run to work from' });
  assert.deepEqual(saving(100, 1, { ...M, tasks: -96 }), { ok: false, why: 'no measured run to work from' });
  for (const bad of ['', '  ', 'lots', NaN, Infinity, -1, null, undefined, {}, [], true]) {
    assert.deepEqual(saving(bad, 1, M), { ok: false, why: 'questions a month must be a number, 0 or more' }, 'questions: ' + String(bad));
    assert.deepEqual(saving(100, bad, M), { ok: false, why: 'the cost of one call must be a number, 0 or more' }, 'cost: ' + String(bad));
  }
  assert.equal(saving(-0.0001, 1, M).ok, false);
  assert.equal(saving(1, -0.0001, M).ok, false);
});
