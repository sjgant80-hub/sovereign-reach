// inherit.mjs — THE INHERITANCE. Does a skill live in the estate's memory rather than in a model's weights?
//
// On 1 Dec 2026 a 0.5B model reached for a tool only 9 times in 30 and lost to a raw 7B. A 1B reached 25 in 30
// and won. This asks: if the estate REMEMBERS the 1B's correct reaches (question → tool call), and a smaller,
// different-maker body is handed the few most similar memories, does the small body now reach? No weights change.
//
// Three arms, same fresh questions, code marks everything (kernel.mark), no model judges:
//   A  small body, bare           (the system prompt measure.mjs uses)
//   B  small body + inherited     (same prompt, plus K remembered reaches picked by word overlap — code, not a model)
//   C  big model, no tools        (the raw comparison)
// A remembered reach whose question is identical to a test question is never used.
//
//   node inherit.mjs --memory runs/20261202.json --seed 20261203 [--n 30] [--k 4] [--small qwen2.5:0.5b] [--big qwen2.5:7b]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { resolve, mark, menu } from './kernel.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OLLAMA = 'http://localhost:11434';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', 30)), K = Number(arg('--k', 4));
const SMALL = arg('--small', 'qwen2.5:0.5b'), BIG = arg('--big', 'qwen2.5:7b');
const seed = Number(arg('--seed', 20261203));
const memPath = arg('--memory', 'runs/20261202.json');
const say = (m) => console.log(m);

const BASE = [
  'You answer by REACHING FOR A TOOL. Do not work the answer out yourself — you are small and you will get it wrong. Pick the one tool that answers the question and call it.',
  'Reply with ONE line and nothing else:  TOOL: name(argument, argument)',
  'The tools you have:',
  ...menu().map((l) => '  ' + l),
  'Example — for "What is 6 times 7?" reply exactly:  TOOL: multiply(6, 7)',
].join('\n');
const BIG_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';

const words = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g) || []);
export function recall(memory, q, k) {
  const w = words(q);
  return memory
    .filter((m) => m.q !== q)
    .map((m, i) => ({ m, i, score: [...words(m.q)].filter((x) => w.has(x)).length }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, k).map((x) => x.m);
}

async function ask(model, system, prompt) {
  const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, system, prompt, stream: false, think: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: 60 } }) });
  if (!r.ok) throw new Error(`${model} ${r.status}`);
  return String((await r.json()).response || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const src = JSON.parse(readFileSync(join(HERE, memPath), 'utf8'));
  const memory = src.tasks.filter((t) => t.small.via === 'tool' && t.small.right).map((t) => ({ q: t.q, call: t.small.reply.split('\n')[0] }));
  const tasks = tonight(seed, N);
  say(`== the inheritance · seed ${seed} · ${N} tasks · memory: ${memory.length} correct reaches made by ${src.small} (seed ${src.seed})`);
  say(`   body: ${SMALL} · raw comparison: ${BIG} · K=${K}`);
  const score = { A: { right: 0, reached: 0 }, B: { right: 0, reached: 0 }, C: { right: 0 } };
  const rows = [];
  for (const t of tasks) {
    const a = resolve(await ask(SMALL, BASE, t.q)); const am = mark(a, t.answer);
    const mem = recall(memory, t.q, K);
    const sysB = BASE + '\nThings this estate has done before, and got right:\n' + mem.map((m) => `  for "${m.q}" the reply was:  ${m.call}`).join('\n');
    const b = resolve(await ask(SMALL, sysB, t.q)); const bm = mark(b, t.answer);
    const cReply = await ask(BIG, BIG_SYSTEM, t.q); const cm = mark(resolve('ANSWER: ' + cReply, { allowDirect: true }), t.answer);
    if (a.via === 'tool') score.A.reached++; if (am.right) score.A.right++;
    if (b.via === 'tool') score.B.reached++; if (bm.right) score.B.right++;
    if (cm.right) score.C.right++;
    rows.push({ id: t.id, q: t.q, answer: t.answer, A: { via: a.via, got: am.got, right: am.right }, B: { via: b.via, got: bm.got, right: bm.right, recalled: mem.map((m) => m.q) }, C: { got: cm.got, right: cm.right } });
    say(`${t.id}: bare ${am.right ? '✓' : '✗'} · inherited ${bm.right ? '✓' : '✗'} · big ${cm.right ? '✓' : '✗'}`);
  }
  const rec = { build: 'sovereign-reach/inherit', seed, n: N, k: K, body: SMALL, big: BIG, memoryFrom: { model: src.small, seed: src.seed, reaches: memory.length }, at: new Date().toISOString(), score, tasks: rows };
  mkdirSync(join(HERE, 'runs'), { recursive: true });
  writeFileSync(join(HERE, 'runs', `inherit-${seed}-${SMALL.replace(/[^a-z0-9.]/gi, '_')}.json`), JSON.stringify(rec, null, 1) + '\n');
  say(`\nA bare ${SMALL}:        ${score.A.right}/${N} right, reached ${score.A.reached}/${N}`);
  say(`B inherited ${SMALL}:   ${score.B.right}/${N} right, reached ${score.B.reached}/${N}`);
  say(`C raw ${BIG}:           ${score.C.right}/${N} right`);
}
