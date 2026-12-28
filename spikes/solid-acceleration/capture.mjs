import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serialize } from 'node:v8';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { combineSolids, prepareSolid } from '../../src/geometry/solids/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';

const dir = process.argv[2];
assert(dir, 'Pass a scratch directory');
for (const fixture of ['flange', 'manifold', 'shadows']) {
  const scene = stream(readFileSync(`test/fixtures/models/solid-${fixture}.mdg`, 'utf8'));
  const solids = new Map();
  for (const entry of scene.solidSources) {
    const raw = buildIntermediateGeometry(entry.stream);
    assert(raw.ok);
    const r = prepareSolid(raw.mesh);
    assert(r.ok);
    solids.set(entry.name, r.value);
  }
  for (const { op, operands, name } of scene.solidOperations) {
    if (op === 'solid') {
      solids.set(name, solids.get(operands[0]));
      continue;
    }
    const start = performance.now();
    const r = combineSolids(op, ...operands.map((k) => solids.get(k)));
    assert(r.ok, JSON.stringify(r.diagnostics));
    solids.set(name, r.value);
    console.log(fixture, name, r.value.faces.length, Math.round(performance.now() - start));
  }
  // Store the exact results, including the lazy volume, outside the timed operations.
  writeFileSync(join(dir, fixture), serialize(solids));
}
