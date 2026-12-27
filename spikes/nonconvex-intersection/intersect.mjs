import { binary64, turn } from '../../src/geometry/clipping/rational.ts';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { expandGeometry } from '../../src/geometry/intermediate.ts';
import { fragmentWinding, planEdgeSplits } from '../../src/geometry/solids/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { auditExact } from '../face-subdivision/audit.mjs';
import { subdivideExact } from '../face-subdivision/subdivide.mjs';
import { addFraction as add } from '../face-subdivision/sum.mjs';
import {
  cartesian,
  cross,
  cycle,
  dot,
  gcd,
  key,
  normal,
  offset,
  point,
  projection,
} from '../folded-seam/fold.mjs';
import { expand } from '../mdg-intersection/adapter.mjs';
import { auditBoundary, emit, planeOf } from '../tetra-section/section.mjs';
import { stabilize } from './diagonals.mjs';
import { groupSolids, nesting } from './shells.mjs';
import { pairs, rayCandidates, tree } from './spatial.mjs';

function check(ok, why) {
  if (!ok) throw Error(why);
}
function reduce(p) {
  const d = p.reduce(gcd, 0n) * (p[3] < 0n ? -1n : 1n);
  return p.map((x) => x / d);
}
const distance = (n, p) => dot(n, p) - n[3] * p[3];
function neighbours(faces) {
  const edges = new Map();
  const adjacent = faces.map(() => []);
  for (const [i, t] of faces.entries())
    for (const [a, b] of cycle(t)) {
      const id = key(a, b);
      if (!edges.has(id)) edges.set(id, []);
      edges.get(id).push([i, a]);
    }
  for (const uses of edges.values()) {
    check(uses.length === 2, 'open or non-manifold edge');
    const [[i, a], [j, b]] = uses;
    adjacent[i].push([j, a === b]);
    adjacent[j].push([i, a === b]);
  }
  return adjacent;
}
function groups(faces) {
  const adjacent = neighbours(faces);
  const reverse = new Map();
  const parts = [];
  for (const start of faces.keys()) {
    if (reverse.has(start)) continue;
    const ids = new Set([start]);
    reverse.set(start, false);
    for (const i of ids)
      for (const [j, flip] of adjacent[i]) {
        const sign = reverse.get(i) !== flip;
        if (reverse.has(j)) check(reverse.get(j) === sign, 'non-orientable surface');
        else {
          reverse.set(j, sign);
          ids.add(j);
        }
      }
    parts.push([...ids]);
  }
  return { parts, reverse };
}

// Winding cannot be inferred by testing a concave shell against its own
// planes. Propagate it across edges, then orient by nesting depth.
export function operand(source) {
  const r = buildIntermediateGeometry(stream(source));
  check(r.ok, JSON.stringify(r.diagnostics));
  const m = r.mesh;
  check(
    m.bones.every((b) => b === 0),
    'expected static geometry',
  );
  const vertices = m.positions.map(point);
  const original = Array.from({ length: m.indices.length / 3 }, (_, i) =>
    m.indices.slice(i * 3, i * 3 + 3),
  );
  return { ...orient(vertices, original), original, buffers: expandGeometry(m) };
}

function prepared(vertices, faces, parts) {
  const triangles = faces.map((t) => t.map((i) => vertices[i]));
  const planes = triangles.map((t) => planeOf(...t));
  const volume = parts.reduce((s, p) => add(s, p.volume), [0n, 1n]);
  const solids = groupSolids(parts);
  const topology = parts.length === 1 ? { genus: parts[0].genus, euler: parts[0].euler } : {};
  return { vertices, faces, triangles, planes, volume, parts, solids, ...topology };
}

export function orient(vertices, original) {
  check(original.length > 0, 'empty operand');
  const { parts, reverse } = groups(original);
  const faces = original.map((t, i) => (reverse.get(i) ? t.slice().reverse() : t.slice()));
  return prepared(vertices, faces, components(vertices, faces, parts, true));
}

