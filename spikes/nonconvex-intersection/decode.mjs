export function decode(glb) {
  // Read the indexed buffers of this embedded Modeler export directly.
  const bytes = Uint8Array.from(atob(glb), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const length = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const start = 28 + length;
  const position = doc.accessors[0];
  const records = doc.bufferViews[position.bufferView];
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const offset = start + (records.byteOffset ?? 0) + i * records.byteStride;
    const coord = (k) => view.getFloat32(offset + 4 * k, true);
    return [coord(0), -coord(2), coord(1)];
  });
  const faces = [];
  let volume = 0;
  for (const group of doc.meshes[0].primitives) {
    const accessor = doc.accessors[group.indices];
    const offset =
      start + (doc.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const index = new Uint32Array(bytes.buffer, offset, accessor.count);
    const color =
      doc.materials[group.material].pbrMetallicRoughness.baseColorFactor[0] > 0.5 ? 1 : 0;
    for (let i = 0; i < index.length; i += 3) {
      const a = vertices[index[i]];
      const b = vertices[index[i + 1]];
      const c = vertices[index[i + 2]];
      faces.push([color, a, b, c]);
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  }
  // The boundary of the orange triangles is the actual seam. A nonplanar
  // cutter can also contribute vertices in the interior of its surface.
  const edges = new Map();
  for (const [color, a, b, c] of faces) {
    if (!color) continue;
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const pair = [u.join(), v.join()].sort();
      const id = pair.join('/');
      if (!edges.delete(id)) edges.set(id, pair);
    }
  }
  const adj = new Map();
  for (const [a, b] of edges.values()) {
    for (const [u, v] of [
      [a, b],
      [b, a],
    ]) {
      if (!adj.has(u)) adj.set(u, []);
      adj.get(u).push(v);
    }
  }
  let loops = 0;
  const seen = new Set();
  for (const v of adj.keys()) {
    if (seen.has(v)) continue;
    loops++;
    const stack = [v];
    while (stack.length) {
      const u = stack.pop();
      if (seen.has(u)) continue;
      seen.add(u);
      stack.push(...adj.get(u));
    }
  }
  return { faces, volume, bytes, segments: edges.size, loops };
}
