import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileGeometry, exportGLB } from '../../src/index.ts';
import { measure } from './diagonal.mjs';
const sources = ['flange', 'manifold', 'shadows'].map((name) => [
  name,
  readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'),
]);
const references = new Map();
const modes = ['boxes', 'boundary', 'both'];
for (const mode of [...modes, ...modes.toReversed()]) {
  for (const [name, source] of sources) {
    measure(mode, () => {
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