// Keep exact coordinates through a chain. Expanded attributes follow the
// selected face and corner order, even after a cut reversed the winding.
export function asOperand(result) {
  const { vertices, faces, parts } = result;
  return {
    ...prepared(vertices, faces, parts),
    original: faces,
    buffers: faces.length ? output(result) : null,
  };
}

function section(tri, plane) {
  const hits = [];
  for (const [a, b] of cycle(tri)) {
    const u = distance(plane, a);
    const v = distance(plane, b);
    if (!u) hits.push(a);
    if (u * v < 0n) hits.push(reduce(a.map((x, k) => u * b[k] - v * x)));
  }
  return hits;
}
function compare(p, q, axis) {
  const d = p[axis] * q[3] - q[axis] * p[3];
  return d < 0n ? -1 : d ? 1 : 0;
}
// Section each triangle by the other's plane. Their common interval
// is ordered along any nonconstant coordinate of the intersection line.
export function crossing(a, b, na = planeOf(...a), nb = planeOf(...b)) {
  const hit = contactInterval(a, b, na, nb);
  return hit?.length === 2 ? hit : null;
}

// Keep singleton intersections for the contact experiment only.
export function contactInterval(a, b, na, nb) {
  const p = section(a, nb);
  check(p.length !== 3, 'coplanar candidate');
  if (!p.length) return null;
  const q = section(b, na);
  if (!q.length) return null;
  const axis = cross(na, nb).findIndex(Boolean);
  check(axis >= 0, 'parallel planes');
  const cmp = (i, j) => compare(i, j, axis);
  p.sort(cmp);
  q.sort(cmp);
  const first = cmp(p[0], q[0]) > 0 ? p[0] : q[0];
  const last = cmp(p.at(-1), q.at(-1)) < 0 ? p.at(-1) : q.at(-1);
  const order = cmp(first, last);
  return order < 0 ? [first, last] : order === 0 ? [first] : null;
}

export function centroid([a, b, c]) {
  const w = a[3] * b[3] * c[3];
  return reduce(
    [0, 1, 2]
      .map((k) => a[k] * b[3] * c[3] + b[k] * a[3] * c[3] + c[k] * a[3] * b[3])
      .concat(3n * w),
  );
}

// Classify an interior sample of a fragment. A ray hitting a shared edge
// or vertex is ambiguous. Retry deterministically instead of nudging it.
export function inside(p, mesh, index, stats) {
  direction: for (let k = 0n; k < 64n; k++) {
    const ray = [1n, k, k * k];
    let hits = 0;
    const ids = index ? rayCandidates(index, p, ray) : mesh.planes.keys();
    if (stats) {
      stats.rays++;
      stats.allRayTriangles += mesh.planes.length;
    }
    for (const i of ids) {
      if (stats) stats.rayTests++;
      const n = mesh.planes[i];
      const d = distance(n, p);
      const s = dot(n, ray);
      if (!s) {
        if (!d) continue direction;
        continue;
      }
      if (d * s > 0n) continue;
      // A transient ray hit is used only in sign tests. Give it a positive
      // denominator without computing a common divisor for every plane.
      const scale = s < 0n ? -s : s;
      const step = s < 0n ? d : -d;
      const q = [
        p[0] * scale + step,
        p[1] * scale + step * k,
        p[2] * scale + step * k * k,
        p[3] * scale,
      ];
      const signs = cycle(mesh.triangles[i]).map(([a, b]) =>
        dot(n, cross(offset(b, a), offset(q, a))),
      );
      if (signs.some((x) => x < 0n)) continue;
      check(d !== 0n, 'sample on boundary');
      if (signs.some((x) => !x)) continue direction;
      hits++;
    }
    return hits % 2 === 1;
  }
  throw Error('ray retries exhausted');
}

// Long intersection loops often contain a near-straight run from the
// original quad diagonals. Defer these vertices only for ear selection.
// Restore every ID and audit all resulting triangles in exact arithmetic.
export function defer(a, b, c) {
  const [x, y] = binary64(a);
  const [u, v] = binary64(b);
  const [s, t] = binary64(c);
  const dx = s - x;
  const dy = t - y;
  return (
    (u - x) * (u - s) + (v - y) * (v - t) < 0 &&
    Math.abs(dx * (v - y) - dy * (u - x)) < 1e-10 * (dx * dx + dy * dy)
  );
}

