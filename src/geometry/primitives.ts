import type { Vec3, Vec4 } from '../ir/index.js';
import { BONE_CAP } from './constants.js';

/** Analytic data is in the same pre-bone coordinate space as its mesh fallback. */
export interface BallPrimitive {
  readonly materialId?: number;
  readonly kind: 'ball';
  readonly center: Vec3;
  readonly radius: number;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone: number;
  readonly firstTriangle: number;
  readonly triangleCount: number;
}
export type AnalyticPrimitive = BallPrimitive;

/** Snapshot untrusted optional metadata; backends translate errors to their own area code. */
export function snapshotPrimitives(
  value: unknown,
  triangleCount: number,
): readonly AnalyticPrimitive[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw Error('Geometry primitives must be an array');
  if (!value.length) return undefined;
  let end = 0;
  const tuple = (value: unknown, size: number): number[] => {
    if (
      !Array.isArray(value) ||
      value.length !== size ||
      !Array.from(value).every((v) => typeof v === 'number' && Number.isFinite(Math.fround(v)))
    )
      throw Error('Primitive attributes must be finite Float32 tuples');
    return value.slice() as number[];
  };
  return Array.from(value).map((item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item))
      throw Error('Invalid primitive record');
    const p = item as Record<string, unknown>;
    if (p.kind !== 'ball') throw Error('Unknown analytic primitive');
    if (
      p.materialId !== undefined &&
      (typeof p.materialId !== 'number' ||
        !Number.isInteger(p.materialId) ||
        p.materialId < 0 ||
        p.materialId > 0xffffffff)
    )
      throw Error('Invalid BALL material ID');
    const center = tuple(p.center, 3) as unknown as Vec3;
    const color = tuple(p.color, 4) as unknown as Vec4;
    const weight = tuple(p.weight, 4) as unknown as Vec4;
    if (
      typeof p.radius !== 'number' ||
      !Number.isFinite(Math.fround(p.radius)) ||
      Math.fround(p.radius) <= 0
    )
      throw Error('Ball radius must be finite and positive');
    const radius = p.radius;
    if (
      center.some(
        (v) =>
          !Number.isFinite(Math.fround(v + radius)) || !Number.isFinite(Math.fround(v - radius)),
      )
    )
      throw Error('Ball bounds must be finite');
    if (typeof p.bone !== 'number' || !Number.isInteger(p.bone) || p.bone < 0 || p.bone >= BONE_CAP)
      throw Error('Invalid primitive bone');
    if (
      typeof p.firstTriangle !== 'number' ||
      !Number.isSafeInteger(p.firstTriangle) ||
      p.firstTriangle < end ||
      typeof p.triangleCount !== 'number' ||
      !Number.isSafeInteger(p.triangleCount) ||
      p.triangleCount <= 0 ||
      p.firstTriangle + p.triangleCount > triangleCount
    )
      throw Error('Primitive fallback ranges must be disjoint and in bounds');
    end = p.firstTriangle + p.triangleCount;
    return {
      kind: 'ball',
      center,
      radius,
      color,
      weight,
      ...(p.materialId === undefined ? {} : { materialId: p.materialId as number }),
      bone: p.bone,
      firstTriangle: p.firstTriangle,
      triangleCount: p.triangleCount,
    };
  });
}
export function equalPrimitives(
  a: readonly AnalyticPrimitive[] | undefined,
  b: readonly AnalyticPrimitive[] | undefined,
): boolean {
  if ((a?.length ?? 0) !== (b?.length ?? 0)) return false;
  return (a ?? []).every((p, i) => {
    const q = b?.[i];
    return (
      q !== undefined &&
      p.kind === q.kind &&
      p.materialId === q.materialId &&
      Object.is(p.radius, q.radius) &&
      p.bone === q.bone &&
      p.firstTriangle === q.firstTriangle &&
      p.triangleCount === q.triangleCount &&
      p.center.every((v, j) => Object.is(v, q.center[j])) &&
      p.color.every((v, j) => Object.is(v, q.color[j])) &&
      p.weight.every((v, j) => Object.is(v, q.weight[j]))
    );
  });
}
