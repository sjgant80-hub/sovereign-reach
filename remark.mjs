// remark.mjs — THE RE-MARK. Makes round 3 re-runnable by a stranger, with no model and no cache.
//
// The committed run file stores, for each estate row, only WHICH chamber passed — not what the model said. So a
// reader cannot work out "93 right" or "79 in the system" for themselves; they must trust the number. This tool
// closes that. It REPLAYS round 3 from the kept calls (streamed to disk during the run) with no model asked, and
// writes every reply into a PUBLIC record (runs/replies-...json). Then anyone can re-derive every count from that
// record alone — `verify` does it here, and the page's proof.mjs reads the same record.
//
//   node remark.mjs          extract the kept replies from the cache into the public record
//   node remark.mjs verify   re-derive every count from the public record alone (no cache, no model) and check
//                            it matches the committed run file. Exit 1 on any drift. CI runs this; so can a stranger.
//
// Raw is also re-marked two ways. The run file marks a bare model STRICTLY — its first line must be the answer and
// nothing else — which flatters the lift. PRESENT is the fair mark: the checked answer appears in the reply as a
// whole number or word. Both are reported; the page leads with the fair one.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { strict, present, rawCounts } from './mark-raw.mjs';
import { runArm } from './revolver2.mjs';
import { callKey } from './ollama.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const at = (p) => join(HERE, p);
const SEEDS = [20261205, 20261206, 20261207];
const N = 32;
const BODIES = ['qwen2.5:0.5b', 'llama3.2:1b', 'qwen2.5:7b'];
const RAW_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';
export const CACHE = 'runs/calls-cache.json';
export const REPLIES = 'runs/replies-revolver3-20261205_20261206_20261207.json';
export const RUNFILE = 'runs/revolver3-20261205_20261206_20261207.json';
// the bigger model (14B), run later on the same questions: its own replies record, re-checked the same way
const BIG = 'qwen2.5:14b';
export const BIGFILE = 'runs/bigger-20261205_20261206_20261207.json';
export const BIGREPLIES = 'runs/replies-bigger-20261205_20261206_20261207.json';

// the seeded memory, built exactly as round 3 built it (from the morning head run)
function seedMemory() {
  const src = JSON.parse(readFileSync(at('runs/20261202.json'), 'utf8'));
  return src.tasks.filter((t) => t.small.via === 'tool' && t.small.right).map((t) => ({ q: t.q, call: t.small.reply.split('\n')[0] }));
}
const idMap = (tasks) => new Map(tasks.map((t) => [t.q, t.id]));

// EXTRACT — replay round 3 from the cache, recording every reply, and write the public record.
async function extract() {
  const cache = JSON.parse(readFileSync(at(CACHE), 'utf8'));
  const askCache = (model, system, prompt) => {
    const r = cache[callKey(model, system, prompt)];
    if (typeof r !== 'string') throw new Error(`cache miss: ${model} · ${prompt.slice(0, 50)}`);
    return r;
  };
  const mem = seedMemory();
  const record = { build: 'sovereign-reach/remark', note: `the kept replies from ${RUNFILE}, extracted offline (no model asked), so every count can be re-derived by anyone`, at: new Date().toISOString(), seeds: SEEDS, n: N, bodies: BODIES, questions: {}, expected: {}, E: {}, estate: Object.fromEntries(BODIES.map((b) => [b, {}])), raw: Object.fromEntries(BODIES.map((b) => [b, {}])) };
  for (const seed of SEEDS) {
    const tasks = tonight(seed, N), id = idMap(tasks);
    for (const t of tasks) { record.questions[t.id] = t.q; record.expected[t.id] = t.answer; }
    for (const b of BODIES) {
      const askTag = (m, s, p) => { const r = askCache(m, s, p); record.estate[b][id.get(p)] = r; return r; };
      await runArm('ESTATE ' + b, tasks, mem, [b], { ask: askTag });
    }
    const askE = (m, s, p) => { const r = askCache(m, s, p); const k = id.get(p); (record.E[k] = record.E[k] || {})[m] = r; return r; };
    await runArm('E COLD+AGREE+LEARN', tasks, mem, BODIES, { learn: true, agree: true, ask: askE });
    for (const b of BODIES) for (const t of tasks) record.raw[b][t.id] = askCache(b, RAW_SYSTEM, t.q);
  }
  writeFileSync(at(REPLIES), JSON.stringify(record, null, 1) + '\n');
  console.log(`extracted: ${Object.keys(record.expected).length} questions, replies for ${BODIES.length} bodies × (raw, estate) + E → ${REPLIES}`);
}

