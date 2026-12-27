import { turn } from '../../src/geometry/clipping/rational.ts';
import { triangulate } from '../face-subdivision/subdivide.mjs';
import { cycle, dot, normal, point, projection } from '../folded-seam/fold.mjs';
import { auditShell, planeOf } from '../tetra-section/section.mjs';

function requireMesh(ok, message) {
  if (!ok) throw Error(message);
}

// Derive n·p = h from exact homogeneous corners. Orient the half-space
// using the remaining vertices, independent of the supplied winding.
function patch(vertices, ring) {
  const corners = ring.map((i) => vertices[i]);
  const [a, b] = corners;
  const c = corners.find((p) => normal(a, b, p).some(Boolean));
  requireMesh(c, 'collinear face');
  const coeff = planeOf(a, b, c);
  const distance = (p) => dot(coeff, p) - coeff[3] * p[3];
  requireMesh(
    corners.every((p) => !distance(p)),
    'nonplanar face',
  );
  const sides = vertices.map(distance);
  const inside = sides.find(Boolean);
  requireMesh(inside, 'flat solid');
  requireMesh(
    sides.every((d) => d * inside >= 0n),
    'nonconvex solid',
  );
  const plane = inside < 0n ? coeff : coeff.map((x) => -x);

  const { project } = projection([a, b, c]);
  const xy = corners.map(project);
  const order = ring.map((_, i) => i);
  if (turn(xy[0], xy[1], project(c)) < 0) order.reverse();
  // Every directed boundary edge must support the projected polygon.
  // This also rejects crossed loops with otherwise consistent turns.
  for (const [i, j] of cycle(order))
    requireMesh(
      xy.every((p) => turn(xy[i], xy[j], p) >= 0),
      'expected simple convex face',
    );
  const faces = triangulate(xy, [order]).triangles.map((t) => {
    const ids = t.map((i) => ring[i]);
    if (dot(normal(...ids.map((i) => vertices[i])), plane) < 0n) ids.reverse();
    return ids;
  });
  return { plane, faces };
}

export function meshSolid({ vertices: xyz, faces: rings }) {
  requireMesh(Array.isArray(xyz) && xyz.length >= 4, 'expected at least four vertices');
  requireMesh(Array.isArray(rings) && rings.length >= 4, 'expected at least four faces');
  const vertices = xyz.map((p) => {
    requireMesh(
      Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
      'expected finite xyz',
    );
    return point(p);
  });
  requireMesh(new Set(vertices.map((v) => v.join())).size === vertices.length, 'duplicate vertex');
  const planes = new Map();
  const faces = [];
  for (const ring of rings) {
    requireMesh(Array.isArray(ring) && ring.length >= 3, 'expected face loop');
    requireMesh(
      ring.every((i) => Number.isInteger(i) && i >= 0 && i < xyz.length),
      'invalid vertex index',
    );
    requireMesh(new Set(ring).size === ring.length, 'repeated vertex index');
    const face = patch(vertices, ring);
    planes.set(face.plane.join(), face.plane);
    faces.push(...face.faces);
  }
  requireMesh(new Set(faces.flat()).size === vertices.length, 'unused vertex');
  const { volume } = auditShell(vertices, faces);
  return { vertices, faces, planes: [...planes.values()], volume, change: 'start' };
}
