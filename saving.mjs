// saving.mjs — a buyer's own numbers, set against one measured run. Pure: no model, no clock, no network.
//
//   measured(run)                 → what round 2 counted: { tasks, bigBefore, bigAfter, smallAfter, rightBefore,
//                                   rightAfter, unanswered, wrongAfter } — one big model on every question, against
//                                   "two models must agree, smallest first"
//   saving(tasks, costPerCall, m) → the same share applied to `tasks` questions a month at the buyer's own cost for
//                                   one big-model call. Refuses, with a reason, anything that is not a plain number.
// It says what the run counted. It does not promise the share holds for other work: the page says so beside it.
const num = (x) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN);
const pence = (x) => Math.round(x * 100) / 100;

export function measured(run) {
  const s = run && run.summary;
  if (!s || !Array.isArray(run.seeds) || !(run.n > 0)) return null;
  const tasks = run.seeds.length * run.n;
  return { tasks, bigBefore: s.bigShots.A, bigAfter: s.bigShots.D, smallAfter: s.shots.D - s.bigShots.D, rightBefore: s.right.A, rightAfter: s.right.D, unanswered: s.unfinished.D, wrongAfter: s.wrongPassed.D };
}

export function saving(tasks, costPerCall, m) {
  const t = num(tasks), c = num(costPerCall);
  if (!m || !(m.tasks > 0)) return { ok: false, why: 'no measured run to work from' };
  if (!Number.isFinite(t) || t < 0) return { ok: false, why: 'questions a month must be a number, 0 or more' };
  if (!Number.isFinite(c) || c < 0) return { ok: false, why: 'the cost of one call must be a number, 0 or more' };
  const before = Math.round((t * m.bigBefore) / m.tasks), after = Math.round((t * m.bigAfter) / m.tasks);
  return { ok: true, bigBefore: before, bigAfter: after, small: Math.round((t * m.smallAfter) / m.tasks), costBefore: pence(before * c), costAfter: pence(after * c), saved: pence(before * c - after * c) };
}

export default { measured, saving };
