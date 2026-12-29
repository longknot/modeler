import { add, cross, distance, dot, mix, mul, norm, sub, unit } from './vectors.mjs';
const eps = 2e-7;
const weld = 1.5e-6;
const dimensions = [0, 1, 2];
function bounds(items) {
  const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const max = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const item of items)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], item.min[k]);
      max[k] = Math.max(max[k], item.max[k]);
    }
  return { min, max };
}
function tree(faces) {
  const box = bounds(faces);
  if (faces.length <= 8) return { ...box, faces };
  const size = sub(box.max, box.min);
  const k = size.indexOf(Math.max(...size));
  faces.sort((a, b) => a.min[k] + a.max[k] - b.min[k] - b.max[k]);
  const m = faces.length >> 1;
  return { ...box, left: tree(faces.slice(0, m)), right: tree(faces.slice(m)) };
}
function overlap(a, b) {
  for (let k = 0; k < 3; k++)
    if (a.max[k] + eps < b.min[k] || b.max[k] + eps < a.min[k]) return false;
  return true;
}
export function mesh({ positions, normals }) {
  const faces = [];
  for (let i = 0; i < positions.length; i += 12) {
    const p = dimensions.map((j) => Array.from(positions.subarray(i + 4 * j, i + 4 * j + 3)));
    const n = dimensions.map((j) =>
      Array.from(normals.subarray(i * 0.75 + 3 * j, i * 0.75 + 3 * j + 3)),
    );
    const normal = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    if (norm(normal) < 1e-11) continue;
    const min = dimensions.map((k) => Math.min(p[0][k], p[1][k], p[2][k]));
    const max = dimensions.map((k) => Math.max(p[0][k], p[1][k], p[2][k]));
    faces.push({ min, max, p, n, normal: unit(normal) });
  }
  return { ...bounds(faces), faces, tree: tree([...faces]) };
}
function distances(a, b) {
  const d = a.p.map((p) => dot(sub(p, b.p[0]), b.normal));
  if (Math.min(...d) > eps || Math.max(...d) < -eps) return null;
  return d.map((x) => (Math.abs(x) < eps ? 0 : x));
}
// Coplanar triangles need a separate region operation. Only report an
// ambiguity if their interiors actually overlap, using in-plane edge axes.
function commonPatch(a, b) {
  for (const f of [a, b])
    for (const i of dimensions) {
      const axis = unit(cross(f.normal, sub(f.p[(i + 1) % 3], f.p[i])));
      const x = a.p.map((p) => dot(p, axis));
      const y = b.p.map((p) => dot(p, axis));
      if (Math.max(...x) <= Math.min(...y) + eps || Math.max(...y) <= Math.min(...x) + eps)
        return false;
    }
  return true;
}
function interval(face, d, axis) {
  const points = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (d[i] === 0) points.push({ p: face.p[i], n: face.n[i] });
    if (d[i] * d[j] < 0) {
      const t = d[i] / (d[i] - d[j]);
      points.push({ p: mix(face.p[i], face.p[j], t), n: mix(face.n[i], face.n[j], t) });
    }
  }
  for (const v of points) v.t = dot(v.p, axis);
  points.sort((p, q) => p.t - q.t);
  return [points[0], points.at(-1)];
}
function point(a, b, t) {
  const [p, q] = a;
  const [u, v] = b;
  const s = q.t - p.t > eps ? (t - p.t) / (q.t - p.t) : 0;
  const r = v.t - u.t > eps ? (t - u.t) / (v.t - u.t) : 0;
  return { p: mix(p.p, q.p, s), a: unit(mix(p.n, q.n, s)), b: unit(mix(u.n, v.n, r)) };
}
function pair(a, b, out) {
  const da = distances(a, b);
  if (!da) return;
  const db = distances(b, a);
  if (!db) return;
  if (da.every((x) => x === 0) || db.every((x) => x === 0)) {
    if (commonPatch(a, b)) out.patches++;
    return;
  }
  const axis = cross(a.normal, b.normal);
  if (norm(axis) < 1e-9) return;
  const direction = unit(axis);
  const x = interval(a, da, direction);
  const y = interval(b, db, direction);
  const lo = Math.max(x[0].t, y[0].t);
  const hi = Math.min(x[1].t, y[1].t);
  if (hi < lo - eps) return;
  if (hi - lo < weld) {
    out.contacts.push(point(x, y, lo).p);
    return;
  }
  out.edges.push([point(x, y, lo), point(x, y, hi)]);
}
function visit(a, b, out) {
  if (!overlap(a, b)) return;
  if (a.faces && b.faces) {
    for (const x of a.faces)
      for (const y of b.faces)
        if (overlap(x, y)) {
          out.tests++;
          pair(x, y, out);
        }
  } else if (!a.faces && (b.faces || norm(sub(a.max, a.min)) > norm(sub(b.max, b.min)))) {
    visit(a.left, b, out);
    visit(a.right, b, out);
  } else {
    visit(a, b.left, out);
    visit(a, b.right, out);
  }
}
function compare(a, b) {
  for (const k of dimensions) {
    const delta = a.p[k] - b.p[k];
    if (Math.abs(delta) > weld) return delta;
  }
  return 0;
}
function graph(out) {
  const grid = new Map();
  const vertices = [];
  function vertex(p) {
    const [x, y, z] = p.map((v) => Math.floor(v / weld));
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (let k = z - 1; k <= z + 1; k++) {
          const cell = grid.get([i, j, k].join());
          const found = cell?.find((v) => distance(v.p, p) <= weld);
          if (found) return found;
        }
    const key = [x, y, z].join();
    if (!grid.has(key)) grid.set(key, []);
    const v = { p, links: new Set(), a: [0, 0, 0], b: [0, 0, 0] };
    grid.get(key).push(v);
    vertices.push(v);
    return v;
  }
  for (const [a, b] of out.edges) {
    const u = vertex(a.p);
    const v = vertex(b.p);
    if (u === v) continue;
    u.links.add(v);
    v.links.add(u);
    for (const [node, hit] of [
      [u, a],
      [v, b],
    ]) {
      node.a = add(node.a, hit.a);
      node.b = add(node.b, hit.b);
    }
  }
  for (const p of out.contacts) vertex(p);
  const contacts = vertices.filter((v) => !v.links.size).map((v) => v.p);
  const branches = vertices.filter((v) => v.links.size > 2).map((v) => v.p);
  const curves = [];
  function walk(start, second) {
    let current = start;
    let next = second;
    const points = [start];
    while (next) {
      current.links.delete(next);
      next.links.delete(current);
      current = next;
      if (current === start) break;
      points.push(current);
      next = current.degree === 2 ? current.links.values().next().value : null;
    }
    const closed = current === start;
    if (closed && points.length < 3) return;
    // Give every closed curve a deterministic seam. Orient it by normal order.
    if (closed) {
      let first = 0;
      for (let i = 1; i < points.length; i++) if (compare(points[i], points[first]) < 0) first = i;
      points.push(...points.splice(0, first));
    }
    let score = 0;
    let length = 0;
    let center = [0, 0, 0];
    const count = points.length - (closed ? 0 : 1);
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const d = sub(b.p, a.p);
      score += dot(d, cross(a.a, a.b));
      length += norm(d);
      center = add(center, mul(add(a.p, b.p), norm(d) * 0.5));
    }
    if (score < 0) {
      points.reverse();
      if (closed) points.unshift(points.pop());
    }
    curves.push({
      closed,
      length,
      center: mul(center, 1 / length),
      points: points.map(({ p, a, b }) => ({ p, a, b })),
    });
  }
  for (const v of vertices) {
    v.degree = v.links.size;
    v.a = unit(v.a);
    v.b = unit(v.b);
  }
  vertices.sort(compare);
  // Stop at junctions. Never guess which pair of branches continues a path.
  for (const v of vertices)
    if (v.degree !== 2) while (v.links.size) walk(v, v.links.values().next().value);
  for (const v of vertices) if (v.links.size) walk(v, v.links.values().next().value);
  curves.sort((a, b) =>
    Math.abs(a.length - b.length) > weld
      ? b.length - a.length
      : compare({ p: a.center }, { p: b.center }),
  );
  return { curves, branches, contacts };
}
export function intersect(a, b) {
  const result = { edges: [], contacts: [], patches: 0, tests: 0 };
  visit(a.tree, b.tree, result);
  const { patches, tests } = result;
  if (patches) return { curves: [], branches: [], contacts: [], patches, tests };
  return { ...graph(result), patches, tests };
}
