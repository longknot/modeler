import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparisonControl } from './contact-control.mjs';
import { measure } from './diagonal.mjs';
const control = await comparisonControl('--');
const { compileGeometry, exportGLB } = await import('../../src/index.ts');
control?.ready();
const sources = ['flange', 'manifold', 'shadows'].map((name) => [
  name,
  readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'),
]);
const references = new Map();
const modes = control
  ? (control.modes ?? ['original', 'projected'])
  : ['boxes', 'boundary', 'both'];
function benchmark(mode, run) {
  if (!control) return measure(mode, run);
  return mode === modes[0] ? control.previous(run) : run();
}
const order = process.argv.includes('--reverse') ? modes.toReversed() : modes;
const cycle = [...order, ...order.toReversed()];
const runs = process.argv.includes('--repeat') ? [...order, ...cycle, ...cycle, ...cycle] : cycle;
for (const mode of runs) {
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
