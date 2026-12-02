// walk.mjs — the buyer walk, through kar-router to a large long-context model, so it does not queue behind the
// laptop. Four buyer personas each read the WHOLE public page in one call (the 7B could only take ~5,500-character
// parts and said "none" to most). A model's first-pass audit, not a customer's opinion: Kar checks every gap.
//
//   node walk.mjs [index.html] [out.json]          needs kar-router running on 127.0.0.1:17350
//
// The page is public, so each call is marked public (x-kar-public: 1) and routed as job=longread. Every reading
// keeps which provider and model answered, and the page's sha256, so the walk is tied to the exact page it read.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || join(HERE, 'index.html');
const day = new Date().toISOString().slice(0, 10);
const outFile = process.argv[3] || join(HERE, 'runs', `walk-${day}.json`);
const ROUTER = process.env.KAR_ROUTER || 'http://127.0.0.1:17350';
const PACE = Number(process.env.KAR_PACE || 0); // seconds between personas: a free tier with a per-minute token cap needs ~65

const html = readFileSync(file, 'utf8');
const sha = createHash('sha256').update(html).digest('hex');
const start = html.indexOf('<body'), end = html.indexOf('<script type="module">');
const body = html.slice(start < 0 ? 0 : start, end < 0 ? html.length : end);
export const pageText = (b) => b.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' [diagram] ')
  .replace(/<(br|\/p|\/li|\/h\d|\/tr|\/summary|\/div|\/section)[^>]*>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const text = pageText(body);

const PERSONAS = [
  ['CFO', 'the CFO of a 400-person firm', 'what it costs, what it saves, what it replaces, and what could go wrong with the numbers'],
  ['CTO', 'the CTO who also owns security', 'how it works, what runs where, what data leaves, what it depends on, and what is not proven'],
  ['COO', 'the COO who runs the teams that would use it', 'how people would use it day to day, how to roll it out, and what happens when it fails'],
  ['OWNER', 'the owner-manager of a 12-person business with no technical staff', 'whether you can understand it, try it in ten minutes, and whether it is for you'],
];

async function ask(system, user) {
  const r = await fetch(`${ROUTER}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kar-job': 'longread', 'x-kar-public': '1' },
    body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0, max_tokens: 900 }),
  });
  const j = await r.json().catch(() => ({}));
  return {
    status: r.status, provider: r.headers.get('x-kar-provider'), profile: r.headers.get('x-kar-profile'), model: j.model || null,
    reply: (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || null,
    error: j.error ? String(j.error.message || '').slice(0, 300) : null,
  };
}

const out = { page: file, sha256: sha, paceSeconds: PACE, chars: text.length, router: ROUTER, job: 'longread', public: true, started: new Date().toISOString(),
  personas: PERSONAS.map(([key, who, cares]) => ({ key, who, cares })), readings: [] };
mkdirSync(dirname(outFile), { recursive: true });
for (const [n, [key, who, cares]] of PERSONAS.entries()) {
  if (n && PACE) await new Promise((r) => setTimeout(r, PACE * 1000));
  const t0 = Date.now();
  const r = await ask(`You are ${who}. You care about ${cares}. You are reading a product web page cold, for the first time. You are sceptical and short of time.`,
    `This is the whole text of the page.\n\n---\n${text}\n---\n\nList up to 8 real gaps for you: something unclear, missing, unconvincing, or a number you cannot interpret. One line each, starting with "- ". Quote the words you mean. If the page is clear to you, write "- none".`);
  out.readings.push({ who: key, seconds: Math.round((Date.now() - t0) / 1000), ...r });
  writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
  console.log(`${key} · ${r.status} · ${r.provider || '-'} ${r.model || ''} · ${Math.round((Date.now() - t0) / 1000)} s${r.error ? ' · ' + r.error : ''}`);
}
out.finished = new Date().toISOString();
writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
console.log('wrote', outFile);
