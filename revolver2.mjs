// revolver2.mjs — THE REVOLVER, pass 2. Pass 1 hit a ceiling (32/32 in every arm), so it could only show cost.
// This pass asks three sharper questions, over several seeds, with the rules in chambers.mjs (gated):
//
//   A FIXED        one big model fires every task once, with the seeded memory.
//   B LADDER       chambers fire SMALLEST-FIRST on every task; a misfire passes up. Seeded memory.
//   C COLD+LEARN   the ladder with an EMPTY memory; every shot that passes the gate writes its call back,
//                  so later tasks inherit what earlier ones did. Does the smallest chamber improve as it fires?
//   D AGREE        the ladder, but a shot only counts when a SECOND, different chamber independently lands on the
//                  same tool and the same answer. Aimed at the gate's known hole: a valid call to the wrong tool.
//
// Gate (fixed from pass 1): a shot passes only if the tool really ran (via 'tool' AND ok). Temperature 0, fixed
// seed; an identical (model, prompt) call is made once and reused. Code marks every answer; no model judges.
//
//   node revolver2.mjs --seeds 20261205,20261206,20261207 [--n 32] [--k 4]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { resolve, mark, menu } from './kernel.mjs';
import { recall } from './inherit.mjs';
import { ladder, sameCall, remember } from './chambers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OLLAMA = 'http://localhost:11434';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', 32)), K = Number(arg('--k', 4));
const SEEDS = arg('--seeds', '20261205,20261206,20261207').split(',').map(Number);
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
const sysFor = (memory, q) => {
  const mem = recall(memory, q, K);
  return mem.length ? BASE + '\nThings this estate has done before, and got right:\n' + mem.map((m) => `  for "${m.q}" the reply was:  ${m.call}`).join('\n') : BASE;
};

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

async function runArm(name, tasks, seedMemory, chambers, { learn = false, agree = false } = {}) {
  const memory = learn ? [] : seedMemory.slice();
  const tot = { right: 0, passed: 0, wrongPassed: 0, unfinished: 0, shots: 0, bigShots: 0 };
  const rows = [];
  for (const t of tasks) {
    const sys = sysFor(memory, t.q);
    const passedShots = []; const fired = []; let done = null;
    for (const c of ladder(chambers, {}, false)) {
      const res = resolve(await ask(c, sys, t.q));
      tot.shots++; if (BIG.has(c)) tot.bigShots++;
      const ok = res.via === 'tool' && res.ok === true;
      fired.push({ chamber: c, passed: ok });
      if (!ok) continue;
      if (!agree) { done = { chamber: c, res }; break; }
      const mate = passedShots.find((p) => sameCall(p.res, res));
      if (mate) { done = { chamber: c, res, with: mate.chamber }; break; }
      passedShots.push({ chamber: c, res });
    }
    let right = false;
    if (!done) tot.unfinished++;
    else {
      tot.passed++; right = mark(done.res, t.answer).right;
      if (right) tot.right++; else tot.wrongPassed++;
      if (learn) { const line = remember(t.q, done.res); if (line) memory.push(line); }
    }
    rows.push({ id: t.id, fired, by: done ? done.chamber : null, with: done ? done.with || null : null, right, firstPassed: fired[0].passed });
  }
  say(`  ${name}: right ${tot.right}/${tasks.length} · wrong but passed ${tot.wrongPassed} · unfinished ${tot.unfinished} · shots ${tot.shots} (big ${tot.bigShots})`);
  return { name: name.trim(), totals: tot, tasks: rows, memoryAtEnd: learn ? memory.length : seedMemory.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const src = JSON.parse(readFileSync(join(HERE, memPath), 'utf8'));
  const seedMemory = src.tasks.filter((t) => t.small.via === 'tool' && t.small.right).map((t) => ({ q: t.q, call: t.small.reply.split('\n')[0] }));
  const runs = [];
  for (const seed of SEEDS) {
    const tasks = tonight(seed, N);
    say(`== revolver pass 2 · seed ${seed} · ${N} tasks`);
    runs.push({ seed, arms: [
      await runArm('A FIXED     ', tasks, seedMemory, [FIXED]),
      await runArm('B LADDER    ', tasks, seedMemory, CHAMBERS),
      await runArm('C COLD+LEARN', tasks, seedMemory, CHAMBERS, { learn: true }),
      await runArm('D AGREE     ', tasks, seedMemory, CHAMBERS, { agree: true }),
    ] });
  }
  const pool = (name) => runs.map((r) => r.arms.find((a) => a.name.startsWith(name)));
  const sum = (arms, k) => arms.reduce((s, a) => s + a.totals[k], 0);
  const half = (arms, lo, hi) => { let p = 0, n = 0; for (const a of arms) for (const t of a.tasks.slice(lo, hi)) { n++; if (t.firstPassed) p++; } return { passed: p, of: n }; };
  const A = pool('A'), B = pool('B'), C = pool('C'), D = pool('D');
  const summary = {
    right: { A: sum(A, 'right'), B: sum(B, 'right'), C: sum(C, 'right'), D: sum(D, 'right') },
    bigShots: { A: sum(A, 'bigShots'), B: sum(B, 'bigShots'), C: sum(C, 'bigShots'), D: sum(D, 'bigShots') },
    shots: { A: sum(A, 'shots'), B: sum(B, 'shots'), C: sum(C, 'shots'), D: sum(D, 'shots') },
    wrongPassed: { A: sum(A, 'wrongPassed'), B: sum(B, 'wrongPassed'), C: sum(C, 'wrongPassed'), D: sum(D, 'wrongPassed') },
    unfinished: { A: sum(A, 'unfinished'), B: sum(B, 'unfinished'), C: sum(C, 'unfinished'), D: sum(D, 'unfinished') },
    coldSmallestFirstHalf: half(C, 0, N / 2), coldSmallestSecondHalf: half(C, N / 2, N),
    seededSmallestFirstHalf: half(B, 0, N / 2), seededSmallestSecondHalf: half(B, N / 2, N),
  };
  say('\n' + JSON.stringify(summary, null, 1));
  mkdirSync(join(HERE, 'runs'), { recursive: true });
  writeFileSync(join(HERE, 'runs', `revolver2-${SEEDS.join('_')}.json`), JSON.stringify({ build: 'sovereign-reach/revolver2', seeds: SEEDS, n: N, k: K, fixed: FIXED, chambers: CHAMBERS, big: [...BIG], at: new Date().toISOString(), summary, runs }, null, 1) + '\n');
}
