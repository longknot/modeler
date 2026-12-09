import type { GeometryBuffers } from '../geometry/types.js';
import { LEGACY_MATERIAL_ID } from '../materials/index.js';
import { inverse } from './projection.js';
import { RenderError, type RenderFrame } from './types.js';

function bounded(array: ArrayLike<number>): void {
  for (let i = 0; i < array.length; i++)
    if (!Number.isFinite(array[i]) || Math.abs(array[i] ?? 0) > 1e6)
      throw new RenderError(
        'RND-E008',
        'Mapped raster components require absolute values <= 1000000',
      );
}
export function validateMappedGeometry(geometry: GeometryBuffers): void {
  for (const array of [geometry.positions, geometry.normals, geometry.colors, geometry.weights])
    bounded(array);
  if (geometry.materials?.some((m) => m.ior < 1 || m.ior > 4))
    throw new RenderError('RND-E008', 'Mapped raster IOR must be in [1, 4]');
}
export function validateMappedFrame(frame: RenderFrame): Float32Array {
  bounded(frame.cameraPosition ?? []);
  for (const bone of frame.bones ?? []) bounded(bone);
  for (const light of frame.lights ?? []) {
    bounded(light.position);
    bounded(light.color);
  }
  return inverse(frame.viewProjection);
}
export function mappedMaterialVertices(geometry: GeometryBuffers): Float32Array {
  const result = new Float32Array(geometry.bones.length * 12);
  for (let vertex = 0; vertex < geometry.bones.length; vertex++) {
    const id = geometry.materialIds?.[Math.floor(vertex / 3)] ?? LEGACY_MATERIAL_ID;
    const material = id === LEGACY_MATERIAL_ID ? undefined : geometry.materials?.[id];
    result.set(
      material
        ? [
            ...material.baseColor,
            material.reflectivity,
            ...material.emission,
            material.metallicity,
            material.glossiness,
            material.transmission,
            material.ior,
            1,
          ]
        : [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.5, 0],
      vertex * 12,
    );
  }
  return result;
}
