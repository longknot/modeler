// Explain contraction rejections in run.mjs output. This diagnostic never
// emits geometry or bypasses any library validation.
import { readFileSync } from 'node:fs';
import { cartesian, edges } from '../../src/geometry/solids/exact.ts';
import { combine, solid } from '../coplanar/library.mjs';
import { cases, source } from './cases.mjs';

function inspect(s) {
  const keys = s.vertices.map((v) => cartesian(v).map(Math.fround).join());
  const neighbours = keys.map(() => new Set());
  const incidence = new Map();
  for (const t of s.faces) {
    const rounded = t.map((i) => keys[i]);
    if (new Set(rounded).size === 3) {
      // A face with three distinct positions survives every legal order.
      for (const edge of edges(rounded)) {
        const key = edge.sort().join('/');
        incidence.set(key, (incidence.get(key) ?? 0) + 1);
      }
    } else {
      for (const [a, b] of edges(t)) {
        if (keys[a] !== keys[b]) continue;
        neighbours[a].add(b);
        neighbours[b].add(a);
      }
    }
  }
  let disconnected = 0;
  for (const group of Object.values(Object.groupBy(keys.keys(), (i) => keys[i]))) {
    if (group.length < 2) continue;
    const seen = new Set([group[0]]);
    for (const i of seen) for (const j of neighbours[i]) seen.add(j);
    if (seen.size !== group.length) disconnected++;
  }
  const crowded = [...incidence.values()].filter((n) => n > 2);
  return {
    disconnected,
    overfullEdges: crowded.length,
    maxIncidence: Math.max(0, ...incidence.values()),
  };
}

for (const line of readFileSync(0, 'utf8').trim().split('\n')) {
  const { id, results } = JSON.parse(line);
  const rejected = Object.entries(results ?? {}).filter(
    ([, r]) =>
      r.conversion &&
      r.retry === 'none' &&
      ['Float32 edge link changed', 'Unsafe Float32 vertex collapse'].includes(
        r.conversion.message,
      ),
  );
  if (!rejected.length) continue;
  const { a, b, pose } = cases.find((c) => c.id === id);
  const x = solid(source(a));
  const y = solid(source(b, pose));
  for (const [op] of rejected) {
    const kind = { intersection: 'intersect', union: 'union', ab: 'difference', ba: 'difference' }[
      op
    ];
    const s = op === 'ba' ? combine(kind, y, x) : combine(kind, x, y);
    console.log(JSON.stringify({ id, op, ...inspect(s) }));
  }
}
