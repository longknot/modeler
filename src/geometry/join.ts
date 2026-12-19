import { LEGACY_MATERIAL_ID, type SurfaceMaterial, snapshotMaterial } from '../materials/index.js';
import type { GeometryBuffers } from './types.js';

/** Export-only assembly. Playback submits parts independently and never joins them. */
export function joinGeometry(parts: readonly GeometryBuffers[]): GeometryBuffers {
  const count = parts.reduce((sum, part) => sum + part.bones.length, 0);
  const result = {
    positions: new Float32Array(count * 4),
    normals: new Float32Array(count * 3),
    colors: new Float32Array(count * 4),
    weights: new Float32Array(count * 4),
    bones: new Uint16Array(count),
  };
  const materials: SurfaceMaterial[] = [];
  const materialIds = parts.some((part) => part.materials !== undefined)
    ? new Uint32Array(count / 3).fill(LEGACY_MATERIAL_ID)
    : undefined;
  let offset = 0;
  for (const part of parts) {
    result.positions.set(part.positions, offset * 4);
    result.normals.set(part.normals, offset * 3);
    result.colors.set(part.colors, offset * 4);
    result.weights.set(part.weights, offset * 4);
    result.bones.set(part.bones, offset);
    if (materialIds && part.materialIds && part.materials) {
      part.materialIds.forEach((id, triangle) => {
        if (id !== LEGACY_MATERIAL_ID) materialIds[offset / 3 + triangle] = id + materials.length;
      });
      for (const material of part.materials) materials.push(snapshotMaterial(material));
    }
    offset += part.bones.length;
  }
  return materialIds ? { ...result, materials, materialIds } : result;
}
