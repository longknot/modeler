import { planEdgeSplits } from '../../src/geometry/solids/index.ts';
import { dot, normal, offset } from '../folded-seam/fold.mjs';
import {
  assembleFragments,
  exhaustive,
  inside,
  split,
} from '../nonconvex-intersection/intersect.mjs';
import { pairs, tree } from '../nonconvex-intersection/spatial.mjs';
import { classifyContacts } from './contacts.mjs';
import { selectSide, sides } from './occupancy.mjs';
import { edgeId, overlay } from './plane.mjs';

function onSegment(p, [a, b]) {
  return !normal(a, b, p).some(Boolean) && dot(offset(p, a), offset(p, b)) <= 0n;
}

export function partition(a, b, { indexed = true } = {}) {
  const inputs = [a, b];
  const trees =
    indexed && a.faces.length && b.faces.length ? inputs.map((m) => tree(m.triangles)) : null;
  const candidates = trees ? pairs(...trees) : exhaustive(a, b);
  const contactPlan = classifyContacts(inputs, candidates);
  const groups = new Map();
  const shared = inputs.map(() => new Set());
  const cuts = inputs.map((m) => m.faces.map(() => []));
  const events = [[], []];
  const lines = [];
  const stats = { cells: 0, sharedCells: 0, opposedCells: 0, planes: 0, flips: 0 };
  for (const [i, j, key] of contactPlan.planes) {
    if (!groups.has(key)) groups.set(key, [new Set(), new Set()]);
    groups.get(key)[0].add(i);
    groups.get(key)[1].add(j);
    shared[0].add(i);
    shared[1].add(j);
  }
  for (const { line, ids } of contactPlan.cuts) {
    lines.push(line);
    for (const [k, set] of ids.entries())
      for (const id of set) {
        cuts[k][id].push(line);
        for (const p of line) events[k].push([id, p]);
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
      relation ?? inside(contactPlan.sample(points), inputs[other], trees?.[other]),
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
    contacts: contactPlan.contacts,
    fragments,
    select(op) {
      if (!['union', 'intersect', 'difference', 'xor'].includes(op))
        throw Error('unknown solid operation');
      contactPlan.validate(op, fragments);
      return assembleFragments(inputs, fragments, (f) => selectSide(op, f.occupancy), {
        validateTransition,
      });
    },
  };
}
