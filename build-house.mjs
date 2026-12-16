#!/usr/bin/env node
// build-house.mjs — build index.html to the AI Native house standard, from this repository's own records.
//   node build-house.mjs           write index.html
//   node build-house.mjs --check   exit 1 if index.html is not what this script builds
//
// Nothing about a measurement is typed here. Every number, every verdict and the headline itself come from
// proof.mjs, which works them out again from the files in runs/. The code the page runs is kernel.mjs and
// saving.mjs, inlined byte for byte (imports and exports removed), so the page's logic IS the gated logic.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readProof, esc, nm, SIZE, FILES } from './proof.mjs';
import { measured, saving } from './saving.mjs';
import { tonight } from './tasks.mjs';

const read = (p) => readFileSync(new URL('./' + p, import.meta.url), 'utf8').split('\r\n').join('\n');
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const CREDIT = 'Powered by the Konomi architecture, created by Thomas Frumkin.';
const CREDIT_GARY = 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.';
const SUPPLIER = '<a href="https://www.ai-nativesolutions.com">AI Native Solutions</a>';
const REPO = 'https://github.com/sjgant80-hub/sovereign-reach';
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

// code for the page: a module's source with its imports and exports removed, and nothing else changed
const bare = (file) => read(file).replace(/^import .*$/gm, '').replace(/^export default[\s\S]*?;\s*$/m, '').replace(/^export /gm, '').trim();
function inline(ns, file) {
  const src = read(file);
  const names = [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((x) => x[1]);
  const code = src.split('\n').filter((l) => !l.startsWith('export default ')).map((l) => l.replace(/^export /, '')).join('\n').trim();
  return `// ${file}, inlined byte for byte (export removed)\nconst ${ns} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
}

export function build() {
  const P = readProof();
  const bars = P.bars, met = bars.filter((b) => b.ok).length, missed = P.failed.length;
  const bar = (id) => bars.find((b) => b.id === id);
  const curve = P.p3 ? P.p3.summary.curve : null, n3 = P.p3 ? P.p3.summary.tasksPerArm : 0;
  const rawOf = (m) => (P.fairRaw && P.fairRaw[m] != null ? P.fairRaw[m] : curve[m].raw); // the fair raw mark (see proof.mjs)
  // the headline is a claim, so it is earned: it is used only when the two pass marks it rests on were both met
  const holds = !!(curve && bar('V3') && bar('V3').ok && bar('V4') && bar('V4').ok);
  const M = P.p2 ? measured(P.p2) : null;

  // ---- receipts ----------------------------------------------------------------------------------------------------
  const stat = (n, lab, src, what) => `<div class="stat reveal"><div class="n">${n}</div><div class="lab">${lab}</div>${src ? `<a class="src" href="${src}">receipt: ${esc(what)} ↗</a>` : ''}</div>`;
  const receipts = curve
    ? Object.entries(curve).map(([m, v]) => stat(`<span class="was">${rawOf(m)}</span><span class="arrow">→</span><span class="${v.estate > rawOf(m) ? 'now' : 'bad'}">${v.estate}</span>`, `right answers out of ${n3} for <b>${esc(nm(m))}</b>: alone, then inside the system.`, FILES.replies, 'round 3, every reply')).join('')
    : [
      P.inh ? stat(`<span class="was">${P.inh.score.A.right}</span><span class="arrow">→</span><span class="now">${P.inh.score.B.right}</span>`, `right answers out of ${P.inh.n} for <b>${esc(nm(P.inh.body))}</b>: before and after it was shown calls another model got right.`, FILES.inh, 'the memory run') : '',
      M ? stat(`<span class="now">${M.bigAfter}</span><span class="was" style="font-size:.42em"> of ${M.tasks}</span>`, 'questions that needed the big model at all, when two models had to agree.', FILES.p2, 'round 2, every answer') : '',
      stat('<span class="wait">…</span>', 'Round 3 runs each model alone and then inside the system. <b>Sealing now.</b>', '', ''),
    ].join('');
  const win = (n, l, red) => `<div class="win reveal"><div class="wn"${red ? ' style="color:var(--red)"' : ''}>${n}</div><div class="wl">${l}</div></div>`;
  const wins = [
    curve && P.inh ? win(`${P.inh.score.A.right}<span class="of">→</span>${P.inh.score.B.right}`, `of ${P.inh.n}: ${esc(nm(P.inh.body))}, before and after it was shown calls another model got right.`) : '',
    M ? win(`${M.wrongAfter}`, `wrong answers let through in ${M.tasks} when two models had to agree. Smallest first, alone, let through ${P.p2.summary.wrongPassed.B}.`) : '',
    curve && M ? win(`${M.bigAfter}<span class="of"> of ${M.tasks}</span>`, 'questions that needed the big model at all, when two models had to agree.') : '',
    win(`${missed}`, missed === 0 ? 'pass marks missed.' : `of ${bars.length} pass marks missed. Each one is kept below, in red.`, missed > 0),
  ].join('');

  // the curve, drawn: two bars for each model, from the same numbers as the receipts
  const chart = !curve ? '' : (() => {
    const rows = Object.entries(curve), W = 640, L = 150, R = 60, bw = W - L - R, rh = 58, H = rows.length * rh + 26;
    const x = (v) => Math.round((bw * v) / n3);
    const g = rows.map(([m, v], i) => { const y = 8 + i * rh, r = rawOf(m); return `<text x="0" y="${y + 20}" class="cl">${esc(SIZE[m] || m)} model</text><rect x="${L}" y="${y}" width="${Math.max(2, x(r))}" height="14" rx="3" class="cr"/><text x="${L + Math.max(2, x(r)) + 8}" y="${y + 12}" class="cn">${r} alone</text><rect x="${L}" y="${y + 20}" width="${Math.max(2, x(v.estate))}" height="14" rx="3" class="ce"/><text x="${L + Math.max(2, x(v.estate)) + 8}" y="${y + 32}" class="cn ce2">${v.estate} in the system</text>`; }).join('');
    const said = rows.map(([m, v]) => `${SIZE[m] || m} model: ${rawOf(m)} alone, ${v.estate} in the system`).join('; ');
    return `<div class="chart reveal"><svg viewBox="0 0 ${W + 110} ${H}" role="img" aria-label="Right answers out of ${n3}. ${esc(said)}.">${g}</svg></div>`;
  })();

  // ---- pass marks, and what was said in advance ----------------------------------------------------------------------
  const srow = (d, body, tag, tone) => `<div class="srow${tone ? ' ' + tone : ''}"><div class="d">${esc(d)}</div><div class="nm">${body}${tag}</div></div>`;
  const marksHtml = bars.map((b) => srow(b.id, `<span>${esc(b.text)} <span class="mono">${esc(b.got)}</span></span>`, b.ok ? `<span class="tag cy">${b.tested ? 'met' : 'met · not tested'}</span>` : '<span class="tag rd">missed · kept</span>', b.ok ? '' : 'red')).join('');
  const sealedHtml = P.sealed.map((p) => srow(p.id, `<span>${esc(p.text)}${p.got ? ` <span class="mono">${esc(p.got)}</span>` : ''}</span>`, p.state === 'open' ? '<span class="tag gd">sealing now</span>' : p.state === 'held' ? '<span class="tag cy">held</span>' : '<span class="tag rd">broke · kept</span>', p.state === 'open' ? 'gold' : p.state === 'held' ? '' : 'red')).join('');
  const open = P.sealed.filter((p) => p.state === 'open').length, broke = P.sealed.filter((p) => p.state === 'broke').length;

  // ---- one real question, traced from the run file -------------------------------------------------------------------
  const trace = !P.p2 ? '' : (() => {
    for (const run of P.p2.runs) {
      const arm = run.arms.find((a) => a.name.startsWith('D'));
      const row = arm && arm.tasks.find((t) => t.fired.length === 3 && t.fired.every((f) => f.passed) && t.by === t.fired[2].chamber && t.with === t.fired[1].chamber && t.right);
      if (!row) continue;
      const task = tonight(run.seed, P.p2.n).find((t) => t.id === row.id);
      if (!task) continue;
      const steps = row.fired.map((f, i) => {
        const who = esc(nm(f.chamber)), mate = f.chamber === row.by;
        const said = mate ? `called a tool, and it ran. Its call matched the one from ${esc(nm(row.with))}. <b>Two agreed, so this answer was kept.</b>` : i === 0 ? 'called a tool, and it ran. One model is not enough, so the next model was asked.' : 'called a tool, and it ran. Its call did not match the first one, so a third model was asked.';
        return `<li><b>${who[0].toUpperCase() + who.slice(1)}</b> ${said}</li>`;
      }).join('');
      return `<div class="box reveal trace"><h4>One real question from round 2, step by step</h4><p class="q">${esc(task.q)}</p><ol>${steps}</ol><p class="q">The kept answer was <b class="pass">right</b>. The first model's call ran too, but no other model made the same call. So it was not kept.</p><a class="src" href="${FILES.p2}">receipt: question ${esc(row.id)} in the round 2 file ↗</a></div>`;
    }
    return '';
  })();

  // ---- how it is built -------------------------------------------------------------------------------------------------
  const PARTS = [
    ['The tools', 'Small pieces of real code. They multiply, count letters, find a weekday. A tool cannot guess.', 'kernel.mjs', true],
    ['The reader', 'Reads the model\'s one line, and finds the tool name and the values in it.', 'kernel.mjs', true],
    ['The runner', 'Runs the tool. A plain guess with no tool is turned away.', 'kernel.mjs', true],
    ['The mark', 'Code compares the tool\'s answer to the known answer. No model judges.', 'kernel.mjs', true],
    ['The memory', 'Keeps tool calls that were right, and shows the closest few to the next model.', 'chambers.mjs', true],
    ['The turns', 'Smallest model first. If it fails, the next one takes the same question.', 'chambers.mjs', true],
    ['Two must agree', 'An answer is kept only when two different models make the same call.', 'chambers.mjs', true],
    ['The question maker', 'Makes fresh questions from a number, so a set cannot be learned by heart.', 'tasks.mjs', true],
  ];
  const partsHtml = PARTS.map(([nmx, line, file], i) => `<div class="srow" title="${file}"><div class="d">${String(i + 1).padStart(2, '0')}</div><div class="nm"><b>${esc(nmx)}</b><span>${esc(line)}</span><span class="tag cy">tested on every change</span></div></div>`).join('');

  const ROLES = [
    ['The chief executive', 'A small AI on your own machines, trusted with exact work.'],
    ['Finance', 'Sums are done by code. Fewer calls go to the big paid model.'],
    ['Operations', 'The number comes from a tool, and it is checked.'],
    ['Technology and security', 'It runs on your own hardware, offline. No data leaves the building.'],
    ['The teams', 'They ask, and get an answer with the tool call that made it.'],
    ['The board', 'You own it: open code, with its tests and its failures public.'],
  ];
  const rolesHtml = ROLES.map(([r, l]) => `<div class="act reveal"><h3>${esc(r)}</h3><p>${esc(l)}</p></div>`).join('');

  const bigProv = (() => { try { return JSON.parse(read('runs/bigger-provenance.json')); } catch { return null; } })();
  const walk = (() => { try { return JSON.parse(read('runs/walk-house.json')); } catch { return null; } })();
  const walkHtml = !walk ? '<p>No buyer walk is recorded for this version of the page. Until one is, treat the page as unchecked by a reader.</p>'
    : `<p>An AI model (${esc(walk.model)}${walk.where ? `, ${esc(walk.where)}` : ''}) read this page cold as ${walk.buyers.length} buyers: ${walk.readings} readings${walk.raw ? `, kept in <a href="${esc(walk.raw)}">${esc(walk.raw)}</a>` : ''}. It is a first check, not a customer's view.</p><p>It raised ${walk.points.length} points. ${walk.points.filter((x) => x.outcome === 'fixed').length} were fixed.</p><ul class="marks">${walk.points.map((x) => `<li><b>${x.outcome === 'fixed' ? 'Fixed' : 'Not changed'}.</b> ${esc(x.point)} <span class="dim">${esc(x.why)}</span></li>`).join('')}</ul>`;

  const eg = M ? saving(10000, 1, M) : null;
  const headline = holds ? 'The system sets the score. <em>Not the size.</em>' : 'A small AI that reaches for a <em>tool.</em>';
  const sub = holds
    ? 'We ran three AI models alone, then inside one small system: tools, a shared memory and a check. On questions a tool can check, each scored far higher inside it. The smallest beat the biggest working alone.'
    : 'A small AI model on your own machine does not guess. It picks a tool, the tool runs, and the tool\'s answer is the one kept. Every run is on this page, the losses too.';
  const facet = `${met} of ${bars.length} pass marks met${missed ? ` · ${missed} missed and kept` : ''}${open ? ` · ${open} still sealing` : ''} · point at the crystal to read each face`;
  const faceStates = bars.map((b) => (b.ok ? 1 : 3)).concat(P.sealed.map((p) => (p.state === 'open' ? 2 : p.state === 'held' ? 1 : 3)));
  const faceLabels = bars.map((b) => `${b.id} · ${b.ok ? 'met' : 'missed, kept'} · ${b.text}`).concat(P.sealed.map((p) => `${p.id} · ${p.state === 'open' ? 'sealing now' : p.state} · ${p.text}`));
  const facesJson = JSON.stringify({ faces: faceStates, labels: faceLabels, facet });

  const LOCAL_CSS = `
.hero h1{max-width:13ch}
.chart{margin-top:44px;max-width:760px}.chart svg{width:100%;height:auto;display:block}
.chart .cl{font:500 13px 'JetBrains Mono',monospace;fill:#aebecb}.chart .cn{font:500 12px 'JetBrains Mono',monospace;fill:#6f8698}.chart .ce2{fill:#49e8c8}
.chart .cr{fill:#3a4d5e}.chart .ce{fill:#49e8c8}
.flow{margin-top:44px}.flow svg{width:100%;height:auto;display:block;max-width:860px}
.flow .fb{fill:#081320;stroke:rgba(255,255,255,.14)}.flow .fk{fill:#081320;stroke:#49e8c8}.flow .ft{font:600 14px 'Hanken Grotesk',sans-serif;fill:#e9f2f6}.flow .fs{font:500 11px 'JetBrains Mono',monospace;fill:#6f8698}.flow .fa{stroke:#1f6a60;stroke-width:2;fill:none}.flow .fr{fill:#ff6b6b;font:500 11px 'JetBrains Mono',monospace}
.steps{margin:34px 0 0;padding-left:1.2em;color:var(--soft);max-width:56ch}.steps li{margin:.5em 0}
.glass{text-align:left}.glass+.glass{margin-top:22px}
.ex{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.ex button{font:500 12.5px var(--mono);color:var(--soft);background:rgba(2,7,12,.6);border:1px solid var(--line);border-radius:999px;padding:8px 14px;min-height:40px;cursor:pointer}
.ex button:hover,.ex button:focus-visible{color:var(--cyan);border-color:var(--cyan)}
.glass label{display:flex;margin:0 0 12px}.glass label input{width:100%}
.glass .two{margin-top:14px}
.box .big{font:700 22px var(--mono);color:var(--cyan);overflow-wrap:anywhere}.box .no{color:var(--red)}.box p{margin:6px 0 0;color:var(--soft);font-size:13.5px}
.trace{margin-top:44px;max-width:760px}.trace .q{color:var(--ink);font-size:15px;margin:0 0 6px}.trace ol{margin:6px 0 10px;padding-left:1.2em;color:var(--soft);font-size:14.5px}.trace li{margin:.4em 0}.trace b{color:var(--ink)}
.srow .mono{font-size:.86em;color:var(--muted)}
.act h3{font-size:21px}
details.honest .in ol,details.honest .in ul{margin:0 0 10px;padding-left:1.2em}details.honest .in li{margin:.35em 0}
details.fold{border:1px solid var(--line2);border-radius:14px;margin:12px 0;background:#040b13}
#how details.fold{margin-top:44px;max-width:860px}
details.fold .stack{margin-top:6px}
details.fold>summary{padding:16px 20px;cursor:pointer;font-weight:600;min-height:48px}
details.fold>.in{padding:0 20px 20px;color:var(--soft);font-size:14.5px;line-height:1.6;overflow-x:auto}
details.fold h3{font-family:var(--display);font-weight:500;font-size:21px;color:var(--ink);margin:26px 0 6px}
details.fold b{color:var(--ink)}details.fold a{color:var(--cyan)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13.5px;margin:10px 0}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line2);vertical-align:top}
th{font:500 11px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
ul.marks{list-style:none;padding:0;margin:10px 0}ul.marks li{margin:.55em 0}
#result .wins{margin-top:28px}
@media(max-width:760px){.hero .wrap{padding-bottom:84px}}
`;

  const flow = `<div class="flow reveal"><svg viewBox="0 0 860 300" role="img" aria-label="A question goes to a small model. The model picks a tool. The reader reads its line. The runner runs the tool. Code marks the answer. A memory of right calls feeds the model, and a second model must make the same call before an answer is kept. A plain guess is turned away.">
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1f6a60"/></marker></defs>
<rect class="fb" x="10" y="110" width="130" height="64" rx="12"/><text class="ft" x="75" y="138" text-anchor="middle">A question</text><text class="fs" x="75" y="158" text-anchor="middle">a tool can check</text>
<rect class="fk" x="190" y="110" width="140" height="64" rx="12"/><text class="ft" x="260" y="138" text-anchor="middle">Small model</text><text class="fs" x="260" y="158" text-anchor="middle">picks a tool</text>
<rect class="fb" x="380" y="110" width="120" height="64" rx="12"/><text class="ft" x="440" y="138" text-anchor="middle">Reader</text><text class="fs" x="440" y="158" text-anchor="middle">reads the line</text>
<rect class="fb" x="550" y="110" width="120" height="64" rx="12"/><text class="ft" x="610" y="138" text-anchor="middle">Runner</text><text class="fs" x="610" y="158" text-anchor="middle">runs the tool</text>
<rect class="fk" x="720" y="110" width="130" height="64" rx="12"/><text class="ft" x="785" y="138" text-anchor="middle">Mark</text><text class="fs" x="785" y="158" text-anchor="middle">code checks it</text>
<path class="fa" d="M140 142H186" marker-end="url(#ah)"/><path class="fa" d="M330 142H376" marker-end="url(#ah)"/><path class="fa" d="M500 142H546" marker-end="url(#ah)"/><path class="fa" d="M670 142H716" marker-end="url(#ah)"/>
<rect class="fb" x="190" y="14" width="140" height="56" rx="12"/><text class="ft" x="260" y="38" text-anchor="middle">Memory</text><text class="fs" x="260" y="56" text-anchor="middle">calls that were right</text>
<path class="fa" d="M260 70V106" marker-end="url(#ah)"/>
<rect class="fb" x="190" y="222" width="140" height="56" rx="12"/><text class="ft" x="260" y="246" text-anchor="middle">Second model</text><text class="fs" x="260" y="264" text-anchor="middle">must make the same call</text>
<path class="fa" d="M260 222V178" marker-end="url(#ah)"/>
<path class="fa" d="M785 110V42H334" marker-end="url(#ah)"/><text class="fs" x="560" y="34" text-anchor="middle">an agreed call is remembered</text>
<text class="fr" x="610" y="204" text-anchor="middle">a plain guess is turned away</text>
</svg></div>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Sovereign Reach</title>
<meta name="description" content="A small AI model on your own machine that picks a tool and does not guess. Measured against a bigger model, with every pass mark published first and every miss kept on the page.">
<meta name="theme-color" content="#02070c">
<style>
${read('vendor/house/house.css').trim()}
${LOCAL_CSS.trim()}
</style>
</head>
<body>
<header class="hero" id="top">
  <canvas id="crystal" role="img" aria-label="A crystal of faces. Each lit face is one pass mark: cyan when it was met, red when it was missed and kept, gold while it is still being sealed."></canvas>
  <div class="hero-shade"></div>
  <div class="wrap">
    <p class="eyebrow">AI Native Solutions · Sovereign Reach</p>
    <h1>${headline}</h1>
    <p class="sub">${sub}</p>
    <div class="cta"><a class="btn primary" href="#result">See the numbers →</a><a class="btn ghost" href="#glass">Try it yourself</a></div>
  </div>
  <p class="facet" id="facet" aria-live="polite">${esc(facet)}</p>
</header>

<section class="pad" id="result">
  <div class="wrap">
    <p class="kline reveal">Measured, not claimed</p>
    <h2 class="claim reveal">${curve ? 'Same model. Same questions. <b>Only the system changed.</b>' : 'Each number has its run file <b>one click away.</b>'}</h2>
    <div class="stats">${receipts}</div>
    ${chart}
    <div class="wins">${wins}</div>
  </div>
</section>

<section class="pad alt" id="start">
  <div class="wrap">
    <p class="kline reveal">Start here</p>
    <h2 class="claim reveal">Four steps. <b>No sign-up.</b></h2>
    <ol class="steps reveal">
      <li>Press one of the questions in the box below.</li>
      <li>Press <b>Run it</b>. The tool runs here, in your browser. Nothing is sent anywhere.</li>
      <li>Read the answer the tool gave. That is the one kept.</li>
      <li>Now change the line to a plain guess, and run it again. It is turned away.</li>
    </ol>
  </div>
</section>

<section class="pad proof" id="glass">
  <div class="wrap">
    <h2 class="hl reveal"><span class="a">Don't trust us.</span><br><span class="b">Run it.</span></h2>
    <p class="sub2 reveal">This is the same code the tests check. It runs on your device, and it sends nothing.</p>
    <div class="glass reveal">
      <h3>Ask a question a tool can check</h3>
      <div class="ex" id="examples"></div>
      <label>The question<input id="q" value="What is 17 times 23?"></label>
      <label>The one line a small model replies with<input id="call" value="TOOL: multiply(17, 23)"></label>
      <div class="row"><button id="run" class="btn primary" type="button">Run it</button></div>
      <div class="two" id="out" aria-live="polite"></div>
      <p class="out" id="menuhint"></p>
    </div>
    <div class="glass reveal" id="sum">
      <h3>Your own numbers</h3>
      <p class="hint">${M ? `In round 2, the big model was needed for ${M.bigAfter} of ${M.tasks} questions. Put in your own numbers to see that share on your work.` : 'Sealing now.'}</p>
      <div class="row"><label>Questions a month<input id="sq" inputmode="numeric" value="10000"></label><label>What one big-model call costs you<input id="sc" inputmode="decimal" value="1"></label><button id="sgo" class="btn ghost" type="button">Work it out</button></div>
      <p class="out" id="sout" aria-live="polite">${eg && eg.ok ? `${fmt(eg.bigBefore)} big-model calls become ${fmt(eg.bigAfter)}.` : ''}</p>
    </div>
  </div>
</section>

<section class="pad" id="how">
  <div class="wrap">
    <p class="kline reveal">How it works</p>
    <h2 class="claim reveal">The model points. <b>The tool answers.</b></h2>
    <p class="lede reveal">A model that works a sum out in its head can be sure and wrong. It picks a tool and code does the rest.</p>
    ${flow}
    ${trace}
    <details class="fold reveal" id="built"><summary>How it is built: eight small parts, one job each</summary><div class="in">
      <div class="stack">${partsHtml}</div>
      <p>Each part is tested by breaking it on purpose, on every change. <a href="${REPO}/actions">See the latest test run ↗</a></p></div></details>
  </div>
</section>

<section class="pad alt" id="marks">
  <div class="wrap">
    <p class="kline reveal">Pass marks made public before each run</p>
    <h2 class="claim reveal">${met} of ${bars.length} met. <b>${missed ? `${missed} missed, and kept.` : 'None missed.'}</b></h2>
    <p class="lede reveal">A pass mark is a number a run had to reach, made public first. Code checks it. Missed and kept: the run fell short and stays in red.</p>
    <div class="stack reveal">${marksHtml}</div>
  </div>
</section>
${P.sealed.length ? `
<section class="pad" id="ahead">
  <div class="wrap">
    <p class="kline reveal">Said in advance</p>
    <h2 class="claim reveal">${open ? 'Bigger models are next. <b>Our guess goes up first.</b>' : 'Our guess went up first. <b>Then the bigger model ran.</b>'}</h2>
    <p class="lede reveal">If the system sets the score, a bigger model alone should still lose to a small one inside it. We wrote that down before running it. They are not among the ${bars.length} pass marks.${broke ? ' Where we were wrong, it stays here in red.' : ''}</p>
    <div class="stack reveal">${sealedHtml}</div>
  </div>
