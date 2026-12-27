import { binary64, sign, turn } from '../../src/geometry/clipping/rational.ts';
import { triangulate } from '../face-subdivision/subdivide.mjs';
import { addFraction as sum } from '../face-subdivision/sum.mjs';
import {
  bits,
  cartesian,
  cross,
  cycle,
  dot,
  gcd,
  intersections,
  key,
  normal,
  offset,
  point,
  projection,
  splitFace,
} from '../folded-seam/fold.mjs';

function check(ok, message) {
  if (!ok) throw Error(message);
}
function fraction(n, d) {
  const g = gcd(n, d);
  return [n / g, d / g];
}
export function number([x, w]) {
  return binary64({ x, y: 0n, w })[0];
}

// Each homogeneous vertex has a positive denominator. Measure the input
// directly, independently of the surface integral used on the results.
function tetraVolume([a, b, c, d]) {
  const det = dot(normal(a, b, c), offset(d, a));
  check(det !== 0n, 'degenerate tetrahedron');
  return fraction(det < 0n ? -det : det, 6n * a[3] ** 3n * b[3] * c[3] * d[3]);
}
function outward(vertices) {
  return vertices.map((p, i) => {
    const t = [0, 1, 2, 3].filter((j) => j !== i);
    const [a, b, c] = t.map((j) => vertices[j]);
    return dot(normal(a, b, c), offset(p, a)) > 0n ? t.reverse() : t;
  });
}
function incidence(triangles) {
  const edges = new Map();
  for (const [a, b] of triangles.flatMap(cycle)) {
    const id = key(a, b);
    if (!edges.has(id)) edges.set(id, []);
    edges.get(id).push([a, b]);
  }
  for (const uses of edges.values()) {
    if (uses.length === 1) continue;
    check(
      uses.length === 2 && uses[0][0] === uses[1][1] && uses[0][1] === uses[1][0],
      'edge incidence or winding',
    );
  }
  return edges;
}

// Each open edge runs opposite to the desired cap. Walk successors,
// avoiding a floating-point angular sort or a reconstructed point cloud.
export function boundary(skin) {
  const next = new Map();
  for (const uses of incidence(skin).values())
    if (uses.length === 1) {
      const [[a, b]] = uses;
      check(!next.has(b), 'branched boundary');
      next.set(b, a);
    }
  check(next.size >= 3, 'unexpected boundary length');
  let id = Math.min(...next.keys());
  const ring = [];
  while (next.has(id)) {
    ring.push(id);
    const to = next.get(id);
    next.delete(id);
    id = to;
  }
  check(!next.size && id === ring[0], 'expected one closed section');
  return ring;
}
const opposite = ([a, b, c]) => [a, c, b];

function capParts(vertices, parts, sides, coeff) {
  const ring = boundary(parts[0].skin);
  const other = boundary(parts[1].skin);
  check(
    other.length === ring.length && ring.every((id, i) => sides[id] === 0 && other.at(-i) === id),
    'inconsistent section loops',
  );
  const corners = ring.map((i) => vertices[i]);
  // A diagonal of a triangulated face can put several consecutive
  // rim vertices on the same line. Find a supporting plane first.
  const [a, b] = corners;
  const c = corners.find((p) => normal(a, b, p).some(Boolean));
  check(c, 'collinear section');
  const { project } = projection([a, b, c]);
  const local = corners.map(project);
  const order = ring.map((_, i) => i);
  const restored = ring.filter(
    (_, i) => turn(local.at(i - 1), local[i], local[(i + 1) % ring.length]) === 0,
  );
  // Chain restoration in the planar helper follows CCW boundary edges.
  if (turn(project(a), project(b), project(c)) < 0) order.reverse();
  const cap = triangulate(local, [order]);
  check(
    cap.restored === restored.length && cap.triangles.length === ring.length - 2,
    'lost section vertices',
  );
  const { triangles } = cap;
  // The negative half needs the positive plane normal. Reverse exactly
  // the same triangles on the other side, including all restored edges.
  parts[0].cap = triangles.map((t) => {
    const ids = t.map((i) => ring[i]);
    return dot(normal(...ids.map((i) => vertices[i])), coeff) > 0n ? ids : opposite(ids);
  });
  parts[1].cap = parts[0].cap.map(opposite);
  return { loop: ring, restored };
}

