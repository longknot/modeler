// Control for triangulation layout. The same 48-sided blank has the
// same number of faces. Neither Boolean result is simplified.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { combineSolids, solidBuffers } from '../../src/geometry/solids/index.ts';
import { compact, verify } from './regions.mjs';

const dir = process.argv[2];
const solids = deserialize(readFileSync(join(dir, 'flange')));
const blank = solids.get('BLANK');
const changed = compact(blank).check();
verify(blank, changed);
assert.equal(changed.faces.length, blank.faces.length);
function valence(s) {
  const n = s.vertices.map(() => 0);
  for (const id of s.faces.flat()) n[id]++;
  return Math.max(...n);
}
console.log('before', ...[blank, solids.get('DRILLED'), solids.get('FLANGE')].map(valence));
const start = performance.now();
const first = combineSolids('difference', changed, solids.get('TOOLS'));
assert(first.ok, JSON.stringify(first.diagnostics));
const mid = performance.now();
const last = combineSolids('difference', first.value, solids.get('RECESSES'));
assert(last.ok, JSON.stringify(last.diagnostics));
const end = performance.now();
const result = solidBuffers(last.value);
const finish = performance.now();
assert(result.ok, JSON.stringify(result.diagnostics));
verify(first.value, solids.get('DRILLED'));
verify(last.value, solids.get('FLANGE'));
console.log('after', ...[changed, first.value, last.value].map(valence));
console.log(
  'faces',
  changed.faces.length,
  first.value.faces.length,
  last.value.faces.length,
  result.value.positions.length / 12,
);
console.log('ms', ...[mid - start, end - mid, finish - end, finish - start].map(Math.round));
writeFileSync(
  join(dir, 'blank'),
  serialize(
    new Map([
      ['BLANK', changed],
      ['DRILLED', first.value],
      ['FLANGE', last.value],
    ]),
  ),
);