// EXTRACT-BIGGER — the 14B's replies (raw + estate) from the cache into their own public record. A separate mode,
// so extracting it never rewrites round 3's committed record.
async function extractBigger() {
  const cache = JSON.parse(readFileSync(at(CACHE), 'utf8'));
  const askCache = (model, system, prompt) => {
    const r = cache[callKey(model, system, prompt)];
    if (typeof r !== 'string') throw new Error(`cache miss: ${model} · ${prompt.slice(0, 50)}`);
    return r;
  };
  const mem = seedMemory();
  const rec = { build: 'sovereign-reach/remark', note: `the kept replies from ${BIGFILE}, extracted offline (no model asked)`, body: BIG, seeds: SEEDS, n: N, expected: {}, raw: { [BIG]: {} }, estate: {} };
  for (const seed of SEEDS) {
    const tasks = tonight(seed, N), id = idMap(tasks);
    for (const t of tasks) { rec.expected[t.id] = t.answer; rec.raw[BIG][t.id] = askCache(BIG, RAW_SYSTEM, t.q); }
    const askTag = (m, s, p) => { const r = askCache(m, s, p); rec.estate[id.get(p)] = r; return r; };
    await runArm('ESTATE ' + BIG, tasks, mem, [BIG], { ask: askTag });
  }
  writeFileSync(at(BIGREPLIES), JSON.stringify(rec, null, 1) + '\n');
  console.log(`extracted: ${Object.keys(rec.expected).length} questions, ${BIG} raw + estate → ${BIGREPLIES}`);
}

// VERIFY — re-derive every count from the public record ALONE (no cache, no model) and check the run file.
async function verify() {
  const record = JSON.parse(readFileSync(at(REPLIES), 'utf8'));
  const run = JSON.parse(readFileSync(at(RUNFILE), 'utf8'));
  const mem = seedMemory();
  const estate = Object.fromEntries(BODIES.map((b) => [b, 0]));
  let ERight = 0;
  for (const seed of SEEDS) {
    const tasks = tonight(seed, N), id = idMap(tasks);
    for (const b of BODIES) {
      const askRec = (m, s, p) => { const r = record.estate[b][id.get(p)]; if (typeof r !== 'string') throw new Error(`no reply in record: ESTATE ${b} ${id.get(p)}`); return r; };
      estate[b] += (await runArm('ESTATE ' + b, tasks, mem, [b], { ask: askRec })).totals.right;
    }
    const askRecE = (m, s, p) => { const k = id.get(p); const r = record.E[k] && record.E[k][m]; if (typeof r !== 'string') throw new Error(`no reply in record: E ${k} ${m}`); return r; };
    ERight += (await runArm('E COLD+AGREE+LEARN', tasks, mem, BODIES, { learn: true, agree: true, ask: askRecE })).totals.right;
  }
  const raw = rawCounts(record);
  const want = run.summary;
  const checks = [['E right', ERight, want.E.right]];
  for (const b of BODIES) { checks.push([`estate ${b}`, estate[b], want.curve[b].estate]); checks.push([`raw strict ${b}`, raw[b].strict, want.curve[b].raw]); }
  let ok = true;
  console.log('re-derived from the published replies alone (no cache, no model):');
  for (const [name, got, exp] of checks) { const good = got === exp; ok = ok && good; console.log(`  ${good ? 'OK ' : 'XX '} ${name}: ${got} (run file says ${exp})`); }
  console.log('raw, two ways (strict is the run file; present is the fair mark the page leads with):');
  for (const b of BODIES) console.log(`  ${b}: strict ${raw[b].strict}, present ${raw[b].present}, estate ${want.curve[b].estate} → fair gain +${want.curve[b].estate - raw[b].present}`);
  if (existsSync(at(BIGREPLIES)) && existsSync(at(BIGFILE))) {
    const rec = JSON.parse(readFileSync(at(BIGREPLIES), 'utf8')), big = JSON.parse(readFileSync(at(BIGFILE), 'utf8')).summary;
    let est = 0, wrong = 0;
    for (const seed of SEEDS) {
      const tasks = tonight(seed, N), id = idMap(tasks);
      const askRec = (m, s, p) => { const r = rec.estate[id.get(p)]; if (typeof r !== 'string') throw new Error(`no reply in record: ESTATE ${BIG} ${id.get(p)}`); return r; };
      const t = (await runArm('ESTATE ' + BIG, tasks, mem, [BIG], { ask: askRec })).totals; est += t.right; wrong += t.wrongPassed;
    }
    const r = rawCounts(rec)[BIG];
    console.log('the bigger model (14B), from its own published replies:');
    for (const [name, got, exp] of [['raw strict', r.strict, big.raw], ['estate', est, big.estate], ['wrong let through', wrong, big.estateWrongPassed]]) { const good = got === exp; ok = ok && good; console.log(`  ${good ? 'OK ' : 'XX '} ${BIG} ${name}: ${got} (run file says ${exp})`); }
    console.log(`  ${BIG}: strict ${r.strict}, present ${r.present}`);
  }
  if (!ok) { console.error('\nDRIFT: the published replies do not re-derive the committed counts.'); process.exit(1); }
  console.log('\nall counts re-derived from the record match the run file.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2] || 'extract';
  (mode === 'verify' ? verify() : mode === 'extract-bigger' ? extractBigger() : extract()).catch((e) => { console.error(e.message); process.exit(1); });
}

export default { CACHE, REPLIES, RUNFILE };