function all(part) {
  return [...part.skin, ...part.cap];
}

// Primitive coefficients retain the outward sign. Coplanar triangles
// with opposite winding must never share a convexity check.
export function planeOf(a, b, c) {
  const n = normal(a, b, c);
  check(n.some(Boolean), 'zero area');
  const values = [...n.map((x) => x * a[3]), dot(n, a)];
  const factor = values.reduce(gcd, 0n);
  return values.map((x) => x / factor);
}

// Opposite use of each edge makes each vertex link a permutation of
// the neighboring vertices. It must form a single cycle. Visit neighbors
// during that walk so we also require one connected shell per audit.
function checkLinks(triangles) {
  check(triangles.length > 0, 'empty shell');
  const links = new Map();
  for (const [a, b, c] of triangles) {
    for (const [i, j, k] of [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ]) {
      if (!links.has(i)) links.set(i, new Map());
      links.get(i).set(j, k);
    }
  }
  const reached = new Set([triangles[0][0]]);
  for (const vertex of reached) {
    const link = links.get(vertex);
    const start = link.keys().next().value;
    let i = start;
    do {
      reached.add(i);
      const next = link.get(i);
      check(link.delete(i), 'broken vertex link');
      i = next;
    } while (i !== start);
    check(!link.size, 'pinched vertex');
  }
  check(reached.size === links.size, 'disconnected shell');
  return reached;
}

// Earlier section experiments require a specific topology. Keep that
// assertion separate from inference on unrestricted non-convex surfaces.
export function auditShell(vertices, triangles, convex = true, expectedGenus = 0) {
  const shell = auditSurface(vertices, triangles, convex);
  check(shell.genus === expectedGenus, 'Euler characteristic');
  return shell;
}

export function auditSurface(vertices, triangles, convex = false) {
  const edges = incidence(triangles);
  check(
    [...edges.values()].every((list) => list.length === 2),
    'open edge',
  );
  const ids = checkLinks(triangles);
  const euler = ids.size - edges.size + triangles.length;
  const genus = (2 - euler) / 2;
  check(Number.isInteger(genus) && genus >= 0 && (!convex || genus === 0), 'Euler characteristic');
  const checked = new Set();
  let volume = [0n, 1n];
  for (const t of triangles) {
    const [a, b, c] = t.map((i) => vertices[i]);
    if (convex) {
      const plane = planeOf(a, b, c);
      const key = plane.join();
      if (!checked.has(key)) {
        for (const id of ids) {
          const p = vertices[id];
          check(dot(plane, p) <= plane[3] * p[3], 'incorrect outward orientation');
        }
        checked.add(key);
      }
    } else check(normal(a, b, c).some(Boolean), 'zero area');
    volume = sum(volume, fraction(dot(a, cross(b, c)), 6n * a[3] * b[3] * c[3]));
  }
  check(volume[0] > 0n, 'nonpositive volume');
  return { volume, edges: edges.size, euler, genus };
}

// A cavity must satisfy the same strict shell checks with the opposite
// orientation. Keep its negative contribution to the material volume.
export function auditBoundary(vertices, triangles, depth = 0) {
  if (depth % 2 === 0) return auditSurface(vertices, triangles);
  const reversed = triangles.map(([a, b, c]) => [a, c, b]);
  const shell = auditSurface(vertices, reversed);
  const [n, d] = shell.volume;
  return { ...shell, volume: [-n, d] };
}

