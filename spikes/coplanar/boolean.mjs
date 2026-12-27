import { planEdgeSplits } from '../../src/geometry/solids/index.ts';
import { dot, normal, offset } from '../folded-seam/fold.mjs';
import {
  assembleFragments,
  centroid,
  crossing,
  exhaustive,
  inside,
  split,
} from '../nonconvex-intersection/intersect.mjs';
import { pairs, tree } from '../nonconvex-intersection/spatial.mjs';
import { selectSide, sides } from './occupancy.mjs';
import { edgeId, overlay, planeKey } from './plane.mjs';

function onSegment(p, [a, b]) {
  return !normal(a, b, p).some(Boolean) && dot(offset(p, a), offset(p, b)) <= 0n;
}

export function partition(a, b, { indexed = true } = {}) {
  const inputs = [a, b];
  const trees =
    indexed && a.faces.length && b.faces.length ? inputs.map((m) => tree(m.triangles)) : null;
  const candidates = trees ? pairs(...trees) : exhaustive(a, b);
  const keys = inputs.map((m) => m.planes.map(planeKey));
  const groups = new Map();
  const shared = inputs.map(() => new Set());
  const cuts = inputs.map((m) => m.faces.map(() => []));
  const events = [[], []];
  const lines = [];
  const stats = { cells: 0, sharedCells: 0, opposedCells: 0, planes: 0, flips: 0 };
  for (const [i, j] of candidates) {
    const key = keys[0][i];
    if (key === keys[1][j]) {
      if (!groups.has(key)) groups.set(key, [new Set(), new Set()]);
      groups.get(key)[0].add(i);
      groups.get(key)[1].add(j);
      shared[0].add(i);
      shared[1].add(j);
      continue;
    }
    const hit = crossing(a.triangles[i], b.triangles[j], a.planes[i], b.planes[j]);
    if (!hit) continue;
    lines.push(hit);
    cuts[0][i].push(hit);
    cuts[1][j].push(hit);
    for (const p of hit) {
      events[0].push([i, p]);
      events[1].push([j, p]);
    }
  }
  stats.planes = groups.size;
  const patches = [...groups.values()].map((ids) => overlay(inputs, ids, cuts, events));
  const plans = inputs.map((m, i) => {
    const plan = planEdgeSplits(m.vertices, m.faces, events[i]);
    if (!plan.ok) throw Error(plan.diagnostics[0].message);
    return plan.byFace;
  });
  const fragments = [];
  const allowed = new Set();
  function emit(input, triangle, points, relation) {
    const other = 1 - input;
    const occupancy = sides(
      input,
      relation ?? inside(centroid(points), inputs[other], trees?.[other]),
    );
    fragments.push({ input, triangle, points, occupancy });
  }
  for (const patch of patches) patch(plans, emit, allowed, stats);
  for (const [input, m] of inputs.entries()) {
    for (const [triangle, t] of m.triangles.entries()) {
      if (shared[input].has(triangle)) continue;
      const rim = plans[input].get(triangle) ?? [];
      for (const piece of split(t, cuts[input][triangle], rim, indexed, stats))
        emit(input, triangle, piece);
    }
  }
  function validateTransition(p, q) {
    if (allowed.has(edgeId(p, q))) return;
    if (!lines.some((line) => onSegment(p, line) && onSegment(q, line)))
      throw Error('unregistered transition');
  }
  return {
    stats,
    fragments,
    select(op) {
      if (!['union', 'intersect', 'difference', 'xor'].includes(op))
        throw Error('unknown solid operation');
      return assembleFragments(inputs, fragments, (f) => selectSide(op, f.occupancy), {
        validateTransition,
      });
    },
  };
}
