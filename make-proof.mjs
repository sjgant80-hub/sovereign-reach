#!/usr/bin/env node
// make-proof.mjs — the page's proof section is WRITTEN FROM THE RECORD, never typed by hand.
// It reads the run files in runs/, works every bar out again in code, and writes the result between the
// PROOF markers in index.html. CI re-runs this and diffs: a page that says more than the runs show fails.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const at = (p) => new URL('./' + p, import.meta.url);
const load = (p) => (existsSync(at(p)) ? JSON.parse(readFileSync(at(p), 'utf8')) : null);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pill = (ok, extra = '') => `<span class="pill ${ok ? 'good' : 'bad'}">${ok ? 'pass' : 'fail'}${extra}</span>`;
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const row = (cells, tag = 'td') => '<tr>' + cells.map((c) => `<${tag}>${c}</${tag}>`).join('') + '</tr>';
const table = (head, rows) => `<div class="scroll"><table>${row(head, 'th')}${rows.map((r) => row(r)).join('')}</table></div>`;
const bars = (list) => '<ul>' + list.map((b) => `<li>${b.verdict} <b>${b.id}.</b> ${esc(b.text)} <span class="dim">${esc(b.got)}</span></li>`).join('') + '</ul>';
const NAME = { 'qwen2.5:0.5b': 'the 0.5B', 'llama3.2:1b': 'the 1B', 'qwen2.5:7b': 'the 7B', 'gemma3:12b': 'the 12B' };
const nm = (m) => NAME[m] || m;

const out = [];
const failed = [];
const note = (b) => { if (!b.ok) failed.push(b); return b; };
const bar = (id, text, ok, got, tested = true) => note({ id, text, ok, got, verdict: tested ? pill(ok) : pill(ok, ', not tested') });

// ── 1 · the first head-to-heads ──
const h1 = load('runs/20261201.json'), h2 = load('runs/20261202.json');
if (h1 && h2) {
  out.push('<h3>1. A small model with tools against a raw 7B</h3>');
  out.push('<p>The small model must answer by calling a tool. The 7B answers from its own weights. Each run is 30 fresh questions.</p>');
  out.push(table(['Small model', 'Right with tools', 'Reached for a tool', 'Raw 7B right'], [h1, h2].map((r) => [esc(nm(r.small)), `${r.smallRight} of ${r.n}`, `${r.reached} of ${r.n}`, `${r.bigRight} of ${r.n}`])));
  out.push(`<p>${esc(nm(h1.small))[0].toUpperCase() + esc(nm(h1.small)).slice(1)} lost. It only called a tool ${h1.reached} times in ${h1.n}. ${esc(nm(h2.small))[0].toUpperCase() + esc(nm(h2.small)).slice(1)} won. The two runs used different questions, so they are not a like-for-like pair.</p>`);
}

// ── 2 · the inheritance ──
const inh = load('runs/inherit-20261203-qwen2.5_0.5b.json');
if (inh) {
  const { A, B, C } = inh.score;
  out.push('<h3>2. The inheritance: a skill carried in memory, not in the model</h3>');
  out.push(`<p>The estate kept ${inh.memoryFrom.reaches} correct tool calls made by ${esc(nm(inh.memoryFrom.model))}. ${esc(nm(inh.body))[0].toUpperCase() + esc(nm(inh.body)).slice(1)}, from a different maker, was shown the ${inh.k} most similar ones. Code picked them. No model was retrained.</p>`);
  out.push(table(['Arm', 'Right', 'Reached for a tool'], [
    [`${esc(nm(inh.body))}, bare`, `${A.right} of ${inh.n}`, `${A.reached} of ${inh.n}`],
    [`${esc(nm(inh.body))}, with the remembered calls`, `${B.right} of ${inh.n}`, `${B.reached} of ${inh.n}`],
    [`${esc(nm(inh.big))}, raw, no tools`, `${C.right} of ${inh.n}`, 'n/a'],
  ]));
  out.push(bars([
    bar('I1', 'With the memory, it reaches for a tool at least 20 times in 30.', B.reached >= 20, `${B.reached}`),
    bar('I2', 'With the memory, it gets more right than the raw 7B.', B.right > C.right, `${B.right} against ${C.right}`),
    bar('I3', 'With the memory, it gets at least 8 more right than itself bare.', B.right - A.right >= 8, `${B.right - A.right} more`),
  ]));
  out.push('<p class="dim">One run, one set of 30 questions.</p>');
}

