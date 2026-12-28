import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { cases } from '../solid-placements/cases.mjs';

const rows = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
assert.deepEqual(rows.map((r) => r.id).sort(), cases.map((r) => r.id).sort());
const entries = [];
let maxResidual = 0;
for (const {
  id,
  volumes: [a, b],
  results,
} of rows) {
  assert.deepEqual(Object.keys(results).sort(), ['ab', 'ba', 'intersection', 'union']);
  const { intersection: i, union: u, ab, ba } = results;
  maxResidual = Math.max(
    maxResidual,
    Math.abs(i.volume + u.volume - a - b),
    Math.abs(ab.volume + i.volume - a),
    Math.abs(ba.volume + i.volume - b),
  );
  for (const [op, r] of Object.entries(results)) {
    const native = r.native.construction
      ? 'construction'
      : r.native.conversion
        ? 'conversion'
        : 'pass';
    const outcome = r.error ? 'reject' : 'pass';
    const comparable = r.native.shells && !r.error;
    entries.push({
      ...r,
      id: `${id}/${op}`,
      pair: id.split('/')[0],
      op,
      stage: native,
      outcome,
      topology: comparable && !isDeepStrictEqual(r.shells, r.native.shells),
      delta: comparable ? Math.abs(r.native.volume - r.emittedVolume) : undefined,
    });
  }
}
function count(list, key) {
  const counts = {};
  for (const item of list) {
    const k = key(item);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}
const cross = (r) => `${r.stage}/${r.outcome}`;
console.log('Native stage / WASM export', count(entries, cross));
for (const [group, list] of Object.entries(Object.groupBy(entries, (r) => r.pair)))
  console.log(group, count(list, cross));
console.log(
  'Rejections',
  count(
    entries.filter((r) => r.error),
    (r) => r.error,
  ),
);
console.log(
  'Empty WASM',
  count(
    entries.filter((r) => !r.faces),
    (r) => (r.native.shells?.length === 0 ? 'confirmed' : r.stage),
  ),
);
console.log('Normal warnings', entries.filter((r) => r.badNormals).length);
console.log('Max internal volume identity residual', maxResidual);
const comparable = entries.filter((r) => r.delta !== undefined).sort((a, b) => b.delta - a.delta);
console.log(
  'Comparable',
  comparable.length,
  'max absolute volume delta',
  comparable[0].delta,
  comparable[0].id,
);
for (const r of comparable.filter((r) => r.topology))
  console.log(
    'Shell difference',
    r.id,
    r.stage,
    JSON.stringify(r.native.shells),
    JSON.stringify(r.shells),
    r.native.volume,
    r.emittedVolume,
  );
for (const r of entries.filter((r) => r.error && r.stage === 'pass'))
  console.log('Lost', r.id, r.error);
for (const [group, list] of Object.entries(
  Object.groupBy(entries, (r) =>
    ['tiny', 'overlap', 'gap'].includes(r.id.split('/')[1])
      ? '1e-8 placements'
      : 'other placements',
  ),
))
  console.log(group, count(list, cross));
console.log(
  'Matching shell signatures',
  count(
    comparable.filter((r) => !r.topology),
    (r) => r.stage,
  ),
);
