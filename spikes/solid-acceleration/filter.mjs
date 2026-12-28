import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interceptContacts, withoutShortcut } from './contact-control.mjs';
import { measure } from './diagonal.mjs';
const contacts = process.argv.includes('--contacts');
const coplanar = process.argv.includes('--coplanar');
assert(!(coplanar && contacts));
const finish = (contacts || coplanar) && interceptContacts();
const { compileGeometry, exportGLB } = await import('../../src/index.ts');
if (finish) finish();
const sources = ['flange', 'manifold', 'shadows'].map((name) => [
  name,
  readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'),
]);
const references = new Map();
const modes = coplanar
  ? ['coplanar', 'projected']
  : contacts
    ? ['general', 'shared']
    : ['boxes', 'boundary', 'both'];
function benchmark(mode, run) {
  if (mode === 'general' || mode === 'coplanar') return withoutShortcut(mode, run);
  if (mode === 'shared' || mode === 'projected') return run();
  return measure(mode, run);
}
for (const mode of [...modes, ...modes.toReversed()]) {
  for (const [name, source] of sources) {
    benchmark(mode, () => {
      const start = performance.now();
      const result = compileGeometry(source);
      const ms = performance.now() - start;
      assert(result.ok, JSON.stringify(result.diagnostics));
      const bytes = exportGLB(result.geometry);
      if (!references.has(name)) references.set(name, bytes);
      assert.deepEqual(bytes, references.get(name));
      console.log(name, mode, ms.toFixed(1), bytes.length);
    });
  }
}
