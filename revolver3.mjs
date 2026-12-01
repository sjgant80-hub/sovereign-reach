// revolver3.mjs — pass 3: THE CURVE. Two questions, on the same 96 tasks pass 2 used.
//
//   1. Can the gun learn SAFELY from nothing? Pass 2's cold start wrote every passed call back and poisoned
//      itself (19 wrong answers through). Here only a call that TWO different chambers agree on is remembered.
//        E  COLD + AGREE + agreed write-back
//
//   2. What sets the score: the weights, or the estate around them? Every body is run twice.
//        RAW      the model answers from its own weights, no tools, no memory
//        ESTATE   the same model alone, with the tool rail and the seeded memory
//      for qwen2.5:0.5b, llama3.2:1b and qwen2.5:7b.
//
// Same gate as pass 2 (the tool must really have run). Code marks every answer; no model judges. Calls are
// streamed and kept on disk (ollama.mjs), so a stopped run resumes without repeating a call. If --until passes,
// the run stops between arms and says it is incomplete; nothing is scored from an incomplete run.
//
//   node revolver3.mjs [--seeds 20261205,20261206,20261207] [--n 32] [--until 2026-12-01T22:55:00Z]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { resolve, mark } from './kernel.mjs';
import { ask } from './ollama.mjs';
import { runArm } from './revolver2.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', 32));
const SEEDS = arg('--seeds', '20261205,20261206,20261207').split(',').map(Number);
const BODIES = arg('--bodies', 'qwen2.5:0.5b,llama3.2:1b,qwen2.5:7b').split(',');
const BIGS = new Set(arg('--bigset', 'qwen2.5:7b').split(','));
const until = arg('--until', '') ? Date.parse(arg('--until', '')) : Infinity;
const say = (m) => console.log(m);
const RAW_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';

async function rawArm(model, tasks) {
  let right = 0; const rows = [];
  for (const t of tasks) {
    const reply = await ask(model, RAW_SYSTEM, t.q);
    const m = mark(resolve('ANSWER: ' + reply, { allowDirect: true }), t.answer);
    if (m.right) right++;
    rows.push({ id: t.id, got: m.got, right: m.right });
  }
  say(`  RAW ${model}: right ${right}/${tasks.length}`);
  return { name: 'RAW ' + model, totals: { right }, tasks: rows };
}

const src = JSON.parse(readFileSync(join(HERE, 'runs/20261202.json'), 'utf8'));
const seedMemory = src.tasks.filter((t) => t.small.via === 'tool' && t.small.right).map((t) => ({ q: t.q, call: t.small.reply.split('\n')[0] }));
const runs = []; let complete = true;
outer: for (const seed of SEEDS) {
  const tasks = tonight(seed, N);
  say(`== pass 3 · seed ${seed} · ${N} tasks`);
  const arms = [];
  const plan = [
    () => runArm('E COLD+AGREE+LEARN', tasks, seedMemory, BODIES, { learn: true, agree: true }),
    ...BODIES.map((b) => () => runArm('ESTATE ' + b, tasks, seedMemory, [b])),
    ...BODIES.map((b) => () => rawArm(b, tasks)),
  ];
  for (const step of plan) {
    if (Date.now() > until) { complete = false; runs.push({ seed, arms, complete: false }); break outer; }
    arms.push(await step());
  }
  runs.push({ seed, arms, complete: true });
}

const done = runs.filter((r) => r.complete);
const pooled = (name) => done.map((r) => r.arms.find((a) => a.name === name)).filter(Boolean);
const sum = (arms, k) => arms.reduce((s, a) => s + (a.totals[k] || 0), 0);
const E = pooled('E COLD+AGREE+LEARN');
const bigIn = (lo, hi) => { let n = 0; for (const a of E) for (const t of a.tasks.slice(lo, hi)) for (const f of t.fired) if (BIGS.has(f.chamber)) n++; return n; };
const summary = {
  complete, seedsScored: done.map((r) => r.seed), tasksPerArm: done.length * N,
  E: { right: sum(E, 'right'), wrongPassed: sum(E, 'wrongPassed'), unfinished: sum(E, 'unfinished'), shots: sum(E, 'shots'), bigShots: sum(E, 'bigShots'), bigShotsFirstHalf: bigIn(0, N / 2), bigShotsSecondHalf: bigIn(N / 2, N), memoryAtEnd: E.map((a) => a.memoryAtEnd) },
  curve: Object.fromEntries(BODIES.map((b) => [b, { raw: sum(pooled('RAW ' + b), 'right'), estate: sum(pooled('ESTATE ' + b), 'right'), estateWrongPassed: sum(pooled('ESTATE ' + b), 'wrongPassed'), estateUnfinished: sum(pooled('ESTATE ' + b), 'unfinished') }])),
};
say('\n' + JSON.stringify(summary, null, 1));
if (!complete) say('\nINCOMPLETE: the time window closed. Run again to resume from the calls kept on disk. Nothing is scored from this.');
mkdirSync(join(HERE, 'runs'), { recursive: true });
writeFileSync(join(HERE, 'runs', `revolver3-${SEEDS.join('_')}${complete ? '' : '-incomplete'}.json`), JSON.stringify({ build: 'sovereign-reach/revolver3', seeds: SEEDS, n: N, bodies: BODIES, at: new Date().toISOString(), summary, runs }, null, 1) + '\n');
