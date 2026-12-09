/** Assign a private fixture material on a freshly packed, triangle-only model prefix.
 * GeometryBuffers and the appended diffuse studio/panels remain unchanged. */
export function applyReflectiveModel(packed: Float32Array, triangles: number): void {
  if (!Number.isInteger(triangles) || triangles < 0 || triangles > packed.length / 36)
    throw Error('Reflective model triangle range is out of bounds');
  for (let triangle = 0; triangle < triangles; triangle++) {
    if ((packed[triangle * 36 + 7] ?? 0) >= 2)
      throw Error('Reflective mesh prefix must contain triangles only');
  }
  for (let vertex = 0; vertex < triangles * 3; vertex++) {
    packed[vertex * 12 + 7] = 1;
    packed.fill(0.95, vertex * 12 + 8, vertex * 12 + 11);
  }
}
