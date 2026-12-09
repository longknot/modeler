import type { GeometryBuffers } from '../../geometry/types.js';
import { RenderError } from '../types.js';
import { type Scene, refit, triangleGeometry } from './scene.js';
export interface ReflectionTargetCache {
  data: Float32Array;
  targets: number;
  planes: number;
  balls: number;
  preparationMs: number;
}
interface Target {
  point: number[];
  normal: number[];
  kind: number;
  radius: number;
  area: number;
  score: number;
  members: number[];
}
/** Geometry-only target catalog; exact primitive membership prevents range overcoverage. */
export function buildReflectionTargets(
  scene: Scene,
  geometry: GeometryBuffers,
  matrices: readonly Float32Array[],
  posedScale?: number,
): ReflectionTargetCache {
  const count = scene.packed.length / 36;
  if (count > 0xffffff || 16 + 64 * 48 + Math.ceil(count / 4) * 16 > 64 * 1048576)
    throw new RenderError('RND-E008', 'Reflection target cache limit exceeded');
  let scale = posedScale;
  if (scale === undefined) {
    const extent = { scale: 1 };
    refit(scene, matrices, extent);
    scale = extent.scale;
  }
  const tolerance = 1e-5 * scale;
  const planes = new Map<string, Target[]>();
  const groups: Target[] = [];
  for (let t = 0; t < count; t++) {
    const id = scene.attributes[t * 4 + 3] ?? 0xffffffff;
    const m = geometry.materials?.[id];
    if (
      !m ||
      m.glossiness !== 1 ||
      m.transmission !== 0 ||
      !(m.reflectivity > 0 || m.metallicity > 0)
    )
      continue;
    const strength = Math.max(
      ...m.baseColor.map((c) => m.reflectivity * (1 - m.metallicity) + c * m.metallicity),
    );
    if (scene.packed[t * 36 + 7] === 2) {
      const radius = scene.packed[t * 36 + 3] ?? 0;
      if (radius <= 1e-4) continue;
      const area = 4 * Math.PI * radius * radius;
      groups.push({
        point: Array.from(scene.packed.subarray(t * 36, t * 36 + 3)),
        normal: [0, 0, 0],
        kind: 1,
        radius,
        area,
        score: area * strength,
        members: [t],
      });
      continue;
    }
    const triangle = triangleGeometry(scene, matrices, t);
    if (!triangle) continue;
    const n = triangle.normal.slice();
    let axis = 0;
    for (let a = 1; a < 3; a++) if (Math.abs(n[a] ?? 0) > Math.abs(n[axis] ?? 0)) axis = a;
    if ((n[axis] ?? 0) < 0) for (let a = 0; a < 3; a++) n[a] = -(n[a] ?? 0);
    const point = triangle.points[0] ?? [0, 0, 0];
    const offset = n.reduce((sum, v, a) => sum + v * (point[a] ?? 0), 0);
    const key = [...n.map((v) => Math.round(v * 1e4)), Math.round(offset / tolerance)].join(',');
    const bucket = planes.get(key) ?? [];
    let group = bucket.find(
      (g) =>
        g.normal.reduce((sum, v, a) => sum + v * (n[a] ?? 0), 0) >= 1 - 1e-6 &&
        triangle.points.every(
          (p) =>
            Math.abs(
              g.normal.reduce((sum, v, a) => sum + v * ((p[a] ?? 0) - (g.point[a] ?? 0)), 0),
            ) <= tolerance,
        ),
    );
    if (!group) {
      group = { point, normal: n, kind: 0, radius: 0, area: 0, score: 0, members: [] };
      bucket.push(group);
      planes.set(key, bucket);
      groups.push(group);
    }
    group.area += triangle.area;
    group.score += triangle.area * strength;
    group.members.push(t);
  }
  const selected = groups
    .sort((a, b) => b.score - a.score || (a.members[0] ?? 0) - (b.members[0] ?? 0))
    .slice(0, 64);
  const lookup = 1 + 3 * selected.length;
  const data = new Float32Array((lookup + Math.ceil(count / 4)) * 4);
  data.set([selected.length, lookup, count, 0]);
  selected.forEach((g, i) => {
    const first = g.members[0] ?? 0;
    data.set(
      [
        ...g.point,
        g.kind,
        ...(g.kind === 1 ? [g.radius, 0, 0] : g.normal),
        first,
        first,
        g.area,
        0,
        0,
      ],
      4 + i * 12,
    );
    for (const t of g.members) data[lookup * 4 + t] = i + 1;
  });
  if (!data.every(Number.isFinite))
    throw new RenderError('RND-E008', 'Reflection target data overflow');
  return {
    data,
    targets: selected.length,
    planes: selected.filter((t) => t.kind === 0).length,
    balls: selected.filter((t) => t.kind === 1).length,
    preparationMs: 0,
  };
}
