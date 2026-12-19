import type { GeometryBuffers } from '../geometry/index.js';
import { joinGeometry } from '../geometry/join.js';

/** Export-only CPU work. The retained mesh stays immutable. Normals are recomputed by STL. */
export function bakePose(
  buffers: GeometryBuffers,
  bones: readonly Float32Array[],
): GeometryBuffers {
  const positions = buffers.positions.slice();
  applyPose(positions, buffers.bones, bones);
  // Export-only mesh: arbitrary host bone matrices need not preserve spheres.
  return {
    positions,
    ...(buffers.materials === undefined
      ? {}
      : { materials: buffers.materials, materialIds: buffers.materialIds as Uint32Array }),
    normals: buffers.normals,
    colors: buffers.colors,
    weights: buffers.weights,
    bones: buffers.bones,
  };
}

/** Snapshot current parts, including the latest dynamic sample, without touching retained storage. */
export function snapshotPose(
  parts: readonly GeometryBuffers[],
  bones: readonly Float32Array[],
): GeometryBuffers {
  const result = joinGeometry(parts);
  applyPose(result.positions, result.bones, bones, result.normals);
  result.bones.fill(0);
  return result;
}

function applyPose(
  positions: Float32Array,
  bindings: Uint16Array,
  bones: readonly Float32Array[],
  normals?: Float32Array,
): void {
  for (let vertex = 0; vertex < bindings.length; vertex++) {
    const bone = bindings[vertex] ?? 0;
    if (bone === 0) continue;
    const matrix = bones[bone];
    if (matrix === undefined) throw new Error('Missing retained pose matrix');
    const p = vertex * 4;
    const x = positions[p] ?? 0;
    const y = positions[p + 1] ?? 0;
    const z = positions[p + 2] ?? 0;
    for (let axis = 0; axis < 3; axis++)
      positions[p + axis] =
        (matrix[axis] ?? 0) * x +
        (matrix[4 + axis] ?? 0) * y +
        (matrix[8 + axis] ?? 0) * z +
        (matrix[12 + axis] ?? 0);
    if (normals) {
      const n = vertex * 3;
      const nx = normals[n] ?? 0;
      const ny = normals[n + 1] ?? 0;
      const nz = normals[n + 2] ?? 0;
      // Retained transforms have uniform scale, so normalizing the linear part suffices.
      const component = (i: number) =>
        (matrix[i] ?? 0) * nx + (matrix[i + 4] ?? 0) * ny + (matrix[i + 8] ?? 0) * nz;
      const a = component(0);
      const b = component(1);
      const c = component(2);
      const length = Math.hypot(a, b, c) || 1;
      normals[n] = a / length;
      normals[n + 1] = b / length;
      normals[n + 2] = c / length;
    }
  }
}
