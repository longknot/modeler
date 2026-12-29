import { compoundProfile } from '../../src/geometry/compound-profile.ts';
import { fmt } from './models.mjs';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a) => {
  const len = Math.hypot(...a);
  return a.map((x) => x / (len || 1));
};
const rad = Math.PI / 180;
export function frame(tilt, yaw) {
  const t = (tilt - 90) * rad;
  const a = yaw * rad;
  const u = [Math.cos(a), 0, -Math.sin(a)];
  const v = [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)];
  return { u, v, n: cross(u, v), tilt, yaw };
}
export function lift(f, [x, y], z) {
  return [0, 1, 2].map((i) => x * f.u[i] + y * f.v[i] + z * f.n[i]);
}
// Weld duplicate triangle corners once, including lathe seams and poles.
export function mesh(buf) {
  const lo = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const hi = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (let i = 0; i < buf.length; i += 4)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], buf[i + k]);
      hi[k] = Math.max(hi[k], buf[i + k]);
    }
  const center = lo.map((x, k) => (x + hi[k]) / 2);
  const eps = Math.hypot(...sub(hi, lo)) * 1e-7;
  const points = [];
  const faces = [];
  const ids = new Map();
  let radius = 0;
  function index(i) {
    const p = sub([buf[i], buf[i + 1], buf[i + 2]], center);
    const key = p.map((x) => Math.round(x / eps)).join();
    if (!ids.has(key)) {
      ids.set(key, points.length);
      points.push(p);
      radius = Math.max(radius, Math.hypot(...p));
    }
    return ids.get(key);
  }
  for (let i = 0; i < buf.length; i += 12) {
    const a = index(i);
    const b = index(i + 4);
    const c = index(i + 8);
    if (a !== b && b !== c && c !== a) faces.push([a, b, c]);
  }
  return { points, faces, center, eps, radius };
}
export function project(mesh, f) {
  const xy = mesh.points.map((p) => [dot(p, f.u), dot(p, f.v)]);
  const height = mesh.points.map((p) => dot(p, f.n));
  const min = Math.min(...height);
  const max = Math.max(...height);
  return { xy, height, min, max, mesh, f };
}
const next = (r, i) => r[(i + 1) % r.length];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export const area = (r) =>
  r.reduce((s, p, i) => s + p[0] * next(r, i)[1] - p[1] * next(r, i)[0], 0) / 2;
