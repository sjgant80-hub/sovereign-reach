// tasks.test.mjs — the task maker. Plain script: any failed check throws.
import assert from 'node:assert/strict';
import { tonight, pick, rng } from './tasks.mjs';
import { TOOLS, resolve, mark } from './kernel.mjs';

let n = 0;
const ok = (c, what) => { assert.ok(c, what); n++; };

console.log('=== tasks are made fresh, and every answer is the tool’s own output ===');
{
  const t = tonight(20261201, 40);
  ok(t.length === 40, 'asks for 40, gets 40');
  ok(t.every((x) => x.q && x.tool && TOOLS[x.tool] && Array.isArray(x.args)), 'each task has a question and a real tool');
  // the floor is never hand-typed: re-running the tool must reproduce the stored answer exactly
  ok(t.every((x) => TOOLS[x.tool].run(...x.args) === x.answer), '⚑ every stored answer re-derives from the tool');
  // a model that reaches for the named tool with the given args always scores right — the ceiling is reachable
  ok(t.every((x) => mark(resolve(`TOOL: ${x.tool}(${x.args.map((a) => JSON.stringify(a)).join(', ')})`), x.answer).right), 'the right reach always marks right');
}
console.log('=== same seed, same tasks; different seed, different tasks ===');
{
  const a = tonight(1, 20), b = tonight(1, 20), c = tonight(2, 20);
  ok(JSON.stringify(a) === JSON.stringify(b), 'a seed replays byte for byte');
  ok(JSON.stringify(a) !== JSON.stringify(c), 'another seed is a different set');
  ok(new Set(a.map((x) => x.tool)).size >= 5, 'a set reaches across several tools, not one');
}
console.log('=== pick: both ends of the range are reachable, and a one-point range is exact ===');
{
  const r = rng(12345);
  let lo = 99, hi = -1;
  for (let i = 0; i < 2000; i++) { const v = pick(r, 0, 9); lo = Math.min(lo, v); hi = Math.max(hi, v); ok(Number.isInteger(v) && v >= 0 && v <= 9, 'in range'); n -= 1; }
  n += 1;
  ok(lo === 0 && hi === 9, '⚑ pick reaches both 0 and 9 — the +1 makes the top inclusive (a -1 would never reach 9)');
  for (let i = 0; i < 50; i++) ok(pick(rng(i), 5, 5) === 5, 'a single-point range [5,5] is always exactly 5');
  n -= 49;
}
console.log('=== ids and defaults ===');
{
  ok(tonight(7).length === 30, 'the default is 30');
  ok(tonight(7).every((x, i) => x.id === `7-${i + 1}`), 'ids carry the seed and the index');
  ok(tonight('bad').length === 30 && tonight(undefined).length === 30, 'a bad seed still makes a full set');
  // a seed that is not a number falls back to seed 1 (|| 1), so the CONTENT is seed 1's — not seed 0/NaN's. (ids carry the raw seed, so compare without them.)
  const body = (ts) => ts.map(({ id, ...rest }) => rest);
  ok(JSON.stringify(body(tonight('bad'))) === JSON.stringify(body(tonight(1))), '⚑ a non-number seed falls back to 1: same tasks as seed 1');
  ok(JSON.stringify(body(tonight(undefined))) === JSON.stringify(body(tonight(1))), 'undefined falls back to 1 too');
  ok(JSON.stringify(body(tonight(1))) !== JSON.stringify(body(tonight(2))), 'and seed 1 is not seed 2');
}
console.log(`\n✓ ALL PASS — ${n} checks`);
