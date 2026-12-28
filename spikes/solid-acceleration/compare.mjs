import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { combineSolids, solidBuffers } from '../../src/geometry/solids/index.ts';
import { compact, verify } from './regions.mjs';
const dir = process.argv[2];
const results = new Map();
function reduce(name, solid) {
  const start = performance.now();
  const patch = compact(solid);
  const mid = performance.now();
  const simpler = patch.check();
  const end = performance.now();
  verify(solid, simpler);
  const packed = solidBuffers(simpler);
  assert(packed.ok, JSON.stringify(packed.diagnostics));
  console.log(
    name,
    patch.patches,
    solid.faces.length,
    simpler.faces.length,
    packed.value.positions.length / 12,
    'regroup',
    Math.round(mid - start),
    'audit',
    Math.round(end - mid),
  );
  results.set(name, simpler);
  return simpler;
}
for (const [fixture, target] of [
  ['flange', 'FLANGE'],
  ['manifold', 'MANIFOLD'],
  ['shadows', 'SCULPTURE'],
]) {
  const map = deserialize(readFileSync(join(dir, fixture)));
  reduce(target, map.get(target));
  if (fixture === 'flange') {
    const drilled = reduce('DRILLED', map.get('DRILLED'));
    const start = performance.now();
    const cut = combineSolids('difference', drilled, map.get('RECESSES'));
    const elapsed = performance.now() - start;
    assert(cut.ok, JSON.stringify(cut.diagnostics));
    verify(map.get('FLANGE'), cut.value);
    const packed = solidBuffers(cut.value);
    assert(packed.ok, JSON.stringify(packed.diagnostics));
    console.log(
      'recut',
      Math.round(elapsed),
      cut.value.faces.length,
      packed.value.positions.length / 12,
    );
    results.set('RECUT', cut.value);
  }
  writeFileSync(join(dir, 'compact'), serialize(results));
}
