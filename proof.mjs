// proof.mjs — everything the page says about a measurement is WORKED OUT HERE from the files in runs/.
// Every bar is judged again in code from the raw totals. The page builder (build-house.mjs) only lays it out.
//   readProof() → { heads, inh, p1, p2, p3, p3part, bars, failed, sealed, detail }
//     bars    every pass mark written down before its run: { id, group, text, ok, got, tested }
//     sealed  what was said in advance about a bigger model: { id, text, state: 'open' | 'held' | 'broke', got }
//     detail  the full tables, as HTML, for the fold
import { readFileSync, existsSync } from 'node:fs';
import { rawCounts } from './mark-raw.mjs';

const at = (p) => new URL('./' + p, import.meta.url);
const load = (p) => (existsSync(at(p)) ? JSON.parse(readFileSync(at(p), 'utf8')) : null);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const NAME = { 'qwen2.5:0.5b': 'the tiny model', 'llama3.2:1b': 'the small model', 'qwen2.5:7b': 'the big model', 'gemma3:12b': 'the 12B model', 'qwen2.5:14b': 'the bigger model' };
export const SIZE = { 'qwen2.5:0.5b': '0.5B', 'llama3.2:1b': '1B', 'qwen2.5:7b': '7B', 'gemma3:12b': '12B', 'qwen2.5:14b': '14B' };
export const nm = (m) => (NAME[m] ? `${NAME[m]} (${SIZE[m]})` : m);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const P3 = 'runs/revolver3-20261205_20261206_20261207.json';
export const REPLIES = 'runs/replies-revolver3-20261205_20261206_20261207.json';
export const FILES = { heads: ['runs/20261201.json', 'runs/20261202.json'], inh: 'runs/inherit-20261203-qwen2.5_0.5b.json', p1: 'runs/revolver-20261204.json', p2: 'runs/revolver2-20261205_20261206_20261207.json', p3: P3, replies: REPLIES, bigger: 'runs/bigger-20261205_20261206_20261207.json' };

