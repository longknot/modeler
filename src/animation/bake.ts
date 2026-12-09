import type { GeometryBuffers } from '../geometry/index.js';

/** Export-only CPU work. The retained mesh stays immutable. Normals are recomputed by STL. */
export function bakePose(
  buffers: GeometryBuffers,
  bones: readonly Float32Array[],
): GeometryBuffers {
  const positions = buffers.positions.slice();
  for (let vertex = 0; vertex < buffers.bones.length; vertex++) {
    const bone = buffers.bones[vertex] ?? 0;
    if (bone === 0) continue;
    const matrix = bones[bone];
    if (matrix === undefined) throw new Error('Missing retained pose matrix');
    const p = vertex * 4;
    const x = buffers.positions[p] ?? 0;
    const y = buffers.positions[p + 1] ?? 0;
    const z = buffers.positions[p + 2] ?? 0;
    for (let axis = 0; axis < 3; axis++)
      positions[p + axis] =
        (matrix[axis] ?? 0) * x +
        (matrix[4 + axis] ?? 0) * y +
        (matrix[8 + axis] ?? 0) * z +
        (matrix[12 + axis] ?? 0);
  }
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
