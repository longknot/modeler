import { sign } from '../../src/geometry/clipping/rational.ts';
import { visitContourPairs } from '../../src/geometry/contour-index.ts';

// Sort exact coordinates once. Equal coordinates get the same integer rank.
// The contour index can then prune closed boxes even if different rational
// values would round to the same double. Points bear their original IDs.
export function auditIndex(points) {
  const ids = [...points.keys()];
  const ranks = points.map(() => []);
  for (const axis of ['x', 'y']) {
    const cmp = (i, j) => sign(points[i][axis] * points[j].w - points[j][axis] * points[i].w);
    ids.sort(cmp);
    let first = 0;
    for (const [k, i] of ids.entries()) {
      if (k && cmp(i, ids[k - 1])) first = k;
      ranks[i].push(first);
    }
  }
  // IDs are now in increasing Y order. Start directly at the first
  // occurrence of the minimum ordinate, retaining boundary contacts.
  function query(vertices) {
    const xs = vertices.map((i) => ranks[i][0]);
    const ys = vertices.map((i) => ranks[i][1]);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const end = Math.max(...ys);
    const hits = [];
    for (let k = Math.min(...ys); k < ids.length; k++) {
      const i = ids[k];
      const [x, y] = ranks[i];
      if (y > end) break;
      if (x >= lo && x <= hi) hits.push(i);
    }
    return hits;
  }
  function pairs(edges, visit) {
    visitContourPairs(
      edges.map(({ i, j }) => ({ a: ranks[i], b: ranks[j] })),
      visit,
    );
  }
  return { query, pairs };
}
