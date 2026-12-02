// house.test.mjs — the page holds to the AI Native house standard and cannot drift from the records.
// Run: node --test house.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import STANDARD from './vendor/house/standard.mjs';
import { check as plain } from './vendor/house/plain.mjs';
import { build } from './build-house.mjs';
import { readProof } from './proof.mjs';

const at = (p) => new URL('./' + p, import.meta.url);
const lf = (p) => readFileSync(at(p), 'utf8').split('\r\n').join('\n');
const html = lf('index.html');
const view = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const P = readProof();

test('the page passes all seven house-standard rules', () => {
  const r = STANDARD.check(html);
  assert.equal(r.pass, true, 'house rules failed:\n  ' + r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join('\n  '));
});

test('a twelve-year-old can read it (the house reading check)', () => {
  const r = plain(html);
  assert.equal(r.pass, true, 'reading check failed:\n  ' + r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join('\n  '));
});

test('index.html is exactly what build-house.mjs builds from runs/ and the code', () => {
  assert.equal(html, build(), 'index.html drifted: run node build-house.mjs');
});

test('the code the page runs is kernel.mjs and saving.mjs, byte for byte', () => {
  const kernel = lf('kernel.mjs').replace(/^import .*$/gm, '').replace(/^export default[\s\S]*?;\s*$/m, '').replace(/^export /gm, '').trim();
  assert.ok(html.includes('// ⟦KERNEL-BEGIN⟧ kernel.mjs, byte for byte (imports and exports removed)\n' + kernel + '\n// ⟦KERNEL-END⟧'), 'the kernel on the page is not kernel.mjs');
  const saving = lf('saving.mjs').split('\n').filter((l) => !l.startsWith('export default ')).map((l) => l.replace(/^export /, '')).join('\n').trim();
  assert.ok(html.includes(saving), 'the sum on the page is not saving.mjs');
});

test('every pass mark is in view with its verdict, and every miss is in red', () => {
  const open = view.replace(/<details\b[\s\S]*?<\/details>/g, '');
  assert.ok(P.bars.length >= 12);
  for (const b of P.bars) {
    const row = open.match(new RegExp(`<div class="srow( red)?"><div class="d">${b.id}</div>[\\s\\S]*?</div></div>`));
    assert.ok(row, `pass mark ${b.id} is not in view`);
    assert.equal(!!row[1], !b.ok, `${b.id} is shown ${row[1] ? 'red' : 'met'}, and the runs say ${b.ok ? 'met' : 'missed'}`);
    assert.ok(row[0].includes(b.ok ? 'tag cy' : 'tag rd'), `${b.id} carries the wrong tag`);
  }
  for (const p of P.sealed) assert.ok(open.includes(`<div class="d">${p.id}</div>`), `what was said in advance (${p.id}) is not in view`);
});

test('the headline claim is used only when the two pass marks it rests on were met', () => {
  const v3 = P.bars.find((b) => b.id === 'V3'), v4 = P.bars.find((b) => b.id === 'V4');
  const earned = !!(v3 && v3.ok && v4 && v4.ok);
  assert.equal(html.includes('The system sets the score.'), earned);
});

test('every receipt links to a run file that is in this repository', () => {
  const files = new Set(readdirSync(at('runs')).map((f) => 'runs/' + f));
  const links = [...html.matchAll(/class="src" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 3);
  for (const l of links) assert.ok(files.has(l), 'a receipt points at a file that is not here: ' + l);
});

test('the page can connect to nothing, and loads nothing from another site', () => {
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /https?:/);
  assert.doesNotMatch(html, /<link[^>]+(stylesheet|preload)/);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ''), /url\(\s*['"]?https?:/);
  assert.doesNotMatch(html, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
  for (const f of ['fraunces/files/fraunces-latin-full-normal.woff2', 'hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2']) {
    assert.ok(html.includes('vendor/fonts/' + f), 'font ' + f);
    assert.ok(readFileSync(at('vendor/fonts/' + f)).length > 1000, 'font file ' + f);
  }
});

test('both credit lines are on the page, in full', () => {
  assert.ok(html.includes('Powered by the Konomi architecture, created by Thomas Frumkin.'));
  assert.ok(html.includes('Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026.'));
});

test('round 3 says how a bare model is marked, and every number can be re-worked from the published replies', () => {
  // the fair mark leads; the strict numbers are shown too, so a reader is not left to find the difference
  assert.match(html, /marked the fair way/);
  assert.match(html, /Marked strictly/);
  // the published replies and the one command that re-derives every count, with no model
  assert.ok(html.includes('replies-revolver3-20261205_20261206_20261207.json'), 'the replies record is named on the page');
  assert.ok(html.includes('node remark.mjs verify'), 'the re-run command is on the page');
  // the curve leads with the fair (more generous to the bare model) raw, and the system still clears every round-3 bar
  for (const id of ['V3', 'V4']) assert.equal(P.bars.find((b) => b.id === id).ok, true, id + ' must still hold on the fair raw');
});

test('the bigger model says where it ran: a Kaggle T4, not the laptop, with the model fingerprint checked first', () => {
  const prov = JSON.parse(lf('runs/bigger-provenance.json'));
  assert.equal(prov.sameModelAsLaptop, true, 'the run only counts if it measured the laptop\'s own model file');
  assert.match(view, /ran on a Kaggle T4 graphics card, not on the laptop, so its times are not the laptop's/);
  assert.ok(view.includes(String(prov.digest).slice(0, 8)), 'the fingerprint is on the page');
  assert.doesNotMatch(view, /All ran locally/, 'the page no longer says every model ran locally');
  for (const p of P.sealed) assert.notEqual(p.state, 'open', `${p.id} is judged now that the bigger model has run`);
});
