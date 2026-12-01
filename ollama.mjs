// ollama.mjs — one way to ask a local model, shared by the runners.
// STREAMED, so the headers arrive at once and a slow cold load of a big model cannot time the request out
// (pass 2's first run died on exactly that: a 5-minute headers timeout while the 12B chamber loaded).
// Every answer is kept on disk: calls are made at temperature 0 with a fixed seed, so an identical
// (model, system, prompt) call is made once, and a crashed run loses nothing.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OLLAMA = 'http://localhost:11434';
const FILE = join(HERE, 'runs', 'calls-cache.json');
let disk = null;
const load = () => { if (disk) return disk; try { disk = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; } catch { disk = {}; } return disk; };
export const callKey = (model, system, prompt) => createHash('sha256').update(model + '\u0001' + system + '\u0001' + prompt).digest('hex').slice(0, 24);

// ROOM: this machine has about 7 GB free for models. A big model and the small ones do not fit together, and
// when they are all resident every call swaps and crawls (the 7B took 66 s for 5 tokens). So before a call, any of
// OUR models that cannot share the room with the one being called is unloaded. Other people's models are left alone.
const OURS = (process.env.REACH_MODELS || 'qwen2.5:0.5b,llama3.2:1b,qwen2.5:7b,gemma3:12b,qwen2.5:14b').split(',');
const BIGS = new Set((process.env.REACH_BIG || 'qwen2.5:7b,gemma3:12b,qwen2.5:14b').split(','));
async function makeRoom(model) {
  try {
    const ps = await (await fetch(OLLAMA + '/api/ps')).json();
    for (const m of ps.models || []) {
      if (m.name === model || !OURS.includes(m.name)) continue;
      if (BIGS.has(model) || BIGS.has(m.name)) await fetch(OLLAMA + '/api/generate', { method: 'POST', body: JSON.stringify({ model: m.name, keep_alive: 0 }) });
    }
  } catch { /* if the room cannot be checked, just ask */ }
}

export async function ask(model, system, prompt, { tries = 3 } = {}) {
  const key = callKey(model, system, prompt), d = load();
  if (typeof d[key] === 'string') return d[key];
  await makeRoom(model);
  let last;
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch(OLLAMA + '/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, system, prompt, stream: true, think: false, keep_alive: '30m', options: { temperature: 0, seed: 7, num_predict: 60 } }) });
      if (!r.ok) throw new Error(`${model} ${r.status}`);
      let out = '';
      for (const line of (await r.text()).split('\n')) { if (!line.trim()) continue; const j = JSON.parse(line); if (j.error) throw new Error(j.error); out += j.response || ''; }
      out = out.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      d[key] = out;
      mkdirSync(dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify(d));
      return out;
    } catch (e) { last = e; }
  }
  throw last;
}
