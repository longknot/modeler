import { type Triangle, type Tuple, recoverProfileVertices } from '../convex.js';
import type { IntermediateGeometry } from '../intermediate.js';
import { type Solid, type Source, boundary } from './boundary.js';
import { planEdgeSplits } from './edge-splits.js';
import {
  type CanonicalTuple,
  type Face,
  type Points,
  type Result,
  at,
  canonical,
  cartesian,
  checked,
  corners,
  covers,
  distance,
  dot,
  exactPoint,
  inside,
  meet,
  requireSolid,
  triangle,
} from './exact.js';
import { type SolidOperation, fragmentWinding } from './selection.js';
import { FaceIndex } from './spatial.js';
import { subdivide } from './subdivision.js';

export function prepareSolid(mesh: IntermediateGeometry): Result<Solid> {
  return checked('GEO-E010', () => {
    const count = mesh.indices.length;
    requireSolid(count % 3 === 0 && count <= 4096 * 3, 'Invalid solid triangle count');
    requireSolid(
      mesh.bones.length === count && mesh.bones.every((b) => b === 0),
      'Expected static solid',
    );
    requireSolid(
      mesh.indices.every((i) => Number.isInteger(i) && i >= 0 && i < mesh.positions.length),
      'Invalid solid index',
    );
    const vertices = mesh.sources.every((s) => s.profile)
      ? recoverProfileVertices(mesh)
      : mesh.positions.map(exactPoint);
    const faces: Triangle[] = [];
    const sources: Source[] = [];
    for (let i = 0; i < count; i += 3) {
      const f: Triangle = [at(mesh.indices, i), at(mesh.indices, i + 1), at(mesh.indices, i + 2)];
      faces.push(f);
      sources.push({ mesh, face: i / 3, corners: corners(vertices, f), reversed: false });
    }
    return boundary(vertices, faces, sources, true);
  });
}

function winding(op: SolidOperation, input: 0 | 1, face: Face, part: Points, other: FaceIndex) {
  // The homogeneous sum is strictly interior. A shared region may
  // straddle the other mesh's internal diagonal. Either incident face
  // there gives the same answer because their oriented planes agree.
  const [a, b, c] = part;
  const p: Tuple = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2], a[3] + b[3] + c[3]];
  const xyz = cartesian(p);
  for (const id of other.point(xyz)) {
    const f = at(other.faces, id);
    if (distance(f, p) || !covers(f, p)) continue;
    requireSolid(
      face.t.every((q) => !distance(f, q)),
      'Unsplit solid crossing',
    );
    if (input === 1) return 0;
    const aligned = dot(face.n, f.n) > 0n;
    return aligned === (op !== 'difference') ? 1 : 0;
  }
  return fragmentWinding(op, input, inside(p, other, xyz));
}

export function combineSolids(op: SolidOperation, a: Solid, b: Solid): Result<Solid> {
  return checked('GEO-E010', () => {
    requireSolid(
      op === 'intersect' || op === 'union' || op === 'difference',
      'Unknown solid operation',
    );
    const inputs = [a, b] as const;
    const shapes = inputs.map((m) => m.faces.map((t) => triangle(corners(m.vertices, t))));
    const indexes = shapes.map((fs) => new FaceIndex(fs));
    // High-valence fans may report the same contact once per face pair.
    const hits = shapes.map((fs) =>
      fs.map(() => ({ lines: new Map<string, Tuple[]>(), points: new Set<string>() })),
    );
    const events: [number, CanonicalTuple][][] = [[], []];
    function record(k: number, i: number, line: CanonicalTuple[]) {
      const { lines, points } = at(at(hits, k), i);
      lines.set(line.join('/'), line);
      for (const p of line) {
        const id = p.join();
        if (points.has(id)) continue;
        points.add(id);
        requireSolid(points.size <= 128, 'Solid face subdivision limit');
        at(events, k).push([i, p]);
      }
    }
    // The boundary of a coplanar patch is also a cut by the adjacent
    // nonparallel walls of a closed mesh. Internal coplanar diagonals
    // need no overlay because the first operand owns coincident material.
    const right = at(indexes, 1);
    for (const [i, f] of at(shapes, 0).entries())
      for (const j of right.pairs(f)) {
        const hit = meet(f, at(right.faces, j));
        if (!hit?.length) continue;
        const line = hit.map(canonical);
        record(0, i, line);
        record(1, j, line);
      }
    const vertices: Tuple[] = [];
    const ids = new Map<string, number>();
    const faces: Triangle[] = [];
    const sources: Source[] = [];
    function intern(p: Tuple) {
      const key = p.join();
      const id = ids.get(key);
      if (id !== undefined) return id;
      ids.set(key, vertices.length);
      return vertices.push(p) - 1;
    }
    for (const k of [0, 1] as const) {
      const m = inputs[k];
      const splits = planEdgeSplits(m.vertices, m.faces, at(events, k), 'canonical');
      requireSolid(splits.ok, 'Invalid solid split');
      for (const [i, f] of at(shapes, k).entries()) {
        const pieces = subdivide(
          f,
          [...at(at(hits, k), i).lines.values()],
          splits.byFace.get(i) ?? [],
        );
        for (const t of pieces) {
          const w = winding(op, k, f, t, at(indexes, 1 - k));
          if (!w) continue;
          const src = at(m.sources, i);
          faces.push([intern(t[0]), intern(t[w > 0 ? 1 : 2]), intern(t[w > 0 ? 2 : 1])]);
          sources.push(w > 0 ? src : { ...src, reversed: !src.reversed });
          requireSolid(faces.length <= 4096, 'Solid triangle limit');
        }
      }
    }
    return boundary(vertices, faces, sources);
  });
}
