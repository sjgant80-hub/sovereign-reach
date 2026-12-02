// mark-raw.mjs — the two ways a bare model's answer is marked. Pure, and gated like a kernel.
//
// STRICT  the run file's own mark: the model's first line, on its own, must be the answer. Wording around the
//         answer fails it. This UNDER-counts a bare model, so it flatters the system's lift.
// PRESENT the fair mark: the checked answer stands in the reply as a whole number or word — not part of a longer
//         number or word, so "391" does not match inside "3917" or "39.1", and "no" does not match inside "none".
//
// The page leads with PRESENT (the smaller, honest lift) and shows the STRICT numbers beside it. remark.mjs
// replays the kept replies into a public record; this file re-marks them, so proof.mjs and any stranger agree.
import { resolve, mark } from './kernel.mjs';

const norm = (x) => String(x == null ? '' : x).trim().toLowerCase();

export function strict(reply, expected) {
  return mark(resolve('ANSWER: ' + reply, { allowDirect: true }), expected).right;
}

export function present(reply, expected) {
  const e = norm(expected);
  if (e === '') return false;
  const esc = e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^0-9a-z.])${esc}([^0-9a-z.]|$)`, 'i').test(' ' + norm(reply) + ' ');
}

// rawCounts(record) — both marks per body, straight from a record of replies. { body: { strict, present } }.
export function rawCounts(record) {
  const out = {};
  for (const b of Object.keys(record.raw)) {
    let s = 0, p = 0;
    for (const [id, reply] of Object.entries(record.raw[b])) { if (strict(reply, record.expected[id])) s++; if (present(reply, record.expected[id])) p++; }
    out[b] = { strict: s, present: p };
  }
  return out;
}

export default { strict, present, rawCounts };
