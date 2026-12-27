import type { Vec3 } from '../../ir/index.js';
import { type Box, type Face, type V, at, separated } from './exact.js';

type Node = Box & ({ ids: number[] } | { left: Node; right: Node });

// Median splits affect traversal cost only. Every rejection uses the same
// closed binary64 intervals as the exhaustive face tests.
export class FaceIndex {
  private readonly root: Node;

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
      if (ids.length <= 8) return { bounds, ids };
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
      return { bounds, left: build(ids.slice(0, mid)), right: build(ids.slice(mid)) };
    };
    this.root = build([...faces.keys()]);
  }

  query(box: Box, before = this.faces.length): number[] {
    const hits: number[] = [];
    const visit = (node: Node) => {
      if (separated(node, box)) return;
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