// Decode the actual expanded streams. Only accept bit-identical copies
// of each registered position. Recheck orientation and measure drift
// exactly on the rounded coordinates, which may no longer be coplanar.
export function auditBuffers({ vertices, parts, volume }) {
  const rounded = vertices.map((v) => new Float32Array(cartesian(v)));
  check(
    rounded.every((p) => p.every(Number.isFinite)),
    'Float32 overflow',
  );
  check(
    new Set(rounded.map((p) => p.join('/'))).size === vertices.length,
    'Float32 vertex collapse',
  );
  const relative = (actual, expected) => {
    const [delta, d] = sum(actual, [-expected[0], expected[1]]);
    return Math.abs(number([delta * expected[1], d * expected[0]]));
  };
  let maxPartError = 0;
  const decoded = [];
  let total = [0n, 1n];
  for (const part of parts) {
    const triangles = all(part);
    check(part.positions.length === triangles.length * 9, 'incomplete triangle stream');
    for (const [k, id] of triangles.flat().entries()) {
      const p = part.positions.subarray(3 * k, 3 * k + 3);
      check(bits(p) === bits(rounded[id]), 'different position bits');
      decoded[id] = point(p);
    }
    for (const t of triangles) {
      const faceNormal = (vs) => normal(...t.map((i) => vs[i]));
      check(
        dot(faceNormal(vertices), faceNormal(decoded)) > 0n,
        'Float32 zero area or reversed face',
      );
    }
    const shell = auditBoundary(decoded, triangles, part.depth);
    check(shell.genus === (part.genus ?? 0), 'Euler characteristic');
    total = sum(total, shell.volume);
    maxPartError = Math.max(maxPartError, relative(shell.volume, part.volume));
  }
  return {
    ok: true,
    volume: total,
    relativeError: relative(total, volume),
    maxPartError,
  };
}

export function emit(vertices, parts, volume) {
  const xyz = vertices.map((p) => new Float32Array(cartesian(p)));
  for (const p of parts) {
    p.positions = new Float32Array(
      all(p)
        .flat()
        .flatMap((id) => Array.from(xyz[id])),
    );
  }
  try {
    return auditBuffers({ vertices, parts, volume });
  } catch (e) {
    if (!e.message.startsWith('Float32') && e.message !== 'nonpositive volume') throw e;
    return { ok: false, issue: e.message };
  }
}

// Diagnostic only. Apply one common translation to both sides *before*
// conversion and keep the original world-space streams for comparison.
export function auditLocal({ vertices, parts, volume }) {
  const origin = vertices[0];
  const local = vertices.map((p) => [...offset(p, origin), p[3] * origin[3]]);
  return emit(
    local,
    parts.map((p) => ({ ...p })),
    volume,
  );
}

export function section({ points, plane }) {
  check(points.length === 4, 'expected four vertices');
  const vertices = points.map(point);
  const volume = tetraVolume(vertices);
  return sectionConvex(vertices, outward(vertices), plane, volume);
}

// The two spikes supply outward triangles and independently measured
// input volumes. Copy the registry before appending the new crossings.
export function sectionConvex(input, faces, plane, volume) {
  const section = sectionExact(input, faces, plane, volume);
  const float = emit(section.vertices, section.parts, volume);
  return { ...section, float };
}

// Subsequent cuts consume the exact registry. Buffer conversion is
// independent of the topology and can wait until the final section.
export function sectionExact(input, faces, plane, volume) {
  const vertices = input.slice();
  const { endpoints, sides: distances, coeff } = intersections(vertices, faces, plane);
  const sides = vertices.map((_, i) => sign(distances[i] ?? 0n));
  const parts = [-1, 1]
    .filter((s) => sides.includes(s))
    .map((side) => ({ side, skin: [], cap: [] }));
  let rim = { loop: [], restored: [] };
  if (parts.length === 1) parts[0].skin = faces;
  else {
    for (const f of faces) {
      // A triangle wholly on one side already has its final edges.
      const positive = f.some((i) => sides[i] > 0);
      const negative = f.some((i) => sides[i] < 0);
      if (positive !== negative) {
        parts[positive ? 1 : 0].skin.push(f);
        continue;
      }
      const { triangles } = splitFace(vertices, f, endpoints(f));
      for (const t of triangles) {
        const labels = new Set(t.map((i) => sides[i]).filter(Boolean));
        check(labels.size === 1, 'triangle crosses plane or lies within plane');
        parts[labels.has(-1) ? 0 : 1].skin.push(t);
      }
    }
    rim = capParts(vertices, parts, sides, coeff);
  }
  let total = [0n, 1n];
  for (const p of parts) {
    const triangles = all(p);
    Object.assign(p, auditShell(vertices, triangles));
    total = sum(total, p.volume);
  }
  check(total[0] === volume[0] && total[1] === volume[1], 'volume conservation');
  return { vertices, ...rim, parts, volume };
}
