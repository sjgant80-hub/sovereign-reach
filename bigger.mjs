// bigger.mjs — WHAT WAS SAID IN ADVANCE ABOUT A BIGGER MODEL, run. The guesses are in runs/prereg-revolver3.json
// and runs/prereg-bigger.json, and both were published before this script was ever run on the bigger model.
//
// The bigger model answers the same round 3 questions twice:
//   RAW      from its own weights, no tools, no memory
//   ESTATE   alone, with the tool rail and the seeded memory (the same memory round 3 used)
// This script only counts. It does not judge the guesses: proof.mjs does that, in code, from these totals.
// Calls are streamed and kept on disk (ollama.mjs), so a stopped run resumes. If --until passes, the run stops
// between arms and says it is incomplete; nothing is judged from an incomplete run.
//
//   node bigger.mjs [--body qwen2.5:14b] [--seeds 20261205,20261206,20261207] [--n 32] [--until 2026-12-02T12:00:00Z]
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
const BODY = arg('--body', 'qwen2.5:14b');
const until = arg('--until', '') ? Date.parse(arg('--until', '')) : Infinity;
const say = (m) => console.log(m);
const RAW_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';   // round 3's own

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
  say(`== the bigger model · ${BODY} · seed ${seed} · ${N} tasks`);
  const arms = [];
  for (const step of [() => rawArm(BODY, tasks), () => runArm('ESTATE ' + BODY, tasks, seedMemory, [BODY])]) {
    if (Date.now() > until) { complete = false; runs.push({ seed, arms, complete: false }); break outer; }
    arms.push(await step());
  }
  runs.push({ seed, arms, complete: true });
}
const done = runs.filter((r) => r.complete);
const sum = (name, k) => done.reduce((s, r) => s + (r.arms.find((a) => a.name === name).totals[k] || 0), 0);
const summary = { complete, body: BODY, seedsScored: done.map((r) => r.seed), tasksPerArm: done.length * N, raw: sum('RAW ' + BODY, 'right'), estate: sum('ESTATE ' + BODY, 'right'), estateWrongPassed: sum('ESTATE ' + BODY, 'wrongPassed'), estateUnfinished: sum('ESTATE ' + BODY, 'unfinished') };
say('\n' + JSON.stringify(summary, null, 1));
if (!complete) say('\nINCOMPLETE: the time window closed. Run again to resume from the calls kept on disk. Nothing is judged from this.');
mkdirSync(join(HERE, 'runs'), { recursive: true });
writeFileSync(join(HERE, 'runs', `bigger-${SEEDS.join('_')}${complete ? '' : '-incomplete'}.json`), JSON.stringify({ build: 'sovereign-reach/bigger', body: BODY, seeds: SEEDS, n: N, at: new Date().toISOString(), summary, runs }, null, 1) + '\n');
