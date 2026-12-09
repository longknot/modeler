import {
  LEGACY_MATERIAL_ID,
  MaterialError,
  type SurfaceMaterial,
  snapshotMaterial,
} from '../materials/index.js';
import type { AnalyticPrimitive } from './primitives.js';
import type { GeometryBuffers } from './types.js';

export function snapshotMaterialData(
  buffers: Pick<GeometryBuffers, 'materials' | 'materialIds'>,
  triangleCount: number,
  primitives: readonly AnalyticPrimitive[] | undefined,
): Pick<GeometryBuffers, 'materials' | 'materialIds'> {
  function invalid(message: string): never {
    throw new MaterialError('MAT-E003', message);
  }
  const { materials, materialIds } = buffers;
  if (materials === undefined && materialIds === undefined) {
    if (primitives?.some((p) => p.materialId !== undefined && p.materialId !== LEGACY_MATERIAL_ID))
      invalid('BALL material ID requires a table');
    return {};
  }
  if (
    !Number.isInteger(triangleCount) ||
    !Array.isArray(materials) ||
    materials.length > LEGACY_MATERIAL_ID ||
    !(materialIds instanceof Uint32Array) ||
    materialIds.length !== triangleCount
  )
    invalid('Material table and Uint32 triangle references must match complete triangles');
  const table: SurfaceMaterial[] = Array.from(materials, snapshotMaterial);
  for (const id of materialIds)
    if (id !== LEGACY_MATERIAL_ID && id >= table.length)
      invalid('Material ID is outside its table');
  for (const p of primitives ?? []) {
    const id = materialIds[p.firstTriangle];
    if (id === undefined) invalid('Missing BALL material range');
    if (
      id === LEGACY_MATERIAL_ID
        ? p.materialId !== undefined && p.materialId !== LEGACY_MATERIAL_ID
        : p.materialId !== id
    )
      invalid('BALL material ID must match its fallback');
    for (let t = p.firstTriangle; t < p.firstTriangle + p.triangleCount; t++)
      if (materialIds[t] !== id) invalid('BALL fallback must have one material');
  }
  return { materials: table, materialIds: materialIds.slice() };
}

export function equalMaterialData(
  a: Pick<GeometryBuffers, 'materials' | 'materialIds'>,
  b: Pick<GeometryBuffers, 'materials' | 'materialIds'>,
): boolean {
  if ((a.materials === undefined) !== (b.materials === undefined)) return false;
  return (
    JSON.stringify(a.materials) === JSON.stringify(b.materials) &&
    (a.materialIds?.length ?? 0) === (b.materialIds?.length ?? 0) &&
    (a.materialIds?.every((id, i) => id === b.materialIds?.[i]) ?? true)
  );
}