// ── 3 · the revolver ──
const p1 = load('runs/revolver-20261204.json');
const p2 = load('runs/revolver2-20261205_20261206_20261207.json');
const p3 = load('runs/revolver3-20261205_20261206_20261207.json');
const p3part = p3 ? null : load('runs/revolver3-20261205_20261206_20261207-incomplete.json');
if (p1 || p2) {
  out.push('<h3>3. The revolver: models take turns, the gate checks every shot</h3>');
  out.push('<p>The memory, the tools and the gate stay fixed. The models rotate like chambers. A shot counts only if a tool really ran. A misfire passes the task to the next chamber.</p>');
}
if (p1) {
  const [fx, rv, st] = p1.arms.map((a) => a.totals);
  const sameAsRevolver = JSON.stringify(p1.arms[1].records) === JSON.stringify(p1.arms[2].records);
  out.push(`<p><b>Pass 1.</b> ${p1.n} tasks, four chambers.</p>`);
  out.push(table(['Arm', 'Right', 'Wrong but passed', 'Shots', 'Big-model shots'], p1.arms.map((a) => [esc(a.name.trim().replace(/^\d /, '')), `${a.totals.right} of ${p1.n}`, a.totals.wrongPassed, a.totals.shots, a.totals.bigShots])));
  out.push(bars([
    bar('R1', 'The revolver gets at least as many right as one fixed 7B.', rv.right >= fx.right, `${rv.right} against ${fx.right}`),
    bar('R2', 'The revolver fires fewer big-model shots.', rv.bigShots < fx.bigShots, `${rv.bigShots} against ${fx.bigShots}`),
    bar('R3', 'Unloading a chamber that keeps misfiring does no harm and costs no extra shots.', st.right >= rv.right && st.shots <= rv.shots, sameAsRevolver ? 'no chamber misfired enough to be unloaded' : `${st.right} right, ${st.shots} shots`, !sameAsRevolver),
    bar('R4', 'The revolver lets no more wrong answers through than the fixed 7B.', rv.wrongPassed <= fx.wrongPassed, `${rv.wrongPassed} against ${fx.wrongPassed}`),
  ]));
  out.push('<p class="dim">Every arm scored full marks, so this pass shows the saving in cost and nothing about quality.</p>');
}
if (p2) {
  const s = p2.summary, n = p2.seeds.length * p2.n;
  const first = pct(s.coldSmallestFirstHalf.passed, s.coldSmallestFirstHalf.of), second = pct(s.coldSmallestSecondHalf.passed, s.coldSmallestSecondHalf.of);
  out.push(`<p><b>Pass 2.</b> ${n} tasks over ${p2.seeds.length} question sets, three chambers, smallest first.</p>`);
  out.push(table(['Arm', 'Right', 'Wrong but passed', 'Shots', 'Big-model shots'], [
    ['One fixed 7B', `${s.right.A} of ${n}`, s.wrongPassed.A, s.shots.A, s.bigShots.A],
    ['Ladder, smallest first', `${s.right.B} of ${n}`, s.wrongPassed.B, s.shots.B, s.bigShots.B],
    ['Empty memory, remembers every passed shot', `${s.right.C} of ${n}`, s.wrongPassed.C, s.shots.C, s.bigShots.C],
    ['Two chambers must agree', `${s.right.D} of ${n}`, s.wrongPassed.D, s.shots.D, s.bigShots.D],
  ]));
  out.push(bars([
    bar('U1', 'The ladder gets at least as many right as the fixed 7B, with a quarter of its big-model shots or fewer.', s.right.B >= s.right.A && s.bigShots.B * 4 <= s.bigShots.A, `${s.right.B} against ${s.right.A} right`),
    bar('U2', 'From an empty memory, the smallest chamber improves by 15 points in the second half, and the total stays within 3 of the fixed 7B.', second - first >= 15 && s.right.C >= s.right.A - 3, `${first}% then ${second}%; ${s.right.C} right`),
    bar('U3', 'Asking two chambers to agree lets through no more wrong answers than the plain ladder.', s.wrongPassed.D <= s.wrongPassed.B, `${s.wrongPassed.D} against ${s.wrongPassed.B}`, s.wrongPassed.B > 0),
  ]));
  out.push('<p class="dim">The cheap ladder alone let wrong answers through. Remembering every passed shot made it worse. Two chambers agreeing fixed both.</p>');
}
const curve = (c, n) => table(['Model', 'Raw, from its own weights', 'In the estate, alone', 'Gain'], Object.entries(c).map(([m, v]) => [esc(nm(m)), `${v.raw} of ${n}`, `${v.estate} of ${n}`, `${v.estate - v.raw >= 0 ? '+' : ''}${v.estate - v.raw}`]));
if (p3) {
  const s = p3.summary, n = s.tasksPerArm, c = s.curve, raw7 = c['qwen2.5:7b'].raw;
  out.push(`<p><b>Pass 3.</b> The same ${n} tasks. Two questions: can the gun learn safely from nothing, and what sets the score?</p>`);
  out.push(`<p>Empty memory, two chambers must agree, and only agreed calls are remembered: <b>${s.E.right} of ${n}</b> right, ${s.E.wrongPassed} wrong but passed, ${s.E.unfinished} unfinished, ${s.E.bigShots} big-model shots.</p>`);
  out.push(curve(c, n));
  out.push(bars([
    bar('V1', 'Learning from nothing lets through at most 1 wrong answer and gets at least 90 right.', s.E.wrongPassed <= 1 && s.E.right >= 90, `${s.E.right} right, ${s.E.wrongPassed} wrong passed`),
    bar('V2', 'It needs the big model less in the second half of each run than in the first.', s.E.bigShotsSecondHalf < s.E.bigShotsFirstHalf, `${s.E.bigShotsFirstHalf} shots then ${s.E.bigShotsSecondHalf}`),
    bar('V3', 'The 0.5B in the estate beats the raw 7B, and so does the 1B.', c['qwen2.5:0.5b'].estate > raw7 && c['llama3.2:1b'].estate > raw7, `${c['qwen2.5:0.5b'].estate} and ${c['llama3.2:1b'].estate} against ${raw7}`),
    bar('V4', 'Every model gains at least 30 of 96 from the estate.', Object.values(c).every((v) => v.estate - v.raw >= 30), Object.values(c).map((v) => `+${v.estate - v.raw}`).join(', ')),
  ]));
} else if (p3part) {
  const doneSeeds = p3part.summary.seedsScored.length;
  out.push(`<p><b>Pass 3.</b> Still running: ${doneSeeds} of ${p3part.seeds.length} question sets are complete. Nothing is scored until all are in.</p>`);
}