export function split(tri, cuts, rim, indexed, stats) {
  if (!cuts.length && !rim.length) return [tri];
  const { project, lift } = projection(tri);
  const xy = tri.map(project);
  const lines = cuts.map((pair) => pair.map(project));
  const pieces = subdivideExact(xy, lines, defer, rim.map(project));
  const lifted = pieces.points.map(lift);
  for (const cell of pieces.faces) stats.flips += stabilize(lifted, cell.triangles);
  auditExact(xy, lines, pieces, { indexed: indexed && lines.length > 1 });
  const flip = turn(...xy) < 0;
  return pieces.triangles.map((t) => {
    const out = t.map((i) => lifted[i]);
    return flip ? out.reverse() : out;
  });
}

function bounds(points) {
  const xyz = points.map(cartesian);
  return [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => f(...xyz.map((p) => p[k]))));
}
function overlaps([lo, hi], [min, max]) {
  return lo.every((x, k) => x <= max[k] && min[k] <= hi[k]);
}

function loops(seams, allowJunctions) {
  const map = new Map();
  for (const [u, v] of seams)
    for (const [a, b] of [
      [u, v],
      [v, u],
    ]) {
      if (!map.has(a)) map.set(a, []);
      map.get(a).push(b);
    }
  const seen = new Set();
  let count = 0;
  for (const start of map.keys()) {
    if (seen.has(start)) continue;
    count++;
    const ids = new Set([start]);
    for (const id of ids) {
      const next = map.get(id);
      check(
        next.length === 2 || (allowJunctions && next.length % 2 === 0),
        'open or branching seam',
      );
      for (const j of next) ids.add(j);
      seen.add(id);
    }
  }
  // Independent cycles in the seam graph. The vertex links of the full
  // surface, audited separately, determine whether the solid is valid.
  return seams.length - map.size + count;
}

export function* exhaustive(a, b) {
  const boxes = [a, b].map((m) => m.triangles.map(bounds));
  for (const i of a.triangles.keys())
    for (const j of b.triangles.keys()) if (overlaps(boxes[0][i], boxes[1][j])) yield [i, j];
}

export function auditComponents(vertices, faces) {
  return components(vertices, faces, groups(faces).parts, false);
}

function components(vertices, faces, groupsByEdge, normalize) {
  const claimed = new Set();
  const ordered = groupsByEdge
    .map((indices) => {
      const skin = indices.map((i) => faces[i]);
      const ids = [...new Set(skin.flat())];
      for (const i of ids) {
        check(!claimed.has(i), 'components share a vertex');
        claimed.add(i);
      }
      return { skin, bounds: bounds(ids.map((i) => vertices[i])) };
    })
    .sort((l, r) => l.bounds[0][0] - r.bounds[0][0]);
  const hierarchy = nesting(
    vertices,
    ordered.map((p) => p.skin),
    inside,
  );
  return ordered.map(({ skin, bounds }, i) => {
    const { depth, parent } = hierarchy[i];
    // Repair arbitrary input winding only. A computed Boolean boundary
    // must already have the correct sign or selection has failed.
    if (normalize) {
      let sum = [0n, 1n];
      for (const t of skin) {
        const [a, b, c] = t.map((id) => vertices[id]);
        sum = add(sum, [dot(a, cross(b, c)), a[3] * b[3] * c[3]]);
      }
      if (sum[0] < 0n !== (depth % 2 === 1)) for (const t of skin) t.reverse();
    }
    const { volume, genus, euler } = auditBoundary(vertices, skin, depth);
    return { skin, cap: [], bounds, volume, genus, euler, depth, parent };
  });
}

export function intersect(a, b, options) {
  return partition(a, b, options).select('intersect');
}

