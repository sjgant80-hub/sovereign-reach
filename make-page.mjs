#!/usr/bin/env node
// make-page.mjs — inject the REAL kernel.mjs into index.html between the markers, so the page's live logic IS
// the gated kernel, verbatim. CI re-runs this and diffs; a page whose logic drifted from the kernel fails.
import { readFileSync, writeFileSync } from 'node:fs';

const kernel = readFileSync(new URL('./kernel.mjs', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')               // the page provides createHash below; strip the import
  .replace(/^export default[\s\S]*?;\s*$/m, '')  // the page uses the functions in-scope, not as a default export
  .replace(/^export /gm, '')
  .replace(/\r\n/g, '\n').trim();

const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const BEGIN = '// ⟦KERNEL-BEGIN⟧ generated from kernel.mjs by make-page.mjs — do not edit here';
const END = '// ⟦KERNEL-END⟧';
const a = page.indexOf(BEGIN), b = page.indexOf(END);
if (a === -1 || b === -1 || b < a) { console.error('markers missing or reversed'); process.exit(1); }
const next = page.slice(0, a + BEGIN.length) + '\n' + kernel + '\n' + page.slice(b);
writeFileSync(new URL('./index.html', import.meta.url), next);
console.log('kernel injected: ' + kernel.length + ' chars');
