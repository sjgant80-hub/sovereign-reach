// the page's own script: the glass (it runs the gated code above), the sum, and the house layer.
const $ = (id) => document.getElementById(id);
const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const EXAMPLES = [
  ['What is 17 times 23?', 'TOOL: multiply(17, 23)'],
  ['How many r in "strawberry"?', 'TOOL: letter_count("r", "strawberry")'],
  ['Which is larger, 9.11 or 9.9?', 'TOOL: larger(9.11, 9.9)'],
  ['Is 1009 a prime number?', 'TOOL: is_prime(1009)'],
  ['What is the last digit of 7 to the power 2026?', 'TOOL: power_last_digit(7, 2026)'],
  ['What day of the week was 2000-01-01?', 'TOOL: weekday(2000-01-01)'],
  ['What is the fingerprint of the text "abc"?', 'TOOL: sha256_8("abc")'],
  ['A plain guess, with no tool', 'ANSWER: 391'],
];
const box = (title, body, note) => `<div class="box"><h4>${title}</h4>${body}${note ? `<p>${note}</p>` : ''}</div>`;

function run() {
  const res = resolve($('call').value);            // the gated code: a question a tool can check forbids a plain answer
  const out = [];
  if (res.ok && res.via === 'tool') {
    out.push(box('The model pointed at', `<pre>${safe(res.tool)}(${res.args.map(safe).join(', ')})</pre>`, 'It picked a tool and filled in the values. It did not try to answer.'));
    out.push(box('The tool ran. This answer is kept', `<div class="big">${safe(res.answer)}</div>`, 'Worked out by code, here in your browser. Run it again and it is the same.'));
  } else if (!res.ok && res.via === 'direct') {
    out.push(box('Turned away', `<pre class="no">${safe(res.why)}</pre>`, 'A plain answer is a guess. On a question a tool can check, a guess is not kept.'));
    out.push(box('Nothing is kept', '<div class="big no">no answer</div>', 'The next model would be asked. If none can call a tool, a person is.'));
  } else if (!res.ok && res.via === 'tool') {
    out.push(box('The call did not fit the tool', `<pre class="no">${safe(res.why)}</pre>`, 'A clean no. A bad value never crashes it.'));
    out.push(box('Nothing is kept', '<div class="big no">no answer</div>', 'Fix the values and run it again.'));
  } else {
    out.push(box('Not a tool call', `<pre class="no">${safe(res.why)}</pre>`, 'Press a question above, or write TOOL: name(values).'));
    out.push(box('Nothing is kept', '<div class="big no">no answer</div>', ''));
  }
  $('out').innerHTML = out.join('');
}

function sum() {
  const r = SAVING.saving($('sq').value, $('sc').value, MEASURED);
  $('sout').textContent = !r.ok ? 'Cannot work that out: ' + r.why + '.'
    : `${commas(r.bigBefore)} big-model calls become ${commas(r.bigAfter)}. Cost of big-model calls: ${commas(r.costBefore)} becomes ${commas(r.costAfter)}, so ${commas(r.saved)} less. It adds ${commas(r.small)} small-model calls on your own machine.`;
}

const exBox = $('examples');
for (const [q, call] of EXAMPLES) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = q;
  b.onclick = () => { $('q').value = q; $('call').value = call; run(); };
  exBox.appendChild(b);
}
$('menuhint').textContent = 'Tools it can call: ' + menu().map((m) => m.split(' — ')[0]).join(' · ');
$('run').onclick = run;
$('call').addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
$('sgo').onclick = sum;
for (const id of ['sq', 'sc']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') sum(); });
run();
if (MEASURED) sum();

// the house layer: the crystal lit by the pass marks worked out at build time, and links that open their fold
const crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
if (crystal) {
  crystal.setFaces(Array.from({ length: CRYSTAL.FACES }, (_, i) => FACE_DATA.faces[i % FACE_DATA.faces.length]));
  crystal.onHover((i) => { const l = i == null || i < 0 ? '' : FACE_DATA.labels[i % FACE_DATA.labels.length]; $('facet').textContent = l || FACE_DATA.facet; });
  HOUSE.bindScroll(crystal, 0.9);
}
const openTo = (id) => { const t = document.getElementById(id); if (!t) return false; for (let e = t; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; t.scrollIntoView({ block: 'start' }); return true; };
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return; const id = decodeURIComponent(a.getAttribute('href').slice(1)); if (id && openTo(id)) { e.preventDefault(); history.replaceState(null, '', '#' + id); } });
if (location.hash) openTo(decodeURIComponent(location.hash.slice(1)));
HOUSE.reveal(document);
HOUSE.light(document);
