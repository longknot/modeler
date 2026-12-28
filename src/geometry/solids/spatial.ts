import type { Vec3 } from '../../ir/index.js';
import { rounded } from '../clipping/rational.js';
import type { Tuple } from '../convex.js';
import { type Box, type Face, type V, at, separated } from './exact.js';

type Node = Box & { first: number } & ({ ids: number[] } | { left: Node; right: Node });

// A triangle reaches its extrema at vertices. Project before rounding:
// separately rounded coordinates can lose a small difference or invent a gap.
export function diagonalBounds() {
  const vertices = new WeakMap<Tuple, number[]>();
  const faces = new WeakMap<Face, Box>();
  function project(p: Tuple) {
    let values = vertices.get(p);
    if (!values) {
      const [x, y, z, w] = p;
      values = [x + y, x - y, x + z, x - z, y + z, y - z].map((v) => rounded(v, w));
      vertices.set(p, values);
    }
    return values;
  }
  return (face: Face): Box => {
    let box = faces.get(face);
    if (!box) {
      const [p, q, r] = face.t;
      const a = project(p);
      const b = project(q);
      const c = project(r);
      box = {
        bounds: a.map((v, i) => {
          const u = at(b, i);
          const w = at(c, i);
          return [Math.min(v, u, w), Math.max(v, u, w)] as const;
        }),
      };
      faces.set(face, box);
    }
    return box;
  };
}

// Median splits affect traversal cost only. Every rejection uses the same
// closed binary64 intervals as the exhaustive face tests.
export class FaceIndex {
  private readonly root: Node;
  private diagonals?: ReturnType<typeof diagonalBounds>;

  constructor(readonly faces: readonly Face[]) {
    const build = (ids: number[]): Node => {
      const bounds = [0, 1, 2].map((axis) => {
        let lo = Number.POSITIVE_INFINITY;
        let hi = Number.NEGATIVE_INFINITY;
        for (const i of ids) {
          const [l, h] = at(at(faces, i).bounds, axis);
          lo = Math.min(lo, l);
          hi = Math.max(hi, h);
        }
        return [lo, hi] as const;
      });
      // Leaf IDs are in spatial order. The empty root has minimum +Infinity.
      if (ids.length <= 8) return { bounds, ids, first: Math.min(...ids) };
      const span = (axis: number) => {
        const [lo, hi] = at(bounds, axis);
        return hi - lo;
      };
      const axis = span(1) > span(0) ? 1 : 0;
      const split = span(2) > span(axis) ? 2 : axis;
      const center = (i: number) => {
        const [lo, hi] = at(at(faces, i).bounds, split);
        return lo * 0.5 + hi * 0.5;
      };
      ids.sort((i, j) => center(i) - center(j) || i - j);
      const mid = ids.length >>> 1;
      const left = build(ids.slice(0, mid));
      const right = build(ids.slice(mid));
      return { bounds, left, right, first: Math.min(left.first, right.first) };
    };
    this.root = build([...faces.keys()]);
  }

  query(box: Box, before = this.faces.length): number[] {
    const hits: number[] = [];
    const visit = (node: Node) => {
      if (node.first >= before || separated(node, box)) return;
      if ('ids' in node) {
        for (const id of node.ids)
          if (id < before && !separated(at(this.faces, id), box)) hits.push(id);
      } else {
        visit(node.left);
        visit(node.right);
      }
    };
    visit(this.root);
    return hits.sort((a, b) => a - b);
  }

  // Refine triangle pairs only. Point and ray queries use the XYZ tree directly.
  pairs(face: Face, before?: number): number[] {
    const ids = this.query(face, before);
    if (!ids.length) return ids;
    this.diagonals ??= diagonalBounds();
    const project = this.diagonals;
    const box = project(face);
    return ids.filter((id) => !separated(box, project(at(this.faces, id))));
  }

  // Each positive ray component extends its interval to infinity.
  // Zero components and point queries retain the singleton interval.
  point(xyz: Vec3, ray?: V) {
    return this.query({
      bounds: xyz.map(
        (lo, i) => [lo, ray && at(ray, i) > 0n ? Number.POSITIVE_INFINITY : lo] as const,
      ),
    });
  }
}