// Split and classify once, retaining source triangle IDs for every operation.
export function partition(a, b, { indexed = true, stats = {}, indexAudit = indexed } = {}) {
  const inputs = [a, b];
  const useIndex = indexed && a.faces.length && b.faces.length;
  const trees = useIndex ? inputs.map((m) => tree(m.triangles)) : [];
  Object.assign(stats, { flips: 0, rays: 0, rayTests: 0, allRayTriangles: 0 });
  const candidates = useIndex ? pairs(trees[0], trees[1], stats) : exhaustive(a, b);
  const cuts = inputs.map((m) => m.faces.map(() => []));
  const segments = [];
  for (const [i, j] of candidates) {
    const hit = crossing(a.triangles[i], b.triangles[j], a.planes[i], b.planes[j]);
    if (!hit) continue;
    cuts[0][i].push(hit);
    cuts[1][j].push(hit);
    segments.push(hit);
  }
  const fragments = [];
  for (const [input, m] of inputs.entries()) {
    const events = [];
    for (const [id, lines] of cuts[input].entries())
      for (const line of lines) for (const p of line) events.push([id, p]);
    const plan = planEdgeSplits(m.vertices, m.faces, events);
    if (!plan.ok) throw Error(plan.diagnostics[0].message);
    for (const [triangle, t] of m.triangles.entries()) {
      const rim = plan.byFace.get(triangle) ?? [];
      for (const points of split(t, cuts[input][triangle], rim, indexAudit, stats)) {
        const within = inside(centroid(points), inputs[1 - input], trees[1 - input], stats);
        fragments.push({ input, triangle, points, within });
      }
    }
  }
  return { select: (op) => assemble(op, inputs, segments, fragments) };
}

function assemble(op, inputs, segments, fragments) {
  check(['intersect', 'union', 'difference'].includes(op), 'unknown solid operation');
  return assembleFragments(
    inputs,
    fragments,
    ({ input, within }) => fragmentWinding(op, input, within),
    { segments },
  );
}

// Transverse cuts have a fixed seam set. With coincident faces only
// the transitions surviving this operation belong to the result.
export function assembleFragments(inputs, fragments, select, { segments, validateTransition }) {
  const vertices = [];
  const faces = [];
  const origins = [];
  const discarded = [];
  const ids = new Map();
  function intern(p) {
    const k = p.join();
    if (!ids.has(k)) {
      ids.set(k, vertices.length);
      vertices.push(p);
    }
    return ids.get(k);
  }
  const seams = segments ? segments.map((hit) => hit.map(intern)) : [];
  for (const fragment of fragments) {
    const { input, triangle, points } = fragment;
    const winding = select(fragment);
    if (!winding) {
      discarded.push({ input, triangle, points });
      continue;
    }
    const ids = points.map(intern);
    if (winding < 0) ids.reverse();
    faces.push(ids);
    origins.push(winding < 0 ? { input, triangle, reversed: true } : { input, triangle });
  }
  // Every transition between operands must coincide with one registered cut.
  const boundary = new Set();
  const owners = new Map();
  for (const [i, t] of faces.entries())
    for (const [u, v] of cycle(t)) {
      const id = key(u, v);
      const from = origins[i].input;
      if (owners.has(id) && owners.get(id) !== from) {
        boundary.add(id);
        if (!segments) {
          validateTransition(vertices[u], vertices[v]);
          seams.push([u, v]);
        }
      }
      owners.set(id, from);
    }
  check(
    boundary.size === seams.length && seams.every(([u, v]) => boundary.has(key(u, v))),
    'cut and output seams disagree',
  );
  const count = loops(seams, !segments);
  const parts = auditComponents(vertices, faces);
  const volume = parts.reduce((s, p) => add(s, p.volume), [0n, 1n]);
  const rounded = faces.length ? emit(vertices, parts, volume) : null;
  if (rounded) check(rounded.ok, rounded.issue);
  return {
    vertices,
    faces,
    origins,
    inputs,
    discarded,
    solids: groupSolids(parts),
    parts,
    volume,
    rounded,
    seams,
    loops: count,
  };
}

export function output(result) {
  check(result.faces.length, 'empty mesh');
  const { inputs } = result;
  return expand(
    result,
    inputs.map((m) => m.buffers),
    inputs.map((m) => ({ faces: m.original })),
    inputs,
  );
}
