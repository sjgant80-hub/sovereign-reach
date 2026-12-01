// kernel.test.mjs — the sovereign-reach rail. Plain script: any failed check throws and exits non-zero.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import K, { TOOLS, read, resolve, mark, menu } from './kernel.mjs';

let n = 0;
const ok = (c, what) => { assert.ok(c, what); n++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); n++; };
const R = (reply, opts) => resolve(reply, opts);

console.log('=== the rail: each tool is a pure, re-runnable function ===');
{
  eq(TOOLS.multiply.run(17, 23), '391', '17 × 23');
  eq(TOOLS.add.run('2', '40'), '42', 'add takes strings');
  eq([TOOLS.mod.run(123456789, 97), TOOLS.mod.run(-1, 97), TOOLS.mod.run(5, 1)], ['39', '96', '0'], 'mod, always 0..d-1 even for negatives');
  eq(TOOLS.power_last_digit.run(7, 2026), '9', 'last digit of 7^2026');
  eq(TOOLS.power_last_digit.run(2, 10), '4', 'last digit of 1024');
  eq([TOOLS.is_prime.run(1009), TOOLS.is_prime.run(1), TOOLS.is_prime.run(1000)], ['yes', 'no', 'no'], 'prime');
  eq(TOOLS.letter_count.run('r', 'strawberry'), '3', 'letters, case-folded');
  eq(TOOLS.letter_count.run('E', 'nevertheless'), '4', 'letter is folded too');
  eq(TOOLS.sha256_8.run('abc'), createHash('sha256').update('abc').digest('hex').slice(0, 8), 'the real hash of abc');
  ok(TOOLS.sha256_8.run('abc') !== createHash('sha256').update('').digest('hex').slice(0, 8), 'and NOT the hash of empty text (the sitting trap)');
  eq([TOOLS.days_between.run('2026-01-01', '2026-03-01'), TOOLS.days_between.run('2026-03-01', '2026-01-01')], ['59', '-59'], 'days, signed');
  eq(TOOLS.weekday.run('2000-01-01'), 'saturday', 'weekday');
  eq(TOOLS.digit_sum.run(32768), '26', 'digit sum of 2^15');
  eq([TOOLS.larger.run('9.11', '9.9'), TOOLS.larger.run(9.9, 9.9)], ['9.9', '9.9'], 'larger, the 9.11 trap');
  eq([TOOLS.compare.run(1, 2), TOOLS.compare.run(2, 2), TOOLS.compare.run(3, 2)], ['less', 'equal', 'greater'], 'compare');
  // boundaries, so the gate cannot flip a < to a <= and live
  eq([TOOLS.is_prime.run(2), TOOLS.is_prime.run(3), TOOLS.is_prime.run(4), TOOLS.is_prime.run(9), TOOLS.is_prime.run(0)], ['yes', 'yes', 'no', 'no', 'no'], 'prime at the edges: 2 and 3 yes, 4 and 9 (d*d=n) no, 0 no');
  eq([TOOLS.power_last_digit.run(3, 0), TOOLS.power_last_digit.run(3, 1), TOOLS.power_last_digit.run(3, 2)], ['1', '3', '9'], 'power loop runs exactly exp times: 3^0=…1, 3^1=…3, 3^2=…9');
  eq([TOOLS.digit_sum.run(0), TOOLS.digit_sum.run(-19)], ['0', '10'], 'digit sum of 0, and of a negative by magnitude');
}
console.log('=== dates: only a real calendar date is taken ===');
{
  eq(TOOLS.days_between.run('2024-02-28', '2024-03-01'), '2', '2024 is a leap year: Feb 29 exists');
  for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-01-32', '2026-1-1', '2026/01/01', 'tomorrow', '']) {
    let threw = false; try { TOOLS.weekday.run(bad); } catch { threw = true; }
    ok(threw, `not a real date, refused: "${bad}"`);
  }
  eq([TOOLS.weekday.run('2024-02-29'), TOOLS.weekday.run(' 2000-01-01 ')], ['thursday', 'saturday'], 'a real leap day, and surrounding spaces, are fine');
}
console.log('=== the rail: a bad argument is a clean refusal, never a crash ===');
{
  for (const [t, a] of [['multiply', ['x', 2]], ['mod', [5, 0]], ['is_prime', [2.5]], ['power_last_digit', [2, -1]], ['days_between', ['2026-13-01', '2026-01-01']], ['weekday', ['nope']], ['digit_sum', ['x']]]) {
    let threw = false; try { TOOLS[t].run(...a); } catch { threw = true; }
    ok(threw, `${t}(${a.join(',')}) throws rather than returning nonsense`);
  }
  // resolve turns that throw into ok:false, never an exception
  eq(R('TOOL: mod(5, 0)'), { ok: false, via: 'tool', tool: 'mod', args: ['5', '0'], why: 'no remainder by zero' }, 'a throwing tool call is a clean refusal');
}
console.log('=== read: the shapes a model might use to reach for a tool ===');
{
  eq(read('TOOL: multiply(17, 23)'), { kind: 'call', tool: 'multiply', args: ['17', '23'] }, 'TOOL: name(a, b)');
  eq(read('call = is_prime(1009)').tool, 'is_prime', 'CALL= and any case');
  eq(read('here you go\nTOOL: sha256_8("abc")\nhope that helps').args, ['abc'], 'a call on its own line amid chatter, quotes stripped');
  eq(read('TOOL: letter_count(letter="r", word="strawberry")').args, ['r', 'strawberry'], 'named arguments');
  eq(read('TOOL: letter_count(word=strawberry, letter=r)').args, ['r', 'strawberry'], 'named, any order, bare');
  eq(read('TOOL: days_between("2026-01-01", "2026-03-01")').args, ['2026-01-01', '2026-03-01'], 'two quoted dates');
  eq(read('TOOL: weekday 2000-01-01').args, ['2000-01-01'], 'no-parens form');
  eq(read('TOOL: multiply(17)').args, ['17', ''], 'a missing argument reads as empty, not a crash');
  // named-args: only used when a named key actually matches a tool argument, else fall back to positional
  eq(read('TOOL: multiply(a=17, b=23)').args, ['17', '23'], 'named keys that match');
  eq(read('TOOL: multiply(x=17, y=23)').args, ['x=17', 'y=23'], 'names that match no argument fall back to positional, keeping the raw text');
  eq(read('TOOL: letter_count(letter=r, extra=9, word=cat)').args, ['r', 'cat'], 'unknown named keys are ignored, known ones placed');
  eq(read('TOOL: multiply(a=17)').args, ['17', ''], 'a named arg given, the other missing, reads empty');
  // quotes: both kinds, and a comma *inside* quotes is not a separator
  eq(read('TOOL: sha256_8("a,b")').args, ['a,b'], 'a comma inside double quotes is kept');
  eq(read("TOOL: sha256_8('a,b')").args, ['a,b'], 'single quotes too');
  eq(read('TOOL: add("1" , "2")').args, ['1', '2'], 'quoted positional args, spaced');
  eq(read("TOOL: letter_count('r', strawberry)").args, ['r', 'strawberry'], 'one quoted, one bare');
  // an UNCLOSED quote is kept as-is, not stripped (pins unquote's need for BOTH ends to match)
  eq(read('TOOL: sha256_8(text="abc)').args, ['"abc'], 'a leading quote with no closing quote stays on the text');
  eq(read("TOOL: sha256_8(text=abc')").args, ["abc'"], 'a trailing quote with no opening quote stays too');
  eq(read('TOOL: sha256_8("abc)').args, ['abc'], 'a positional opening quote is consumed even unclosed (splitTop), leaving abc');
  // a quoted run with a closing quote strips BOTH ends; two separately-quoted args split on the top-level comma only
  eq(read('TOOL: add("1","2")').args, ['1', '2'], 'two quoted args, each stripped, split on the comma between them');
  eq(read('TOOL: add("1, 2", 3)').args, ['1, 2', '3'], 'the comma inside the quotes is not a split; the one outside is');
  eq(read('TOOL: sha256_8("xy")').args, ['xy'], 'a double-quoted run closes on its matching quote, not the first char inside');
  eq(read("TOOL: sha256_8('xy')").args, ['xy'], 'a single-quoted run the same');
  eq(read('TOOL: letter_count("l", "hello")').args, ['l', 'hello'], 'two quoted args each keep their full contents');
  eq(read('ANSWER: 391'), { kind: 'answer', answer: '391' }, 'a direct answer');
  eq(read('TOOL: teleport(me)').kind, 'none', 'an unknown tool is not a call');
  ok(read('teleport(me)').kind === 'none' && read('').kind === 'none' && read(null).kind === 'none' && read(42).kind === 'none', 'no line, empty, null, number: none');
  // a partial argument count never throws, whatever the raw
  for (const raw of ['TOOL: multiply()', 'TOOL: multiply(,)', 'TOOL: multiply(1,2,3,4)']) ok(read(raw).kind === 'call', 'reads as a call: ' + raw);
}
console.log('=== resolve: a checkable task forbids a direct answer ===');
{
  eq(R('TOOL: multiply(17, 23)'), { ok: true, answer: '391', via: 'tool', tool: 'multiply', args: ['17', '23'] }, 'a tool call resolves to the tool answer');
  const direct = R('ANSWER: 391');
  eq([direct.ok, direct.via], [false, 'direct'], '⚑ a direct answer is refused when the task is checkable: reach, do not recall');
  eq(R('ANSWER: 391', { allowDirect: true }), { ok: true, answer: '391', via: 'direct', raw: '391' }, 'direct is allowed only when the caller permits');
  eq(R('I think it is about 400').via, 'none', 'neither a call nor an answer');
  eq(R('TOOL: teleport(me)').via, 'none', 'an unknown tool resolves to none');
}
console.log('=== mark: the estate comparison ===');
{
  ok(mark(R('TOOL: multiply(17, 23)'), '391').right, '391 marks right');
  ok(mark(R('TOOL: larger(9.11, 9.9)'), ' 9.9 ').right, 'spacing folded');
  ok(mark(R('TOOL: weekday(2000-01-01)'), 'Saturday').right, 'case folded');
  ok(!mark(R('TOOL: multiply(17, 22)'), '391').right, 'a wrong reach marks wrong');
  ok(!mark(R('ANSWER: 391'), '391').right, 'a refused resolve marks wrong — no answer, no mark');
  eq(mark(R('TOOL: multiply(17, 23)'), '391'), { right: true, got: '391', expected: '391' }, 'mark reports what it got and wanted');
  eq(mark(R('TOOL: mod(5,0)'), '0').got, null, 'a refused call got nothing');
}
console.log('=== menu: the tools a model is offered ===');
{
  const m = menu();
  ok(m.length === Object.keys(TOOLS).length && m.every((l) => /^[a-z_0-9]+\(.*\) — .+/.test(l)), 'one line per tool, name(args) — help');
  ok(m.some((l) => l.startsWith('sha256_8(text)')), 'the hash tool is on the menu');
  ok(K.read === read && K.resolve === resolve && K.mark === mark && K.menu === menu && K.TOOLS === TOOLS, 'the default export carries the rail');
}
console.log(`\n✓ ALL PASS — ${n} checks`);
