import type { Vec3 } from '../ir/index.js';
import { frontItem } from './offset-front.js';
type Triangle = readonly [number, number, number];
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const squared = (p: Vec3) => p[0] ** 2 + p[1] ** 2 + p[2] ** 2;
/** Repair cap diagonals that become collinear in the emitted Float32 mesh.
 * Flipping the long shared edge retains every boundary vertex/edge. Merely
 * discarding a collinear ear would leave the side-wall boundary unsubdivided.
 */
export function quantizedCapTriangles(
  positions: readonly Vec3[],
  input: readonly Triangle[],
): readonly Triangle[] {
  const p = positions.map((v): Vec3 => [Math.fround(v[0]), Math.fround(v[1]), Math.fround(v[2])]);
  const size = (t: Triangle): number => {
    const a = frontItem(p, t[0]);
    const ab = minus(frontItem(p, t[1]), a);
    const ac = minus(frontItem(p, t[2]), a);
    return Math.hypot(
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    );
  };
  const triangles = [...input];
  for (let iteration = 0; iteration <= input.length; iteration++) {
    const degenerate = triangles.map((t, i) => (size(t) === 0 ? i : -1)).filter((i) => i >= 0);
    if (!degenerate.length) return triangles;
    let repaired = false;
    for (const i of degenerate) {
      const t = frontItem(triangles, i);
      const edges: Triangle[] = [
        [t[0], t[1], t[2]],
        [t[1], t[2], t[0]],
        [t[2], t[0], t[1]],
      ];
      edges.sort(
        (a, b) =>
          squared(minus(frontItem(p, b[0]), frontItem(p, b[1]))) -
          squared(minus(frontItem(p, a[0]), frontItem(p, a[1]))),
      );
      const [a, c, b] = frontItem(edges, 0);
      const neighbor = triangles.findIndex((s, j) => j !== i && s.includes(a) && s.includes(c));
      if (neighbor < 0) continue;
      const d = frontItem(triangles, neighbor).find((v) => v !== a && v !== c);
      if (d === undefined) continue;
      const first: Triangle = [a, b, d];
      const second: Triangle = [b, c, d];
      if (size(first) === 0 || size(second) === 0) continue;
      triangles[i] = first;
      triangles[neighbor] = second;
      repaired = true;
      break;
    }
    if (!repaired) throw Error('Quantized bevel cap degeneracy');
  }
  throw Error('Quantized cap refinement limit');
}
