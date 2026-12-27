import { compare, turn } from '../../src/geometry/clipping/rational.ts';
import { cells, planeGraph, triangulate } from '../face-subdivision/subdivide.mjs';
import { addFraction } from '../face-subdivision/sum.mjs';
import { cycle, projection } from '../folded-seam/fold.mjs';
import { centroid, defer } from '../nonconvex-intersection/intersect.mjs';

// planeOf already divides by the GCD. Canonicalize the remaining sign
// for grouping only. The original faces still determine material sides.
export function planeKey(plane) {
  return (plane.find((x) => x !== 0n) < 0n ? plane.map((x) => -x) : plane).join();
}

function area([a, b, c]) {
  const n =
    a.x * (b.y * c.w - c.y * b.w) + b.x * (c.y * a.w - a.y * c.w) + c.x * (a.y * b.w - b.y * a.w);
  return [n < 0n ? -n : n, a.w * b.w * c.w];
}

function covers(face, p) {
  return face.edges.every(([a, b]) => turn(a, b, p) * face.sign >= 0);
}

export const edgeId = (p, q) => [p.join(), q.join()].sort().join('/');

export function overlay(inputs, ids, cuts, events) {
  const { project, lift } = projection(inputs[0].triangles[ids[0].values().next().value]);
  const lines = new Map();
  const sources = [];
  for (const [input, set] of ids.entries())
    for (const triangle of set) {
      const t = inputs[input].triangles[triangle];
      const xy = t.map(project);
      const edges = cycle(xy);
      sources.push({ input, triangle, edges, sign: turn(...xy), area: area(xy), sum: [0n, 1n] });
      for (const [p, q] of [...cycle(t), ...cuts[input][triangle]]) {
        lines.set(edgeId(p, q), [project(p), project(q)]);
      }
    }

  // Propagate arrangement vertices on an original edge to both uses,
  // including neighbouring faces on a different supporting plane.
  const segments = [...lines.values()];
  const initial = planeGraph(segments);
  for (const { input, triangle, edges } of sources) {
    for (const p of initial.points) {
      if (edges.some(([a, b]) => turn(a, b, p) === 0 && compare(a, p) * compare(b, p) < 0))
        events[input].push([triangle, lift(p)]);
    }
  }
  function resolve(plans, emit, allowed, stats) {
    const extra = new Map();
    for (const { input, triangle } of sources) {
      for (const p of plans[input].get(triangle) ?? []) extra.set(p.join(), project(p));
    }
    for (const p of initial.points) extra.delete(lift(p).join());
    const { points, edges } = extra.size ? planeGraph(segments, [...extra.values()]) : initial;
    const xyz = points.map(lift);
    const contacts = new Set();
    for (const rings of cells(points, edges)) {
      const { triangles } = triangulate(points, rings, defer);
      const sample = project(centroid(triangles[0].map((i) => xyz[i])));
      const owners = sources.filter((f) => covers(f, sample));
      if (!owners.length) continue;
      if (owners.length > 2 || (owners.length === 2 && owners[0].input === owners[1].input))
        throw Error('overlapping faces in one operand');
      const [owner, second] = owners;
      if (second) {
        stats.sharedCells++;
        if (second.sign !== owner.sign) stats.opposedCells++;
      }
      stats.cells++;
      for (const ring of rings)
        for (const [a, b] of cycle(ring)) {
          const key = edgeId(xyz[a], xyz[b]);
          contacts.add(key);
          if (second) allowed.add(key);
        }
      for (const tri of triangles) {
        const xy = tri.map((i) => points[i]);
        const size = area(xy);
        for (const f of owners) {
          if (!xy.every((p) => covers(f, p))) throw Error('fragment escaped source');
          f.sum = addFraction(f.sum, size);
        }
        // One owner emits the shared region. A wins attribute ties.
        const piece = tri.map((i) => xyz[i]);
        if (owner.sign < 0) piece.reverse();
        const relation = second ? (second.sign === owner.sign ? 'same' : 'opposite') : undefined;
        emit(owner.input, owner.triangle, piece, relation);
      }
    }
    for (const { a, b } of edges)
      if (!contacts.has(edgeId(xyz[a], xyz[b]))) throw Error('uncovered plane edge');
    for (const f of sources) {
      if (f.sum[0] * f.area[1] !== f.area[0] * f.sum[1]) throw Error('incomplete source coverage');
    }
  }
  return resolve;
}
