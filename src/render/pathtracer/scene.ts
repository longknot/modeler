import type { GeometryBuffers } from '../../geometry/types.js';
import { RenderError, type RenderFrame } from '../types.js';
import { type Bvh, buildBvh } from './bvh.js';
import { validateGlass } from './dielectric.js';
export const IDENTITY = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export { inverse } from '../projection.js';
export interface Scene {
  packed: Float32Array;
  attributes: Uint32Array;
  materials: Float32Array;
  tints: Float32Array;
  shading: Float32Array;
  positions: Float32Array;
  bvh: Bvh | null;
}
/** Posed triangle geometry shared by material summaries and reflection targets. */
export function triangleGeometry(scene: Scene, matrices: readonly Float32Array[], t: number) {
  if (scene.packed[t * 36 + 7] === 2) return null;
  const points: number[][] = [];
  for (let v = 0; v < 3; v++) {
    const m = matrices[scene.attributes[t * 4 + v] ?? 0];
    if (!m || m.every((value) => value === 0)) return null;
    points.push(
      [0, 1, 2].map(
        (a) =>
          (m[12 + a] ?? 0) +
          [0, 1, 2].reduce(
            (sum, c) => sum + (m[c * 4 + a] ?? 0) * (scene.packed[t * 36 + v * 12 + c] ?? 0),
            0,
          ),
      ),
    );
  }
  const a = points[0] ?? [];
  const b = points[1] ?? [];
  const c = points[2] ?? [];
  const u = [0, 1, 2].map((k) => (b[k] ?? 0) - (a[k] ?? 0));
  const v = [0, 1, 2].map((k) => (c[k] ?? 0) - (a[k] ?? 0));
  const cross = [
    (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
    (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
    (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
  ];
  const length = Math.hypot(...cross);
  if (!(length > 0)) return null;
  return { points, normal: cross.map((n) => n / length), area: length / 2 };
}
const ZERO = new Float32Array(16);
export function bones(frame: RenderFrame): readonly Float32Array[] {
  const result = Array.from(
    { length: Math.max(1, frame.bones?.length ?? 0) },
    (_, i) => frame.bones?.[i] ?? (i === 0 ? IDENTITY : new Float32Array(16)),
  );
  for (const m of result) {
    if (m.some((v) => Math.abs(v) > 1e6))
      throw new RenderError('RND-E008', 'Tracer bone magnitude limit exceeded');
    const zero = m.every((v) => v === 0);
    if (!zero && (m[3] !== 0 || m[7] !== 0 || m[11] !== 0 || m[15] !== 1))
      throw new RenderError('RND-E008', 'Tracer bones must be affine');
  }
  return result;
}
export function packScene(g: GeometryBuffers, previous?: Scene): Scene {
  validateGlass(g.materials ?? []);
  if ([g.positions, g.normals, g.colors].some((a) => a.some((v) => Math.abs(v) > 1e6)))
    throw new RenderError('RND-E008', 'Tracer attribute limit exceeded');
  if (g.materials?.some((m) => m.emission.some((v) => v > 1e6)))
    throw new RenderError('RND-E008', 'Tracer emission limit exceeded');
  if (g.primitives?.some((p) => [...p.center, p.radius].some((v) => Math.abs(v) > 1e6)))
    throw new RenderError('RND-E008', 'Tracer primitive magnitude limit exceeded');
  const values: number[] = [];
  const attributes: number[] = [];
  const tintValues: number[] = [];
  const points: number[] = [];
  let pi = 0;
  for (let t = 0; t < Math.floor(g.bones.length / 3); ) {
    const ball = g.primitives?.[pi];
    const id = g.materialIds?.[t] ?? 0xffffffff;
    if (ball && ball.firstTriangle === t) {
      if (ball.bone !== 0)
        throw new RenderError('RND-E006', 'Native BALL tracing currently requires bone zero');
      values.push(
        ...ball.center,
        ball.radius,
        0,
        0,
        0,
        2,
        ...ball.color,
        ...new Array<number>(24).fill(0),
      );
      attributes.push(0, 0, 0, id);
      for (let v = 0; v < 3; v++) tintValues.push(ball.weight[2], ball.weight[3], 0, 0);
      points.push(
        ...ball.center.map((v) => v - ball.radius),
        1,
        ...ball.center.map((v) => v + ball.radius),
        1,
        ...ball.center,
        1,
      );
      t += ball.triangleCount;
      pi++;
    } else {
      for (let v = t * 3; v < t * 3 + 3; v++) {
        tintValues.push(g.weights[v * 4 + 2] ?? 0, g.weights[v * 4 + 3] ?? 0, 0, 0);
        values.push(
          ...g.positions.subarray(v * 4, v * 4 + 4),
          ...g.normals.subarray(v * 3, v * 3 + 3),
          0,
          ...g.colors.subarray(v * 4, v * 4 + 4),
        );
        points.push(...g.positions.subarray(v * 4, v * 4 + 4));
      }
      attributes.push(g.bones[t * 3] ?? 0, g.bones[t * 3 + 1] ?? 0, g.bones[t * 3 + 2] ?? 0, id);
      t++;
    }
  }
  const materials = Float32Array.from(
    (g.materials ?? []).flatMap((m) => [
      ...m.baseColor,
      m.reflectivity,
      ...m.emission,
      m.metallicity,
      m.glossiness,
      m.transmission,
      m.transmission > 0 ? m.ior : 0,
      0,
    ]),
  );
  const tints = Float32Array.from(tintValues);
  // GPU scene buffers have a 144-byte minimum for shared binding layouts.
  // Keep the tint tail at the physical end so WGSL arrayLength resolves it.
  const shading = new Float32Array(Math.max(36, materials.length + tints.length));
  shading.set(materials);
  shading.set(tints, shading.length - tints.length);
  const positions = Float32Array.from(points);
  return {
    packed: Float32Array.from(values),
    attributes: Uint32Array.from(attributes),
    materials,
    tints,
    shading,
    positions,
    bvh:
      previous &&
      positions.length === previous.positions.length &&
      positions.every((v, i) => v === previous.positions[i])
        ? previous.bvh
        : positions.length
          ? buildBvh(positions)
          : null,
  };
}
export function refit(
  scene: Scene,
  matrices: readonly Float32Array[],
  extent?: { scale: number },
): ArrayBuffer {
  if (extent) extent.scale = 1;
  const data = scene.bvh?.nodes.slice(0) ?? new ArrayBuffer(32);
  if (!scene.bvh) return data;
  const f = new Float32Array(data);
  const u = new Uint32Array(data);
  const posed = new Float32Array(scene.positions.length);
  let maxIntermediate = 1;
  for (let t = 0; t < scene.positions.length / 12; t++) {
    if (scene.packed[t * 36 + 7] === 2) {
      if (!(matrices[0] ?? IDENTITY).every((v, i) => v === IDENTITY[i]))
        throw new RenderError('RND-E006', 'Native BALL requires identity bone zero');
      posed.set(scene.positions.subarray(t * 12, t * 12 + 12), t * 12);
      continue;
    }
    for (let v = 0; v < 3; v++) {
      const m = matrices[scene.attributes[t * 4 + v] ?? 0] ?? ZERO;
      for (let a = 0; a < 3; a++) {
        let n = m[12 + a] ?? 0;
        let absolute = Math.abs(n);
        for (let c = 0; c < 3; c++) {
          const term = (m[c * 4 + a] ?? 0) * (scene.positions[t * 12 + v * 4 + c] ?? 0);
          n += term;
          absolute += Math.abs(term);
        }
        maxIntermediate = Math.max(maxIntermediate, absolute);
        if (!Number.isFinite(Math.fround(n)) || Math.abs(n) > 1e6)
          throw new RenderError('RND-E008', 'Posed geometry overflow');
        posed[t * 12 + v * 4 + a] = n;
      }
    }
  }
  if (extent) {
    for (let i = 0; i < posed.length; i++)
      if (i % 4 !== 3) extent.scale = Math.max(extent.scale, Math.abs(posed[i] ?? 0));
  }
  for (let n = scene.bvh.nodeCount - 1; n >= 0; n--) {
    const leaf = u[n * 8 + 7] ?? 0;
    const ids = leaf
      ? Array.from(scene.bvh.indices.subarray(leaf >>> 3, (leaf >>> 3) + (leaf & 7)))
      : [];
    for (let a = 0; a < 3; a++) {
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      if (leaf) {
        for (const t of ids)
          for (let v = 0; v < 3; v++) {
            const p = posed[t * 12 + v * 4 + a] ?? 0;
            lo = Math.min(lo, p);
            hi = Math.max(hi, p);
          }
      } else {
        const left = n + 1;
        const right = u[left * 8 + 3] ?? 0;
        lo = Math.min(f[left * 8 + a] ?? 0, f[right * 8 + a] ?? 0);
        hi = Math.max(f[left * 8 + 4 + a] ?? 0, f[right * 8 + 4 + a] ?? 0);
      }
      const pad = 1e-5 * Math.max(1, Math.abs(lo), Math.abs(hi), maxIntermediate);
      f[n * 8 + a] = lo - pad;
      f[n * 8 + 4 + a] = hi + pad;
      if (!Number.isFinite(f[n * 8 + a]) || !Number.isFinite(f[n * 8 + 4 + a]))
        throw new RenderError('RND-E008', 'BVH bounds overflow');
    }
  }
  return data;
}
