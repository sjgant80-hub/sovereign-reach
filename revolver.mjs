// revolver.mjs — THE REVOLVER. The estate is the gun (memory + tool rail + gate); the models are chambers.
//
// Each task is fired by the next chamber round. A shot COUNTS only if the gate passes it: the reply must be a
// valid call to a tool on the rail (kernel.resolve → via 'tool'). A misfire is discarded and the next loaded
// chamber takes the same task. Nothing is carried in a model's head: every shot gets the same K remembered
// correct reaches from the estate's memory, picked by code (inherit.recall).
//
// Three arms, same tasks, same memory, same gate. Code marks every answer; no model judges.
//   1 FIXED     one big model fires every task once.
//   2 REVOLVER  chambers rotate: task i starts at chamber i mod C; a misfire passes to the next chamber.
//   3 SEATS     as 2, but a chamber with at least SEAT_MIN shots and more than half of them misfires is unloaded.
// Calls are made at temperature 0 with a fixed seed, so an identical (model, prompt) call is made once and reused.
//
// ⚑ The gate checks that a tool was really called; it cannot know the tool was the RIGHT one. A valid call to the
//   wrong tool passes with a wrong answer. Those are counted per arm as wrongPassed and reported.
//
//   node revolver.mjs --memory runs/20261202.json --seed 20261204 [--n 32] [--k 4]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { resolve, mark, menu } from './kernel.mjs';
import { recall } from './inherit.mjs';
import { SEAT_MIN, order } from './chambers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OLLAMA = 'http://localhost:11434';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', 32)), K = Number(arg('--k', 4));
const seed = Number(arg('--seed', 20261204));
const memPath = arg('--memory', 'runs/20261202.json');
const CHAMBERS = arg('--chambers', 'qwen2.5:0.5b,llama3.2:1b,qwen2.5:7b,gemma3:12b').split(',');
const BIG = new Set(arg('--bigset', 'qwen2.5:7b,gemma3:12b').split(','));
const FIXED = arg('--fixed', 'qwen2.5:7b');
const say = (m) => console.log(m);

const BASE = [
  'You answer by REACHING FOR A TOOL. Do not work the answer out yourself. Pick the one tool that answers the question and call it.',
  'Reply with ONE line and nothing else:  TOOL: name(argument, argument)',
  'The tools you have:',
  ...menu().map((l) => '  ' + l),
  'Example — for "What is 6 times 7?" reply exactly:  TOOL: multiply(6, 7)',
].join('\n');

const cache = new Map();
async function ask(model, system, prompt) {
  const key = model + '\u0001' + system + '\u0001' + prompt;
  if (cache.has(key)) return cache.get(key);
  const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, system, prompt, stream: false, think: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: 60 } }) });
  if (!r.ok) throw new Error(`${model} ${r.status}`);
  const out = String((await r.json()).response || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  cache.set(key, out);
  return out;
}

async function runArm(name, tasks, memory, chambers, seats) {
  const records = Object.fromEntries(chambers.map((c) => [c, { shots: 0, misfires: 0 }]));
  const tot = { right: 0, passed: 0, wrongPassed: 0, unfinished: 0, shots: 0, bigShots: 0 };
  const rows = [];
  for (const [i, t] of tasks.entries()) {
    const mem = recall(memory, t.q, K);
    const sys = BASE + '\nThings this estate has done before, and got right:\n' + mem.map((m) => `  for "${m.q}" the reply was:  ${m.call}`).join('\n');
    const fired = []; let done = null;
    for (const c of order(i, chambers, records, seats)) {
      const res = resolve(await ask(c, sys, t.q));
      records[c].shots++; tot.shots++; if (BIG.has(c)) tot.bigShots++;
      const ok = res.via === 'tool';
      if (!ok) records[c].misfires++;
      fired.push({ chamber: c, passed: ok });
      if (ok) { done = { chamber: c, m: mark(res, t.answer) }; break; }
    }
    if (!done) tot.unfinished++;
    else { tot.passed++; if (done.m.right) tot.right++; else tot.wrongPassed++; }
    rows.push({ id: t.id, fired, by: done ? done.chamber : null, right: done ? done.m.right : false });
  }
  say(`${name}: right ${tot.right}/${tasks.length} · passed the gate ${tot.passed} · wrong but passed ${tot.wrongPassed} · unfinished ${tot.unfinished} · shots ${tot.shots} (big ${tot.bigShots})`);
  return { name, chambers, seats, totals: tot, records, tasks: rows };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const src = JSON.parse(readFileSync(join(HERE, memPath), 'utf8'));
  const memory = src.tasks.filter((t) => t.small.via === 'tool' && t.small.right).map((t) => ({ q: t.q, call: t.small.reply.split('\n')[0] }));
  const tasks = tonight(seed, N);
  say(`== the revolver · seed ${seed} · ${N} tasks · memory ${memory.length} reaches from ${src.small} · chambers ${CHAMBERS.join(' → ')}`);
  const arms = [
    await runArm('1 FIXED   ', tasks, memory, [FIXED], false),
    await runArm('2 REVOLVER', tasks, memory, CHAMBERS, false),
    await runArm('3 SEATS   ', tasks, memory, CHAMBERS, true),
  ];
  mkdirSync(join(HERE, 'runs'), { recursive: true });
  writeFileSync(join(HERE, 'runs', `revolver-${seed}.json`), JSON.stringify({ build: 'sovereign-reach/revolver', seed, n: N, k: K, fixed: FIXED, chambers: CHAMBERS, big: [...BIG], seatMin: SEAT_MIN, at: new Date().toISOString(), arms }, null, 1) + '\n');
}
