import { sign } from '../../src/geometry/clipping/rational.ts';
import { cross, cycle, dot, normal, offset } from '../folded-seam/fold.mjs';
import { centroid, contactInterval } from '../nonconvex-intersection/intersect.mjs';
import { selectSide } from './occupancy.mjs';
import { edgeId, planeKey } from './plane.mjs';

function side(n, a, b, p) {
  return dot(n, cross(offset(b, a), offset(p, a)));
}
function covers(t, p) {
  const n = normal(...t);
  return !dot(n, offset(p, t[0])) && cycle(t).every(([a, b]) => side(n, a, b, p) >= 0n);
}
// Coplanar convex interiors overlap iff no edge separates them.
// Lower-dimensional contacts also occur on incident nonparallel faces.
function overlapsArea(t, u) {
  const n = normal(...t);
  return cycle(t).every(([a, b]) => u.some((p) => side(n, a, b, p) > 0n));
}

// Cross-section normal to an open segment. Each operand has an entering
// and an exiting ray. A segment through a face interior contributes both.
function sectors(inputs, { line: [p, q], ids }) {
  const axis = offset(q, p);
  const rays = [];
  for (const [input, set] of ids.entries()) {
    for (const id of set) {
      const t = inputs[input].triangles[id];
      const n = inputs[input].planes[id];
      const signs = new Set(t.map((v) => sign(side(n, p, q, v))));
      for (const s of [-1, 1]) {
        if (!signs.has(s)) continue;
        const dir = s < 0 ? cross(axis, n) : cross(n, axis);
        rays.push({ dir, bit: 1 << input, enter: s < 0 });
      }
    }
  }
  for (const bit of [1, 2])
    for (const enter of [true, false]) {
      if (rays.filter((r) => r.bit === bit && r.enter === enter).length !== 1)
        throw Error('incomplete contact fan');
    }
  const turn = (a, b) => sign(dot(axis, cross(a, b)));
  const ref = rays[0].dir;
  const half = (v) => (turn(ref, v) > 0 || (!turn(ref, v) && dot(ref, v) > 0n) ? 0 : 1);
  rays.sort(({ dir: a }, { dir: b }) => half(a) - half(b) || turn(b, a));
  let mask = 0;
  for (const bit of [1, 2]) if (!rays.find((r) => r.bit === bit).enter) mask |= bit;
  return rays.map(({ bit }) => {
    mask ^= bit;
    return mask;
  });
}

// For a tangency the two rays of each operand are consecutive. At a
// crossing all four sectors have different occupancy masks.
export function classifyContacts(inputs, candidates) {
  const keys = inputs.map((m) => m.planes.map(planeKey));
  const [a, b] = inputs;
  const planes = [];
  const patches = inputs.map((m) => m.faces.map(() => []));
  const segments = new Map();
  const singletons = new Map();
  for (const [i, j] of candidates) {
    const t = a.triangles[i];
    const u = b.triangles[j];
    if (keys[0][i] === keys[1][j]) {
      if (overlapsArea(t, u) && overlapsArea(u, t)) {
        planes.push([i, j, keys[0][i]]);
        patches[0][i].push(u);
        patches[1][j].push(t);
      }
      continue;
    }
    const hit = contactInterval(t, u, a.planes[i], b.planes[j]);
    if (!hit) continue;
    if (hit.length === 1) {
      singletons.set(hit[0].join(), hit[0]);
      continue;
    }
    const key = edgeId(...hit);
    if (!segments.has(key)) segments.set(key, { line: hit, ids: [new Set(), new Set()] });
    const { ids } = segments.get(key);
    ids[0].add(i);
    ids[1].add(j);
  }
  const cuts = [];
  const edge = [];
  const fans = [];
  for (const hit of segments.values()) {
    const { line, ids } = hit;
    for (const p of line) singletons.delete(p.join());
    const middle = line[0].map((x, i) => x + line[1][i]);
    // A coincident ray belongs to a shared patch. Its planar graph
    // handles the ownership decision, including opposite normals.
    const shared = ids.some((set, k) =>
      [...set].some((id) => patches[k][id].some((t) => covers(t, middle))),
    );
    if (!shared) {
      const masks = sectors(inputs, hit);
      fans.push(cycle(masks));
      if (new Set(masks).size < 4) {
        edge.push(line);
        continue;
      }
    }
    cuts.push(hit);
  }
  const point = [...singletons.values()].filter(
    (p) => !planes.some(([i, j]) => covers(a.triangles[i], p) && covers(b.triangles[j], p)),
  );

  function validate(op, fragments) {
    for (const fan of fans) {
      if (fan.filter((pair) => selectSide(op, pair)).length > 2)
        throw Error('non-manifold edge contact');
    }
    for (const p of point) {
      let used = 0;
      for (const f of fragments) {
        if (selectSide(op, f.occupancy) && covers(f.points, p)) used |= 1 << f.input;
      }
      if (used === 3) throw Error('non-manifold point contact');
    }
  }

  // A discarded contact may run through the usual centroid. Choose an
  // exact interior point off every contact. A line intersects the
  // barycentric parabola (1,k,k²) in at most two points.
  function sample(t) {
    const blocked = (p) =>
      point.some((q) => !offset(p, q).some(Boolean)) ||
      edge.some(
        ([a, b]) => !normal(a, b, p).some(Boolean) && dot(offset(p, a), offset(p, b)) <= 0n,
      );
    const c = centroid(t);
    if (!blocked(c)) return c;
    const [u, v, w] = t;
    for (let i = 1; i <= 2 * edge.length + point.length + 1; i++) {
      const k = BigInt(i);
      const p = u.map((x, j) => x + k * v[j] + k * k * w[j]);
      if (!blocked(p)) return p;
    }
    throw Error('no interior sample');
  }
  return { planes, cuts, contacts: { point, edge }, validate, sample };
}
