import type { Bvh } from './bvh.js';
import { type ProbeVector, cross, dot, unit, vector } from './surface-probe-data.js';
export type HemisphereGeometry = 'bounds' | 'patches' | 'source';
export function validateHemisphere(size: unknown, mode: unknown, extent: unknown) {
  if (size !== 8 && size !== 16) throw Error('Hemisphere size must be 8 or 16');
  if (mode !== 'bounds' && mode !== 'patches' && mode !== 'source')
    throw Error('Unknown hemisphere geometry');
  if (extent !== 0.4 && extent !== 0.2) throw Error('Hemisphere extent must be 0.4 or 0.2');
}
export interface HemisphereData {
  patches: Float32Array<ArrayBuffer>;
  samples: Float32Array<ArrayBuffer>;
  sourceTriangles: number;
  diffusePatches: number;
  mirrorProxies: number;
  collapsedClusters: number;
}
type V = [number, number, number];
const subtract = (a: ProbeVector, b: ProbeVector): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const midpoint = (a: ProbeVector, b: ProbeVector): V => [
  (a[0] + b[0]) * 0.5,
  (a[1] + b[1]) * 0.5,
  (a[2] + b[2]) * 0.5,
];
/** Geometry only for indirect visibility; original buffers/BVH remain untouched. */
export async function buildHemisphereGeometry(
  packed: Float32Array<ArrayBuffer>,
  bvh: Bvh,
  mode: HemisphereGeometry,
  extent: number,
  current: () => boolean = () => true,
  original = false,
  maximumTriangles = 200000,
): Promise<HemisphereData | null> {
  validateHemisphere(16, mode, extent);
  if (!current()) return null;
  if (mode === 'source' && packed.length / 36 > maximumTriangles)
    throw Error(`Hemisphere source geometry exceeds ${maximumTriangles} triangles`);
  const words = new Uint32Array(bvh.nodes);
  const bounds = new Float32Array(bvh.nodes);
  const summaries = mode === 'source' ? 0 : bvh.nodeCount;
  const mirror = new Uint8Array(summaries);
  const colors = new Float64Array(summaries * 3);
  const sums = new Float64Array(summaries * 4);
  for (let n = mode === 'source' ? -1 : bvh.nodeCount - 1; n >= 0; n--) {
    const leaf = words[n * 8 + 7] ?? 0;
    const at = n * 4;
    mirror[n] = 255;
    if (leaf & 7) {
      for (let k = 0; k < (leaf & 7); k++) {
        const t = (bvh.indices[(leaf >>> 3) + k] ?? 0) * 36;
        const tag = packed[t + 7];
        const kind = tag === 1 ? 1 : tag === 0 ? 2 : 0;
        mirror[n] = mirror[n] === 255 ? kind : mirror[n] === kind ? kind : 0;
        if (tag !== 0 && tag !== 1) continue;
        const normal = cross(
          subtract(vector(packed, t + 12), vector(packed, t)),
          subtract(vector(packed, t + 24), vector(packed, t)),
        );
        for (let j = 0; j < 3; j++) sums[at + j] = (sums[at + j] ?? 0) + (normal[j] ?? 0) * 0.5;
        const area = Math.hypot(...normal) * 0.5;
        sums[at + 3] = (sums[at + 3] ?? 0) + area;
        for (let j = 0; j < 3; j++)
          colors[n * 3 + j] =
            (colors[n * 3 + j] ?? 0) +
            (area *
              ((packed[t + 8 + j] ?? 0) + (packed[t + 20 + j] ?? 0) + (packed[t + 32 + j] ?? 0))) /
              3;
      }
    } else {
      const left = n + 1;
      const right = words[left * 8 + 3] ?? bvh.nodeCount;
      mirror[n] = mirror[left] === mirror[right] ? (mirror[left] ?? 0) : 0;
      for (const child of [left, right])
        for (let j = 0; j < 3; j++)
          colors[n * 3 + j] = (colors[n * 3 + j] ?? 0) + (colors[child * 3 + j] ?? 0);
      for (const child of [left, right])
        for (let j = 0; j < 4; j++) sums[at + j] = (sums[at + j] ?? 0) + (sums[child * 4 + j] ?? 0);
    }
    if (n % 4096 === 0) {
      await new Promise<void>((r) => setTimeout(r, 0));
      if (!current()) return null;
    }
  }
  const output: number[] = [];
  const sampleData: number[] = [];
  let originals: number[] = [];
  const originalSample = (triangle: number, position: ProbeVector) => {
    const t = triangle * 36;
    const tag = packed[t + 7] ?? 0;
    if (tag >= 2) {
      const center = vector(packed, t);
      const normal = unit(subtract(position, center));
      return {
        position: center.map(
          (v, j) => v + normal[j as 0 | 1 | 2] * (packed[t + 3] ?? 0),
        ) as unknown as ProbeVector,
        normal,
        geometric: normal,
      };
    }
    const a = vector(packed, t);
    const b = subtract(vector(packed, t + 12), a);
    const c = subtract(vector(packed, t + 24), a);
    const v = subtract(position, a);
    const bb = dot(b, b);
    const cc = dot(c, c);
    const bc = dot(b, c);
    const den = bb * cc - bc * bc;
    const u = den > 1e-20 ? (dot(v, b) * cc - dot(v, c) * bc) / den : 1 / 3;
    const w = den > 1e-20 ? (dot(v, c) * bb - dot(v, b) * bc) / den : 1 / 3;
    const geometric = unit(cross(b, c));
    const raw = [0, 1, 2].map(
      (j) =>
        (packed[t + 4 + j] ?? 0) * (1 - u - w) +
        (packed[t + 16 + j] ?? 0) * u +
        (packed[t + 28 + j] ?? 0) * w,
    ) as unknown as ProbeVector;
    let normal = Math.hypot(...raw) > 1e-12 ? unit(raw) : geometric;
    if (dot(normal, geometric) < 0) normal = normal.map((v) => -v) as unknown as ProbeVector;
    return { position, normal, geometric };
  };

  let diffusePatches = 0;
  let mirrorProxies = 0;
  let collapsedClusters = 0;
  const emit = (
    a: ProbeVector,
    b: ProbeVector,
    c: ProbeVector,
    color: ProbeVector,
    material: number,
  ) => {
    const normal = unit(cross(subtract(b, a), subtract(c, a)));
    if (output.length / 60 >= maximumTriangles)
      throw Error(`Hemisphere proxy geometry exceeds ${maximumTriangles} triangles`);
    if (original) {
      for (let sample = 0; sample < 4; sample++) {
        if (material) {
          sampleData.push(...Array<number>(12).fill(0));
          continue;
        }
        const tri = originals[sample % originals.length] ?? 0;
        let position: ProbeVector;
        if (originals.length === 1) {
          const weights = [
            [0.6, 0.2, 0.2],
            [0.2, 0.6, 0.2],
            [0.2, 0.2, 0.6],
            [1 / 3, 1 / 3, 1 / 3],
          ][sample] as number[];
          position = [0, 1, 2].map(
            (j) =>
              a[j as 0 | 1 | 2] * (weights[0] ?? 0) +
              b[j as 0 | 1 | 2] * (weights[1] ?? 0) +
              c[j as 0 | 1 | 2] * (weights[2] ?? 0),
          ) as unknown as ProbeVector;
        } else {
          const t = tri * 36;
          position = [0, 1, 2].map(
            (j) =>
              ((packed[t + j] ?? 0) + (packed[t + 12 + j] ?? 0) + (packed[t + 24 + j] ?? 0)) / 3,
          ) as unknown as ProbeVector;
        }
        const point = originalSample(tri, position);
        sampleData.push(...point.position, 0.25, ...point.normal, 0, ...point.geometric, 0);
      }
    }
    output.push(
      ...a,
      material,
      ...b,
      0,
      ...c,
      0,
      ...normal,
      0,
      ...color,
      0,
      ...Array<number>(40).fill(0),
    );
    if (material) mirrorProxies++;
    else diffusePatches++;
  };
  const diffuse = async (positions: ProbeVector[], colors: ProbeVector[]) => {
    const stack = [{ positions, colors }];
    let processed = 0;
    while (stack.length) {
      if (++processed % 256 === 0) {
        await new Promise<void>((r) => setTimeout(r, 0));
        if (!current()) return false;
      }
      const item = stack.pop() as { positions: ProbeVector[]; colors: ProbeVector[] };
      const p = item.positions;
      const c = item.colors;
      if (mode === 'source') {
        emit(
          p[0] as V,
          p[1] as V,
          p[2] as V,
          [0, 1, 2].map((j) => ((c[0]?.[j] ?? 0) + (c[1]?.[j] ?? 0) + (c[2]?.[j] ?? 0)) / 3) as V,
          0,
        );
        continue;
      }
      const edges = [
        [0, 1, 2],
        [1, 2, 0],
        [2, 0, 1],
      ] as const;
      let edge: readonly [number, number, number] = edges[0];
      let longest = 0;
      for (const e of edges) {
        const distance = Math.hypot(...subtract(p[e[0]] as ProbeVector, p[e[1]] as ProbeVector));
        if (distance > longest) {
          longest = distance;
          edge = e;
        }
      }
      if (longest <= 1.5 * extent) {
        emit(
          p[0] as ProbeVector,
          p[1] as ProbeVector,
          p[2] as ProbeVector,
          [
            ((c[0] as ProbeVector)[0] + (c[1] as ProbeVector)[0] + (c[2] as ProbeVector)[0]) / 3,
            ((c[0] as ProbeVector)[1] + (c[1] as ProbeVector)[1] + (c[2] as ProbeVector)[1]) / 3,
            ((c[0] as ProbeVector)[2] + (c[1] as ProbeVector)[2] + (c[2] as ProbeVector)[2]) / 3,
          ],
          0,
        );
        continue;
      }
      const [a, b, d] = edge;
      const mid = midpoint(p[a] as ProbeVector, p[b] as ProbeVector);
      const col = midpoint(c[a] as ProbeVector, c[b] as ProbeVector);
      stack.push(
        {
          positions: [p[a] as ProbeVector, mid, p[d] as ProbeVector],
          colors: [c[a] as ProbeVector, col, c[d] as ProbeVector],
        },
        {
          positions: [mid, p[b] as ProbeVector, p[d] as ProbeVector],
          colors: [col, c[b] as ProbeVector, c[d] as ProbeVector],
        },
      );
    }
  };
  let ballCount = 0;
  let n = 0;
  let processed = 0;
  while (n < bvh.nodeCount) {
    const lo = vector(bounds, n * 8);
    const hi = vector(bounds, n * 8 + 4);
    const diagonal = subtract(hi, lo);
    const leaf = words[n * 8 + 7] ?? 0;
    if (
      mode !== 'source' &&
      mirror[n] &&
      (mirror[n] === 1 || !(leaf & 7)) &&
      Math.max(...diagonal) <= extent
    ) {
      if (original && mirror[n] === 2) {
        originals = [];
        let area = 0;
        const total = sums[n * 4 + 3] ?? 0;
        let slot = 0;
        for (let node = n; node < (words[n * 8 + 3] ?? 0) && slot < 4; node++) {
          if ((node - n) % 4096 === 0) {
            await new Promise<void>((r) => setTimeout(r, 0));
            if (!current()) return null;
          }
          const entry = words[node * 8 + 7] ?? 0;
          for (let k = 0; k < (entry & 7) && slot < 4; k++) {
            const tri = bvh.indices[(entry >>> 3) + k] ?? 0;
            const t = tri * 36;
            area +=
              Math.hypot(
                ...cross(
                  subtract(vector(packed, t + 12), vector(packed, t)),
                  subtract(vector(packed, t + 24), vector(packed, t)),
                ),
              ) * 0.5;
            while (slot < 4 && area >= (total * (slot + 0.5)) / 4) {
              originals.push(tri);
              slot++;
            }
          }
        }
        while (originals.length < 4) originals.push(originals.at(-1) ?? 0);
      }
      const material = mirror[n] === 1 ? 1 : 0;
      const color: ProbeVector = material
        ? [0, 0, 0]
        : ([0, 1, 2].map((j) =>
            Math.max(
              0,
              Math.min(1, (colors[n * 3 + j] ?? 0) / Math.max(1e-30, sums[n * 4 + 3] ?? 0)),
            ),
          ) as unknown as ProbeVector);
      const center = midpoint(lo, hi);
      const normal = unit(vector(sums, n * 4));
      const coherence = Math.hypot(...vector(sums, n * 4)) / Math.max(1e-30, sums[n * 4 + 3] ?? 0);
      const corners = Array.from(
        { length: 8 },
        (_, i): V => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]],
      );
      if (mode === 'patches' && coherence >= 0.9) {
        const t = unit(cross(Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], normal));
        const b = cross(normal, t);
        const ts = corners.map((p) => dot(subtract(p, center), t));
        const bs = corners.map((p) => dot(subtract(p, center), b));
        const point = (x: number, y: number): V => [
          center[0] + t[0] * x + b[0] * y,
          center[1] + t[1] * x + b[1] * y,
          center[2] + t[2] * x + b[2] * y,
        ];
        const p = [
          point(Math.min(...ts), Math.min(...bs)),
          point(Math.max(...ts), Math.min(...bs)),
          point(Math.max(...ts), Math.max(...bs)),
          point(Math.min(...ts), Math.max(...bs)),
        ];
        emit(p[0] as ProbeVector, p[1] as ProbeVector, p[2] as ProbeVector, color, material);
        emit(p[0] as ProbeVector, p[2] as ProbeVector, p[3] as ProbeVector, color, material);
      } else {
        for (const face of [
          [0, 2, 3, 1],
          [4, 5, 7, 6],
          [0, 1, 5, 4],
          [2, 6, 7, 3],
          [0, 4, 6, 2],
          [1, 3, 7, 5],
        ]) {
          emit(
            corners[face[0] as number] as ProbeVector,
            corners[face[1] as number] as ProbeVector,
            corners[face[2] as number] as ProbeVector,
            color,
            material,
          );
          emit(
            corners[face[0] as number] as ProbeVector,
            corners[face[2] as number] as ProbeVector,
            corners[face[3] as number] as ProbeVector,
            color,
            material,
          );
        }
      }
      collapsedClusters++;
      n = words[n * 8 + 3] ?? bvh.nodeCount;
    } else if (leaf & 7) {
      for (let k = 0; k < (leaf & 7); k++) {
        const t = (bvh.indices[(leaf >>> 3) + k] ?? 0) * 36;
        originals = [t / 36];
        if ((packed[t + 7] ?? 0) >= 2) {
          const center = vector(packed, t);
          const radius = packed[t + 3] ?? 0;
          const material = (packed[t + 7] ?? 0) % 2;
          const color = vector(packed, t + 8);
          const point = (lat: number, lon: number): ProbeVector => [
            center[0] + radius * Math.sin((lat * Math.PI) / 8) * Math.cos((lon * Math.PI) / 8),
            center[1] + radius * Math.cos((lat * Math.PI) / 8),
            center[2] + radius * Math.sin((lat * Math.PI) / 8) * Math.sin((lon * Math.PI) / 8),
          ];
          const face = async (a: ProbeVector, b: ProbeVector, c: ProbeVector) => {
            if (material) emit(a, b, c, [0, 0, 0], 1);
            else return await diffuse([a, b, c], [color, color, color]);
          };
          for (let lat = 0; lat < 8; lat++)
            for (let lon = 0; lon < 16; lon++) {
              const a = point(lat, lon);
              const b = point(lat + 1, lon);
              const c = point(lat + 1, lon + 1);
              const d = point(lat, lon + 1);
              if (lat < 7 && (await face(a, c, b)) === false) return null;
              if (lat > 0 && (await face(a, d, c)) === false) return null;
            }
          if (++ballCount % 4 === 0) {
            await new Promise<void>((r) => setTimeout(r, 0));
            if (!current()) return null;
          }
          continue;
        }
        const p = [vector(packed, t), vector(packed, t + 12), vector(packed, t + 24)];
        if (packed[t + 7] === 1)
          emit(
            p[0] as ProbeVector,
            p[1] as ProbeVector,
            p[2] as ProbeVector,
            mode === 'source'
              ? ([0, 1, 2].map(
                  (j) =>
                    ((packed[t + 8 + j] ?? 0) +
                      (packed[t + 20 + j] ?? 0) +
                      (packed[t + 32 + j] ?? 0)) /
                    3,
                ) as V)
              : [0, 0, 0],
            1,
          );
        else if (
          (await diffuse(p, [
            vector(packed, t + 8),
            vector(packed, t + 20),
            vector(packed, t + 32),
          ])) === false
        )
          return null;
      }
      n = words[n * 8 + 3] ?? bvh.nodeCount;
    } else n++;
    if (++processed % 128 === 0) {
      await new Promise<void>((r) => setTimeout(r, 0));
      if (!current()) return null;
    }
  }
  if (!current()) return null;
  return {
    patches: new Float32Array(output),
    samples: new Float32Array(sampleData),
    sourceTriangles: packed.length / 36,
    diffusePatches,
    mirrorProxies,
    collapsedClusters,
  };
}