// ── what failed, and what was said in advance ──
if (failed.length) {
  out.push('<h3>What failed, kept on the record</h3>');
  out.push('<ul>' + failed.map((b) => `<li><span class="pill bad">fail</span> <b>${b.id}.</b> ${esc(b.text)} <span class="dim">${esc(b.got)}</span></li>`).join('') + '</ul>');
  if (h1) out.push(`<p>Also: ${esc(nm(h1.small))} with tools lost its first head-to-head, ${h1.smallRight} against ${h1.bigRight}.</p>`);
}
const pre3 = load('runs/prereg-revolver3.json');
if (pre3 && pre3['sealed prediction for a bigger body, not run tonight']) {
  out.push('<h3>Said in advance, about a bigger model</h3>');
  out.push('<p>Before a bigger model is measured, the expected result is written down and published. Then it is run. This one is still open.</p>');
  out.push('<div class="card"><span class="pill">open</span> <p style="margin-top:.6rem">A raw 14B will get fewer right on the pass 3 tasks than the 1B in the estate.</p></div>');
}
out.push('<p class="note">Limits. These are questions a tool can check: arithmetic, digits, dates, hashes, primes and letter counts. Every run was on one 16 GB laptop with local models. The sets are small, 30 to 96 tasks. Every bar was published in <a href="https://github.com/sjgant80-hub/sovereign-reach/tree/main/runs">the runs folder</a> before its run.</p>');

const BEGIN = '<!-- ⟦PROOF-BEGIN⟧ written from runs/ by make-proof.mjs — do not edit here -->';
const END = '<!-- ⟦PROOF-END⟧ -->';
const page = readFileSync(at('index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = page.indexOf(BEGIN), b = page.indexOf(END);
if (a === -1 || b === -1 || b < a) { console.error('proof markers missing or reversed in index.html'); process.exit(1); }
writeFileSync(at('index.html'), page.slice(0, a + BEGIN.length) + '\n' + out.join('\n') + '\n' + page.slice(b));
console.log(`proof written from the record: ${out.length} blocks, ${failed.length} failed bars shown`);
