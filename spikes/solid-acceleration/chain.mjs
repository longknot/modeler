import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { combineSolids, solidBuffers } from '../../src/geometry/solids/index.ts';
import { measure } from './diagonal.mjs';
import { compact, verify } from './regions.mjs';

const solids = deserialize(readFileSync(join(process.argv[2], 'flange')));
function difference(a, b) {
  const result = combineSolids('difference', a, b);
  assert(result.ok, JSON.stringify(result.diagnostics));
  return result.value;
}
const order = [
  [false, false],
  [false, true],
  [true, false],
  [true, true],
];
for (const [merge, filter] of [...order, ...order.toReversed()]) {
  measure(filter ? 'both' : 'boxes', () => {
    const a = performance.now();
    const drilled = difference(solids.get('BLANK'), solids.get('TOOLS'));
    const b = performance.now();
    const intermediate = merge ? compact(drilled).check() : drilled;
    const c = performance.now();
    const flange = difference(intermediate, solids.get('RECESSES'));
    const d = performance.now();
    const output = solidBuffers(flange);
    const e = performance.now();
    assert(output.ok, JSON.stringify(output.diagnostics));
    verify(intermediate, solids.get('DRILLED'));
    verify(flange, solids.get('FLANGE'));
    console.log(
      merge ? 'merge' : 'original',
      filter ? 'diagonal' : 'boxes',
      intermediate.faces.length,
      flange.faces.length,
      output.value.positions.length / 12,
      ...[b - a, c - b, d - c, e - d, e - a].map(Math.round),
    );
  });
}