export const perimeter = (r) => r.reduce((s, p, i) => s + dist(p, next(r, i)), 0);
function contains(r, [x, y]) {
  let inside = false;
  for (let i = 0; i < r.length; i++) {
    const [a, b] = r[i];
    const [c, d] = next(r, i);
    if (b > y !== d > y && a + ((y - b) * (c - a)) / (d - b) > x) inside = !inside;
  }
  return inside;
}
function simplify(r, eps) {
  // Discard redundant diagonal crossings along straight triangulated walls.
  const out = [];
  for (const p of r) {
    if (out.length && dist(p, out.at(-1)) < eps) continue;
    out.push(p);
  }
  if (out.length > 1 && dist(out[0], out.at(-1)) < eps) out.pop();
  if (out.length < 3) throw Error('Feature below weld tolerance');
  const reduced = out.filter(([x, y], i) => {
    const a = out[(i + out.length - 1) % out.length];
    const b = next(out, i);
    return Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) > eps * dist(a, b);
  });
  if (reduced.length < 3) throw Error('Degenerate outline');
  return reduced;
}
function closeLoops(links, eps) {
  const rings = [];
  const visited = new Set();
  for (const start of links.keys()) {
    if (visited.has(start)) continue;
    const ring = [];
    let p = start;
    do {
      if (visited.has(p)) throw Error('Branch at cut');
      visited.add(p);
      ring.push(p);
      const adjacent = links.get(p);
      if (adjacent.size !== 2) throw Error(adjacent.size > 2 ? 'Branch at cut' : 'Open section');
      const [a, b] = adjacent;
      p = a === ring.at(-2) ? b : a;
    } while (p !== start);
    rings.push(simplify(ring, eps));
  }
  // Depth parity gives material on the left even for reversed input triangles.
  for (const ring of rings) {
    const depth = rings.filter((r) => r !== ring && contains(r, ring[0])).length;
    if (area(ring) > 0 !== (depth % 2 === 0)) ring.reverse();
    let first = 0;
    for (let i = 1; i < ring.length; i++) {
      const dx = ring[i][0] - ring[first][0];
      if (dx < -eps || (Math.abs(dx) < eps && ring[i][1] < ring[first][1])) first = i;
    }
    ring.push(...ring.splice(0, first));
  }
  return rings.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
}
export function cut({ xy, height, mesh }, level) {
  const links = new Map();
  const intersections = new Map();
  const onPlane = new Map();
  const d = height.map((z) => (Math.abs(z - level) < mesh.eps ? 0 : z - level));
  const segments = [];
  function link(a, b) {
    if (!links.has(a)) links.set(a, new Set());
    if (!links.has(b)) links.set(b, new Set());
    links.get(a).add(b);
    links.get(b).add(a);
    segments.push([a, b]);
  }
  const edge = (a, b) => Math.min(a, b) * xy.length + Math.max(a, b);
  function hit(a, b) {
    const k = edge(a, b);
    if (!intersections.has(k)) {
      const t = d[a] / (d[a] - d[b]);
      intersections.set(
        k,
        xy[a].map((s, i) => s + t * (xy[b][i] - s)),
      );
    }
    return intersections.get(k);
  }
  const blank = { level, segments, loops: [], caps: [], area: 0, length: 0 };
  try {
    for (const tri of mesh.faces) {
      const [a, b, c] = tri;
      if ((d[a] > 0 && d[b] > 0 && d[c] > 0) || (d[a] < 0 && d[b] < 0 && d[c] < 0)) continue;
      const zeros = tri.filter((i) => d[i] === 0);
      if (zeros.length === 3) throw Error('Plane coincides with a face');
      if (zeros.length === 2) {
        const [u, v] = zeros;
        const k = edge(u, v);
        const sign = Math.sign(d[a] + d[b] + d[c]);
        if (onPlane.has(k)) {
          if (onPlane.get(k) !== sign) link(xy[u], xy[v]);
        } else onPlane.set(k, sign);
        continue;
      }
      for (let i = 0; i < 3; i++) {
        const u = tri[i];
        const v = next(tri, i);
        if (d[u] * d[v] < 0) zeros.push(hit(u, v));
      }
      if (zeros.length === 2)
        link(typeof zeros[0] === 'number' ? xy[zeros[0]] : zeros[0], zeros[1]);
    }
    const loops = closeLoops(links, mesh.eps);
    if (!loops.length) return blank;
    const profile = compoundProfile(
      loops.map((r) => ({ closed: true, points: r.map(([x, y]) => ({ position: [x, y, 0] })) })),
    );
    const caps = profile.triangles.map((tri) => tri.map((i) => profile.points[i].position));
    return {
      level,
      segments,
      loops,
      caps,
      area: loops.reduce((s, r) => s + area(r), 0),
      length: loops.reduce((s, r) => s + perimeter(r), 0),
    };
  } catch (e) {
    return { ...blank, issue: e.message };
  }
}
export function stack(projection, offset, count, gap) {
  const { min, max } = projection;
  const step = ((max - min) * gap) / 100;
  const mid = (min + max + offset * (max - min)) / 2;
  return Array.from({ length: count }, (_, i) =>
    cut(projection, mid + (i - (count - 1) / 2) * step),
  );
}
export function samples(r, count) {
  const step = perimeter(r) / count;
  let base = 0;
  let i = 0;
  return Array.from({ length: count }, (_, j) => {
    const target = j * step;
    while (i + 1 < r.length && base + dist(r[i], next(r, i)) <= target + 1e-11) {
      base += dist(r[i], next(r, i));
      i++;
    }
    const a = r[i];
    const b = next(r, i);
    const len = dist(a, b);
    const x = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { p: a.map((v, k) => v + x[k] * (target - base)), x, y: [-x[1], x[0]] };
  });
}
function contour(r) {
  return ` CONTOUR {\n${r
    .map(([x, y], i) => {
      const a = r[(i + r.length - 1) % r.length];
      const b = next(r, i);
      const u = unit([x - a[0], y - a[1]]);
      const v = unit([b[0] - x, b[1] - y]);
      const angle = Math.atan2(-u[0] - v[0], u[1] + v[1]) / rad;
      return `  VERTEX {x ${fmt(x)} y ${fmt(y)} rz ${fmt(angle)} ry 90}`;
    })
    .join('\n')}\n  CLOSE\n }`;
}
function tracks(cut, count, radius) {
  if (!cut?.loops.length) return '';
  return `// One independent track per selected loop. X follows the outgoing edge.
rule SITE { FRAME {} }
rule MARKERS {
${cut.loops.map((_, i) => ` ROW${i} {z ${fmt(cut.level)}}`).join('\n')}
}
${cut.loops
  .map(
    (r, i) => `rule ROW${i} * LOOP${i} { BALL {s ${fmt(radius)}} }
rule LOOP${i} {
${samples(r, count)
  .map(
    ({ p: [x, y], x: [a, b] }) =>
      ` SITE {x ${fmt(x)} y ${fmt(y)} rz ${fmt(Math.atan2(b, a) / rad)}}`,
  )
  .join('\n')}
}`,
  )
  .join('\n')}`;
}
export function ribs(projection, cuts, depth, selected = null, count = 10) {
  const { f, mesh } = projection;
  const valid = cuts.filter((s) => s.loops.length);
  if (!valid.length || cuts.some((s) => s.issue)) return '';
  const offset = mesh.center.map((v, i) => `${'xyz'[i]} ${fmt(v)}`).join(' ');
  return `// Fixed parallel sections. Plane-local XY loops, extrusion along local Z.
startshape SCENE
camerarule CAMERA
cameratarget TARGET
rule TARGET { FRAME {${offset}} }
rule CAMERA { FRAME {${offset} x ${fmt(mesh.radius * 1.6)} y ${fmt(mesh.radius * 1.7)} z ${fmt(mesh.radius * 3.1)}} }
rule SCENE { STACK {${offset} ry ${f.yaw} rx ${f.tilt - 90} R .18 G .67 B .65} }
rule STACK {
${selected?.loops.length ? ' // MARKERS {R .75 G .2 B -.4}' : ''}
${valid.map((s, i) => ` RIB${i} {z ${fmt(s.level - depth / 2)}}`).join('\n')}
}
${valid
  .map(
    (s, i) => `rule RIB${i} { MOVETO {} LINETO(SECTION${i}) {z ${fmt(depth)}} }
rule SECTION${i} {
${s.loops.map(contour).join('\n')}
 CAP
}`,
  )
  .join('\n')}
${tracks(selected, count, Math.max(depth * 0.72, mesh.radius * 0.012))}
`;
}