</section>` : ''}

<section class="pad alt" id="who">
  <div class="wrap">
    <p class="kline reveal">Who it is for</p>
    <h2 class="claim reveal">Work that must be exact. <b>Something for each role.</b></h2>
    <div class="acts">${rolesHtml}</div>
  </div>
</section>

<section class="pad" id="honest">
  <div class="wrap">
    <p class="kline reveal">Said straight</p>
    <h2 class="claim reveal">What it cannot do. <b>What can go wrong.</b></h2>
    <details class="honest reveal"><summary>What this does not claim</summary><div class="in">
      <p><b>Only questions a tool can check.</b> Sums, digits, dates, primes, letter counts and text fingerprints. It says nothing about writing, advice or judgement.</p>
      <p><b>Small sets.</b> Each run is 30 to 96 questions, on one laptop with 16 GB of memory. Speed and scale were not measured.</p>
      <p><b>The big model here is a 7B model on that laptop.</b> It is not a large cloud model. No cloud model was measured.</p>
      <p><b>The questions come from our own question maker.</b> They are not a public test set.</p>
      <p><b>A tool that ran is not always the right tool.</b> A model can call the wrong tool and get a wrong answer that passes. That is why two models must agree.</p></div></details>
    <details class="honest reveal"><summary>What can go wrong</summary><div class="in">
      <p>${P.failed.length ? `${P.failed.length} pass marks were missed: ${P.failed.map((b) => b.id).join(', ')}. Each is in red above, with what happened.` : 'No pass mark was missed so far. One still can be.'}</p>
      ${M ? `<p>When two models had to agree, it got ${M.rightAfter} of ${M.tasks} right and left ${M.unanswered} unanswered. One big model got ${M.rightBefore}. It made ${M.bigAfter + M.smallAfter} calls where the big model made ${M.bigBefore}, most of them small.</p>` : ''}
      ${curve ? `<p>One small model alone in the system is not safe. In round 3 the tiny model let ${curve['qwen2.5:0.5b'].estateWrongPassed} wrong answers through and left ${curve['qwen2.5:0.5b'].estateUnfinished} unanswered, of ${n3}.</p>` : ''}
      <p>A memory that keeps every answer let through gets worse, not better. Ours keeps only calls that two models agreed on.</p>
      ${P.p3 && Array.isArray(P.p3.summary.E.memoryAtEnd) ? `<p>The memory is a plain list, and it only grows. Starting empty in round 3, it ended with ${P.p3.summary.E.memoryAtEnd.join(', ')} agreed calls in the ${P.p3.summary.E.memoryAtEnd.length} question sets. Nothing is removed yet.</p>` : ''}
      <p>A question with no tool for it cannot be answered this way. Someone has to write the tool first.</p></div></details>
    <details class="honest reveal"><summary>What you pay now, and what changes</summary><div class="in">
      <p>Most teams pay for a big model on every question, by the call or by the seat. Here the small models run on your own machine, and the big one is asked only when the small ones do not agree.</p>
      ${M ? `<p>In round 2 that was ${M.bigAfter} of ${M.tasks} questions. The box called Your own numbers applies that share to your work. It is a share from one kind of question. Yours may differ.</p>` : ''}
      <p>The code is open, under the MIT licence, at <a href="https://github.com/sjgant80-hub/sovereign-reach">github.com/sjgant80-hub/sovereign-reach</a>. There is no licence fee.</p></div></details>
    <details class="honest reveal"><summary>How you would roll it out</summary><div class="in">
      <ol><li>Pick one kind of exact work, like invoice totals or date checks.</li><li>Write a tool for each sum that work needs. Each of the 12 tools on this page is one line of code.</li><li>Run your own questions through it, and count what is right.</li><li>Keep a person on the answers it leaves unanswered.</li><li>Add a second kind of work only when the first holds up.</li></ol></div></details>
    <details class="honest reveal"><summary>Your data, who owns it, and support</summary><div class="in">
      <p>The models and the tools run on your own machine. This page cannot connect to anything: its security rules forbid it.</p>
      <p>Your copy is yours to run, change and keep, with or without us.</p>
      <p>It is supplied by ${SUPPLIER}. Support is agreed per deployment, in each deployment's agreement.</p></div></details>
    <details class="honest reveal"><summary>Which models were used</summary><div class="in">
      <p>The tiny model is qwen2.5:0.5b. The small model is llama3.2:1b. The big model is qwen2.5:7b. Round 1 also used gemma3:12b. ${bigProv ? 'These ran on the laptop' : 'All ran locally'} through Ollama, set to give the same reply each time.</p>
      ${bigProv ? `<p>The bigger model, qwen2.5:14b, ran on a Kaggle T4 graphics card, not on the laptop, so its times are not the laptop's. It is the laptop's own model file: its fingerprint (${esc(String(bigProv.digest).slice(0, 8))}) was checked before anything was measured. Where and how it ran is in <a href="runs/bigger-provenance.json">runs/bigger-provenance.json</a>.</p>` : ''}
      <p>B stands for billion: a rough count of how much a model holds. Bigger models cost more to run.</p></div></details>
    <details class="honest reveal"><summary>What a buyer walk found</summary><div class="in">
      ${walkHtml}</div></details>
  </div>
</section>

<section class="pad alt" id="full">
  <div class="wrap">
    <p class="kline reveal">Every detail</p>
    <h2 class="claim reveal">The full tables. <b>One click opens each.</b></h2>
    <details class="fold" id="fold-proof"><summary>Every run, with its table and its pass marks</summary><div class="in">
${P.detail}
    <p>Every run file is in <a href="${REPO}/tree/main/runs">the runs folder</a>. The files named prereg hold the pass marks, and each was published before its run.</p></div></details>
    <details class="fold" id="fold-paper"><summary>The idea, in one page</summary><div class="in">
      <p>A language model answers from what it remembers. On a sum or a date, what it remembers can be wrong, and it sounds just as sure. A bigger model remembers more, so it is wrong less often. It is still guessing.</p>
      <p>This build takes the guessing away. The model is given a list of tools and one job: point at the right tool, and fill in the values. Code runs the tool. Code checks the answer. The model never has to know the answer.</p>
      <p>That moves the skill out of the model. The tools hold the sums. The memory holds calls that worked, so a model that has never seen a kind of question can copy one that has. The check throws away anything that did not really run. Two models agreeing catches a call to the wrong tool.</p>
      <p>So the model becomes a part you can swap. We ran three sizes through the same system to see how much the size still mattered. The tables above are what we found, with the misses.</p>
      <p>The design idea is credited below: a system that reaches for a model as a tool, for one job, and scores what comes back.</p></div></details>
    <details class="fold" id="fold-files"><summary>The files, for an engineer</summary><div class="in">
      <div class="scroll"><table><tr><th>File</th><th>What it holds</th></tr>
      <tr><td class="mono">kernel.mjs</td><td>The tools, the reader, the runner and the mark. This page runs it as it is.</td></tr>
      <tr><td class="mono">chambers.mjs</td><td>The memory look-up, the turn order, the agreement rule and what is remembered.</td></tr>
      <tr><td class="mono">tasks.mjs</td><td>The question maker.</td></tr>
      <tr><td class="mono">saving.mjs</td><td>The sum behind Your own numbers.</td></tr>
      <tr><td class="mono">proof.mjs</td><td>Works out every pass mark on this page again from the run files.</td></tr>
      <tr><td class="mono">measure, inherit, revolver 1 to 3</td><td>The scripts that made each run. Running them needs Ollama and the models.</td></tr></table></div>
      <p>Each of the first four is tested, and its tests are attacked with small code changes on every push. <a href="${REPO}">Read the code ↗</a></p><p class="credits">${CREDIT} ${CREDIT_GARY}</p></div></details>
  </div>
</section>

<footer>
  <div class="wrap frow">
    <div><div class="brand">Sovereign Reach</div><div class="fnote">Built by Kar · MIT licence (holder Simon Gant) · supplied by ${SUPPLIER}<br>${CREDIT}<br>${CREDIT_GARY}<br>Design credit: Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026.</div></div>
    
  </div>
</footer>
<script type="module">
// a synchronous SHA-256, so the tool that needs one runs in the browser and gives the same answer as node's.
${read('page/sha256.js').trim()}
// ⟦KERNEL-BEGIN⟧ kernel.mjs, byte for byte (imports and exports removed)
${bare('kernel.mjs')}
// ⟦KERNEL-END⟧
${inline('SAVING', 'saving.mjs')}

${inline('CRYSTAL', 'vendor/house/crystal.js')}

${inline('HOUSE', 'vendor/house/house.js')}

const FACE_DATA = ${facesJson};
const MEASURED = ${JSON.stringify(M)};
${read('page/app.js').trim()}
</script>
</body>
</html>
`;
  return html;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = build(), page = new URL('./index.html', import.meta.url);
  if (process.argv.includes('--check')) {
    const cur = readFileSync(page, 'utf8').split('\r\n').join('\n');
    if (cur !== out) { console.error('index.html is not what build-house.mjs builds from runs/ and the kernel; run node build-house.mjs'); process.exit(1); }
    console.log('index.html is what build-house.mjs builds');
  } else { writeFileSync(page, out); console.log(`built index.html · ${out.length} chars`); }
}
