import { buildBvh } from './bvh.js';
import { planarMirrors } from './planar-mirrors.js';
/** One tree buffer shares the existing proxy patch array; no second shading cache. */
export function buildHemisphereSecondary(
  patches: Float32Array<ArrayBuffer>,
  packed: Float32Array<ArrayBuffer>,
  firstMirror = Number.POSITIVE_INFINITY,
) {
  const mirrors = Number.isFinite(firstMirror) ? planarMirrors(packed, firstMirror) : [];
  const inside = (point: number[], first: number, last: number) => {
    for (let tri = first; tri <= last; tri++) {
      const at = tri * 36;
      const a = [0, 1, 2].map((j) => packed[at + j] ?? 0);
      const v = [0, 1, 2].map((j) => (point[j] ?? 0) - (a[j] ?? 0));
      const b = [0, 1, 2].map((j) => (packed[at + 12 + j] ?? 0) - (a[j] ?? 0));
      const c = [0, 1, 2].map((j) => (packed[at + 24 + j] ?? 0) - (a[j] ?? 0));
      const dot = (x: number[], y: number[]) => x.reduce((sum, n, j) => sum + n * (y[j] ?? 0), 0);
      const bb = dot(b, b);
      const cc = dot(c, c);
      const bc = dot(b, c);
      const den = bb * cc - bc * bc;
      if (den <= 1e-20) continue;
      const u = (dot(v, b) * cc - dot(v, c) * bc) / den;
      const w = (dot(v, c) * bb - dot(v, b) * bc) / den;
      if (u >= -1e-5 && w >= -1e-5 && u + w <= 1.00001) return true;
    }
    return false;
  };
  const positions = new Float32Array(patches.length / 5);
  let marked = 0;
  for (let at = 0; at < patches.length; at += 60) {
    for (let v = 0; v < 3; v++)
      positions.set([...patches.subarray(at + v * 4, at + v * 4 + 3), 1], at / 5 + v * 4);
    if (patches[at + 3] !== 1) continue;
    const m = mirrors.find(
      (m) =>
        [0, 4, 8].every((v) =>
          inside(
            [0, 1, 2].map((j) => patches[at + v + j] ?? 0),
            m.first,
            m.last,
          ),
        ) &&
        Math.abs(m.n.reduce((s, n, j) => s + n * (patches[at + 12 + j] ?? 0), 0)) > 0.999 &&
        [0, 4, 8].every(
          (v) =>
            Math.abs(
              m.n.reduce((s, n, j) => s + n * ((patches[at + v + j] ?? 0) - (m.p[j] ?? 0)), 0),
            ) < 0.0001,
        ),
    );
    if (m) {
      patches[at + 15] = 1;
      patches.set(m.color, at + 16);
      marked++;
    }
  }
  if (!positions.length) return { tree: new Uint32Array(4), marked };
  const bvh = buildBvh(positions);
  const offset = 1 + bvh.nodeCount * 2;
  const tree = new Uint32Array(offset * 4 + Math.ceil(bvh.indices.length / 4) * 4);
  tree.set([bvh.nodeCount, offset, patches.length / 60, 0]);
  tree.set(new Uint32Array(bvh.nodes), 4);
  tree.set(bvh.indices, offset * 4);
  return { tree, marked };
}