export function readProof() {
  const bars = [], out = [];
  let fairRaw = null; // round 3: each bare model's score by the fair mark (answer present as a whole token)
  const bar = (group, id, text, ok, got, tested = true) => { const b = { group, id, text, ok: ok === true, got: String(got), tested }; bars.push(b); return b; };
  const row = (cells, tag = 'td') => '<tr>' + cells.map((c) => `<${tag}>${c}</${tag}>`).join('') + '</tr>';
  const table = (head, rows) => `<div class="scroll"><table>${row(head, 'th')}${rows.map((r) => row(r)).join('')}</table></div>`;
  const marks = (group) => '<ul class="marks">' + bars.filter((b) => b.group === group).map((b) => `<li><span class="tag ${b.ok ? 'cy' : 'rd'}">${b.ok ? (b.tested ? 'met' : 'met · not tested') : 'missed · kept'}</span> <b>${b.id}.</b> ${esc(b.text)} <span class="dim">${esc(b.got)}</span></li>`).join('') + '</ul>';

  // ── 1 · the first head-to-heads ──
  const heads = FILES.heads.map(load).filter(Boolean);
  if (heads.length === 2) {
    const [a, b] = heads;
    out.push('<h3>1. A small model with tools against a big one without</h3>');
    out.push('<p>The small model must answer by calling a tool. The big model answers from memory. Each run is 30 fresh questions.</p>');
    out.push(table(['Model with tools', 'Right with tools', 'Called a tool', 'Big model alone, right'], heads.map((r) => [esc(nm(r.small)), `${r.smallRight} of ${r.n}`, `${r.reached} of ${r.n}`, `${r.bigRight} of ${r.n}`])));
    out.push(`<p>${esc(cap(nm(a.small)))} lost. It only called a tool ${a.reached} times in ${a.n}. ${esc(cap(nm(b.small)))} won. The two runs used different questions, so they are not a like-for-like pair.</p>`);
    bar('first', 'H1', `${cap(nm(a.small))} with tools gets more right than the big model alone.`, a.smallRight > a.bigRight, `${a.smallRight} against ${a.bigRight}`);
    bar('first', 'H2', `${cap(nm(b.small))} with tools gets more right than the big model alone.`, b.smallRight > b.bigRight, `${b.smallRight} against ${b.bigRight}`);
    out.push(marks('first'));
  }

  // ── 2 · the inheritance ──
  const inh = load(FILES.inh);
  if (inh) {
    const { A, B, C } = inh.score;
    out.push('<h3>2. A skill kept in memory, not in the model</h3>');
    out.push(`<p>The system kept ${inh.memoryFrom.reaches} correct tool calls made by ${esc(nm(inh.memoryFrom.model))}. ${esc(cap(nm(inh.body)))}, from a different maker, was shown the ${inh.k} most similar ones. Code picked them. No model was retrained.</p>`);
    out.push(table(['Who answered', 'Right', 'Called a tool'], [
      [`${esc(nm(inh.body))}, alone with tools`, `${A.right} of ${inh.n}`, `${A.reached} of ${inh.n}`],
      [`${esc(nm(inh.body))}, with the remembered calls`, `${B.right} of ${inh.n}`, `${B.reached} of ${inh.n}`],
      [`${esc(nm(inh.big))}, no tools`, `${C.right} of ${inh.n}`, 'none'],
    ]));
    bar('memory', 'I1', 'With the memory, it calls a tool at least 20 times in 30.', B.reached >= 20, `${B.reached}`);
    bar('memory', 'I2', 'With the memory, it gets more right than the big model alone.', B.right > C.right, `${B.right} against ${C.right}`);
    bar('memory', 'I3', 'With the memory, it gets at least 8 more right than it does without.', B.right - A.right >= 8, `${B.right - A.right} more`);
    out.push(marks('memory'));
    out.push('<p class="dim">One run, one set of 30 questions.</p>');
  }

  // ── 3 · the models take turns ──
  const p1 = load(FILES.p1), p2 = load(FILES.p2), p3 = load(FILES.p3);
  const p3part = p3 ? null : load(P3.replace('.json', '-incomplete.json'));
  if (p1 || p2) {
    out.push('<h3>3. Models take turns, and every answer is checked</h3>');
    out.push('<p>The memory, the tools and the check stay fixed. The models take turns. An answer counts only if a tool really ran. If a model fails, the next one takes the same question.</p>');
  }
  if (p1) {
    const [fx, rv, st] = p1.arms.map((a) => a.totals);
    const same = JSON.stringify(p1.arms[1].records) === JSON.stringify(p1.arms[2].records);
    const label = ['One big model, every time', 'Four models take turns', 'Turns, and a failing model is dropped'];
    out.push(`<p><b>Round 1.</b> ${p1.n} questions, four models.</p>`);
    out.push(table(['Set-up', 'Right', 'Wrong but let through', 'Calls', 'Big-model calls'], p1.arms.map((a, i) => [label[i], `${a.totals.right} of ${p1.n}`, a.totals.wrongPassed, a.totals.shots, a.totals.bigShots])));
    bar('turns1', 'R1', 'Taking turns gets at least as many right as one big model.', rv.right >= fx.right, `${rv.right} against ${fx.right}`);
    bar('turns1', 'R2', 'Taking turns makes fewer big-model calls.', rv.bigShots < fx.bigShots, `${rv.bigShots} against ${fx.bigShots}`);
    bar('turns1', 'R3', 'Dropping a model that keeps failing does no harm.', st.right >= rv.right && st.shots <= rv.shots, same ? 'no model failed enough to be dropped' : `${st.right} right, ${st.shots} calls`, !same);
    bar('turns1', 'R4', 'Taking turns lets no more wrong answers through than one big model.', rv.wrongPassed <= fx.wrongPassed, `${rv.wrongPassed} against ${fx.wrongPassed}`);
    out.push(marks('turns1'));
    out.push('<p class="dim">Every set-up scored full marks. So this round shows the saving in big-model calls, and nothing about quality.</p>');
  }
  if (p2) {
    const s = p2.summary, n = p2.seeds.length * p2.n;
    const first = pct(s.coldSmallestFirstHalf.passed, s.coldSmallestFirstHalf.of), second = pct(s.coldSmallestSecondHalf.passed, s.coldSmallestSecondHalf.of);
    out.push(`<p><b>Round 2.</b> ${n} questions in ${p2.seeds.length} sets. Three models, smallest first.</p>`);
    out.push(table(['Set-up', 'Right', 'Wrong but let through', 'Calls', 'Big-model calls'], [
      ['One big model, every time', `${s.right.A} of ${n}`, s.wrongPassed.A, s.shots.A, s.bigShots.A],
      ['Smallest first', `${s.right.B} of ${n}`, s.wrongPassed.B, s.shots.B, s.bigShots.B],
      ['Empty memory that keeps every answer let through', `${s.right.C} of ${n}`, s.wrongPassed.C, s.shots.C, s.bigShots.C],
      ['Two models must agree', `${s.right.D} of ${n}`, s.wrongPassed.D, s.shots.D, s.bigShots.D],
    ]));
    bar('turns2', 'U1', 'Smallest first gets as many right as one big model, with a quarter of its big-model calls.', s.right.B >= s.right.A && s.bigShots.B * 4 <= s.bigShots.A, `${s.right.B} against ${s.right.A} right`);
    bar('turns2', 'U2', 'From an empty memory, the tiny model improves by 15 points in the second half, and the total stays within 3 of the big model.', second - first >= 15 && s.right.C >= s.right.A - 3, `${first}% then ${second}%; ${s.right.C} right`);
    bar('turns2', 'U3', 'Making two models agree lets through no more wrong answers than smallest first.', s.wrongPassed.D <= s.wrongPassed.B, `${s.wrongPassed.D} against ${s.wrongPassed.B}`, s.wrongPassed.B > 0);
    out.push(marks('turns2'));
    out.push('<p class="dim">Smallest first, alone, let wrong answers through. Keeping every answer made it worse. Two models agreeing fixed both.</p>');
  }
  if (p3 && p3.summary.complete) {
    const s = p3.summary, n = s.tasksPerArm, c = s.curve;
    const rep = load(FILES.replies), rc = rep ? rawCounts(rep) : null;
    const fair = (m) => (rc ? rc[m].present : c[m].raw);   // the fair raw mark the page leads with
    const strictOf = (m) => (rc ? rc[m].strict : c[m].raw); // the run file's own strict mark
    const sign = (x) => (x >= 0 ? '+' : '') + x;
    const raw7 = fair('qwen2.5:7b'), models = Object.keys(c);
    fairRaw = Object.fromEntries(models.map((m) => [m, fair(m)]));
    out.push(`<p><b>Round 3.</b> The same ${n} questions. Can it learn safely from nothing? And what sets the score: the model, or the system around it?</p>`);
    out.push(`<p>Empty memory, two models must agree, and only agreed calls are kept: <b>${s.E.right} of ${n}</b> right, ${s.E.wrongPassed} wrong but let through, ${s.E.unfinished} left unanswered, ${s.E.bigShots} big-model calls.</p>`);
    out.push(table(['Model', 'Alone', 'In the system, alone', 'Gain', 'Wrong but let through', 'Left unanswered'], Object.entries(c).map(([m, v]) => [esc(nm(m)), `${fair(m)} of ${n}`, `${v.estate} of ${n}`, sign(v.estate - fair(m)), v.estateWrongPassed, v.estateUnfinished])));
    out.push(`<p class="dim">A bare model is marked the fair way: its answer counts if it turns up in what it wrote, as a whole number or word. Marked strictly — the first line must be the answer and nothing else — it scores lower still (${models.map((m) => `${SIZE[m]} ${strictOf(m)}`).join(', ')}), which would make the system look better, not worse.</p>`);
    if (rep) out.push(`<p class="dim">Every reply is in the record. To re-work these numbers yourself, with no model: open <code>${esc(FILES.replies)}</code> and run <code>node remark.mjs verify</code>.</p>`);
    bar('turns3', 'V1', `Learning from nothing lets through at most 1 wrong answer and gets at least 90 right of ${n}.`, s.E.wrongPassed <= 1 && s.E.right >= 90, `${s.E.right} right, ${s.E.wrongPassed} wrong let through`);
    bar('turns3', 'V2', 'It needs the big model less in the second half of each set than in the first.', s.E.bigShotsSecondHalf < s.E.bigShotsFirstHalf, `${s.E.bigShotsFirstHalf} calls, then ${s.E.bigShotsSecondHalf}`);
    bar('turns3', 'V3', 'The tiny model in the system beats the big model alone. So does the small model.', c['qwen2.5:0.5b'].estate > raw7 && c['llama3.2:1b'].estate > raw7, `${c['qwen2.5:0.5b'].estate} and ${c['llama3.2:1b'].estate} against ${raw7}`);
    bar('turns3', 'V4', `Every model gains at least 30 of ${n} from the system.`, models.every((m) => c[m].estate - fair(m) >= 30), models.map((m) => sign(c[m].estate - fair(m))).join(', '));
    out.push(marks('turns3'));
  } else if (p3part) {
    out.push(`<p><b>Round 3.</b> Still running: ${p3part.summary.seedsScored.length} of ${p3part.seeds.length} question sets are complete. Nothing is scored until all are in.</p>`);
  }

  // ── said in advance, about bigger models ──
  // Each is judged here, in code, from the bigger model's totals and round 3's. The run file's own word is not taken.
  const sealed = [];
  const pre3 = load('runs/prereg-revolver3.json'), preB = load('runs/prereg-bigger.json'), big = load(FILES.bigger);
  const B = big && big.summary && big.summary.complete && p3 && p3.summary.complete ? { raw: big.summary.raw, est: big.summary.estate, wrong: big.summary.estateWrongPassed, c: p3.summary.curve } : null;
  const RULES = {
    B0: (x) => [x.raw < x.c['llama3.2:1b'].estate, `${x.raw} against ${x.c['llama3.2:1b'].estate}`],
    B1: (x) => [x.raw < x.c['qwen2.5:0.5b'].estate, `${x.raw} against ${x.c['qwen2.5:0.5b'].estate}`],
    B2: (x) => [x.est - x.raw >= 30, `${x.est - x.raw >= 0 ? '+' : ''}${x.est - x.raw}`],
    B3: (x) => [x.raw - x.c['qwen2.5:7b'].raw <= 20, `${x.raw} against ${x.c['qwen2.5:7b'].raw}`],
    B4: (x) => [x.est >= 94 && x.wrong === 0, `${x.est} right, ${x.wrong} wrong let through`],
  };
  const push = (id, text) => { const r = B && RULES[id] ? RULES[id](B) : null; sealed.push({ id, text, state: r ? (r[0] === true ? 'held' : 'broke') : 'open', got: r ? r[1] : '' }); };
  if (pre3 && pre3['sealed prediction for a bigger body, not run tonight']) push('B0', 'The bigger model (14B), alone, gets fewer right on the round 3 questions than the small model (1B) in the system.');
  if (preB) for (const p of preB.predictions) push(p.id, p.plain);
  if (sealed.length) {
    out.push('<h3>Said in advance, about a bigger model</h3>');
    out.push('<p>Before a bigger model is measured, the expected result is written down and published. Then it is run.</p>');
    out.push('<ul class="marks">' + sealed.map((p) => `<li><span class="tag ${p.state === 'open' ? 'gd' : p.state === 'held' ? 'cy' : 'rd'}">${p.state === 'open' ? 'sealing now' : p.state === 'held' ? 'held' : 'broke · kept'}</span> <b>${p.id}.</b> ${esc(p.text)} <span class="dim">${esc(p.got)}</span></li>`).join('') + '</ul>');
  }
  return { heads, inh, p1, p2, p3: p3 && p3.summary.complete ? p3 : null, p3part, fairRaw, bars, failed: bars.filter((b) => !b.ok), sealed, detail: out.join('\n') };
}
