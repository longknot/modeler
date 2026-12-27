import { addFraction as add } from '../face-subdivision/sum.mjs';
import { cross, cycle, dot, normal, offset } from '../folded-seam/fold.mjs';
import { planeOf } from '../tetra-section/section.mjs';
import { enclose, overlaps, pairs, tree } from './spatial.mjs';

// A separating axis must leave a strict gap. The in-plane edge normals
// also handle coplanar triangles. All denominators are positive.
function separated(a, b) {
  function gap(axis) {
    const before = (p, q) => dot(axis, offset(p, q)) < 0n;
    return (
      a.every((p) => b.every((q) => before(p, q))) || b.every((p) => a.every((q) => before(p, q)))
    );
  }
  const n = normal(...a);
  const m = normal(...b);
  if (gap(n) || gap(m)) return true;
  const edges = (t) => cycle(t).map(([p, q]) => offset(q, p));
  const u = edges(a);
  const v = edges(b);
  return (
    u.some((x) => gap(cross(n, x))) ||
    v.some((y) => gap(cross(m, y))) ||
    u.some((x) => v.some((y) => gap(cross(x, y))))
  );
}

// A single point on a connected boundary suffices only after excluding
// contact with the other boundary. Box containment alone fails on a fork.
export function nesting(vertices, skins, inside) {
  if (skins.length === 1) return [{ depth: 0, parent: null }];
  const shells = skins.map((skin) => {
    const triangles = skin.map((t) => t.map((i) => vertices[i]));
    const points = triangles.flat();
    return { triangles, box: enclose(points), sample: points[0], containers: [] };
  });
  function prepare(s) {
    if (s.index) return;
    s.planes = s.triangles.map((t) => planeOf(...t));
    s.index = tree(s.triangles);
  }
  for (const [i, a] of shells.entries()) {
    for (let j = 0; j < i; j++) {
      const b = shells[j];
      if (!overlaps(a.box, b.box)) continue;
      prepare(a);
      prepare(b);
      for (const [u, v] of pairs(a.index, b.index)) {
        if (!separated(a.triangles[u], b.triangles[v])) throw Error('shells touch or intersect');
      }
      if (inside(a.sample, b, b.index)) a.containers.push(j);
      if (inside(b.sample, a, a.index)) b.containers.push(i);
    }
  }
  return shells.map(({ containers }) => {
    const depth = containers.length;
    const parents = containers.filter((i) => shells[i].containers.length === depth - 1);
    if (depth && parents.length !== 1) throw Error('ambiguous shell nesting');
    return { depth, parent: parents[0] ?? null };
  });
}

export function groupSolids(parts) {
  const solids = new Map();
  for (const [i, p] of parts.entries()) {
    if (p.depth % 2 === 0) solids.set(i, { outer: i, cavities: [], volume: p.volume });
  }
  for (const [i, p] of parts.entries()) {
    if (p.depth % 2 === 0) continue;
    const solid = solids.get(p.parent);
    solid.cavities.push(i);
    solid.volume = add(solid.volume, p.volume);
    if (solid.volume[0] <= 0n) throw Error('nonpositive net volume');
  }
  return [...solids.values()];
}
