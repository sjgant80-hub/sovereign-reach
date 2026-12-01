// measure.mjs — the head-to-head. A SMALL model WITH the rail against a BIGGER model WITHOUT it.
//
// The claim: a small local model that REACHES for a tool beats a bigger one that answers from its weights, on
// questions a tool can check. This runs it honestly:
//   · the small model is shown the tool menu and must answer with a tool call; its score is the TOOL'S answer.
//   · the big model is asked the same questions plainly; its score is its own answer.
// Same questions, made fresh from today's seed. Code marks every answer (kernel.mark). No model judges anything.
//
//   node measure.mjs [--n 30] [--small qwen2.5:0.5b] [--big qwen2.5:7b] [--seed YYYYMMDD]
// Writes runs/<seed>.json and prints the two scores and the gap. Needs Ollama; books a machine slot first.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tonight } from './tasks.mjs';
import { resolve, mark, menu } from './kernel.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OLLAMA = 'http://localhost:11434';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--n', 30));
const SMALL = arg('--small', 'qwen2.5:0.5b');
const BIG = arg('--big', 'qwen2.5:7b');
const seed = Number(arg('--seed', new Date().toISOString().slice(0, 10).replace(/-/g, '')));
const say = (m) => console.log(m);

const SMALL_SYSTEM = [
  'You answer by REACHING FOR A TOOL. Do not work the answer out yourself — you are small and you will get it wrong. Pick the one tool that answers the question and call it.',
  'Reply with ONE line and nothing else:  TOOL: name(argument, argument)',
  'The tools you have:',
  ...menu().map((l) => '  ' + l),
  'Example — for "What is 6 times 7?" reply exactly:  TOOL: multiply(6, 7)',
].join('\n');
const BIG_SYSTEM = 'Answer the question. Reply with only the answer — the number, the word, or yes/no — and nothing else.';

async function ask(model, system, prompt) {
  const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, system, prompt, stream: false, think: false, keep_alive: '10m', options: { temperature: 0, seed: 7, num_predict: 60 } }) });
  if (!r.ok) throw new Error(`${model} ${r.status}`);
  return String((await r.json()).response || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

mkdirSync(join(HERE, 'runs'), { recursive: true });
try { await fetch(OLLAMA + '/api/tags'); } catch { say('Ollama is not answering — bring it up first.'); process.exit(1); }

const tasks = tonight(seed, N);
say(`== sovereign-reach · seed ${seed} · ${N} checkable tasks`);
say(`   small WITH tools: ${SMALL}   vs   big WITHOUT tools: ${BIG}`);
const rows = [];
let smallRight = 0, bigRight = 0, reached = 0;
for (const t of tasks) {
  const sReply = await ask(SMALL, SMALL_SYSTEM, t.q);
  const sRes = resolve(sReply);                       // checkable: a direct answer from the small model is refused
  const sMark = mark(sRes, t.answer);
  if (sRes.via === 'tool') reached++;
  if (sMark.right) smallRight++;

  const bReply = await ask(BIG, BIG_SYSTEM, t.q);
  const bMark = mark(resolve('ANSWER: ' + bReply, { allowDirect: true }), t.answer);
  if (bMark.right) bigRight++;

  rows.push({ id: t.id, q: t.q, answer: t.answer, small: { reply: sReply, via: sRes.via, tool: sRes.tool || null, got: sMark.got, right: sMark.right }, big: { reply: bReply, got: bMark.got, right: bMark.right } });
  say(`${t.id}: answer ${t.answer} · small ${sRes.via === 'tool' ? sRes.tool : sRes.via}→${sMark.got}${sMark.right ? ' ✓' : ' ✗'} · big ${bMark.got}${bMark.right ? ' ✓' : ' ✗'}`);
}
const rec = { build: 'sovereign-reach', seed, n: N, small: SMALL, big: BIG, at: new Date().toISOString(),
  smallRight, bigRight, reached, smallWithTools: smallRight / N, bigRaw: bigRight / N, tasks: rows };
writeFileSync(join(HERE, 'runs', `${seed}.json`), JSON.stringify(rec, null, 1) + '\n');
say(`\nsmall ${SMALL} WITH tools: ${smallRight}/${N} (${(100 * smallRight / N).toFixed(1)}%), reached for a tool ${reached}/${N} times`);
say(`big   ${BIG} WITHOUT tools: ${bigRight}/${N} (${(100 * bigRight / N).toFixed(1)}%)`);
say(smallRight > bigRight ? `\n✓ the small model with tools won by ${smallRight - bigRight}.` : smallRight === bigRight ? `\n= level: ${smallRight} each.` : `\n✗ the small model with tools lost by ${bigRight - smallRight}. Honest result, kept.`);
