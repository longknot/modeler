// Fixture-only bridge. The sources are closed, disjoint, non-nested shells,
// each with one named material. The three scenes draw at identity.
import assert from 'node:assert/strict';

function orient({ indices, positions }) {
  const edges = new Map();
  const graph = Array.from({ length: indices.length / 3 }, () => []);
  for (let i = 0; i < indices.length; i++) {
    const f = Math.floor(i / 3);
    const a = indices[i];
    const b = indices[3 * f + ((i + 1) % 3)];
    const k = Math.min(a, b) * positions.length + Math.max(a, b);
    const other = edges.get(k);
    if (!other) edges.set(k, { f, a });
    else {
      const flip = a === other.a;
      graph[f].push([other.f, flip]);
      graph[other.f].push([f, flip]);
      edges.delete(k);
    }
  }
  assert.equal(edges.size, 0);
  const flips = [];
  for (const start of graph.keys()) {
    if (flips[start] !== undefined) continue;
    const group = [start];
    flips[start] = false;
    let volume = 0;
    for (const f of group) {
      const [x, y, z] = positions[indices[3 * f]];
      const [u, v, w] = positions[indices[3 * f + 1]];
      const [a, b, c] = positions[indices[3 * f + 2]];
      volume +=
        (flips[f] ? -1 : 1) * (x * (v * c - w * b) + y * (w * a - u * c) + z * (u * b - v * a));
      for (const [next, reverse] of graph[f]) {
        const flag = flips[f] !== reverse;
        if (flips[next] === undefined) {
          flips[next] = flag;
          group.push(next);
        } else assert.equal(flips[next], flag);
      }
    }
    assert(volume !== 0);
    if (volume < 0) for (const f of group) flips[f] = !flips[f];
  }
  return flips;
}

export function bridge({ Mesh, Manifold }, { allowEmpty = false } = {}) {
  const allocated = [];
  const materials = new Map();
  function keep(value) {
    allocated.push(value);
    assert.equal(value.status().value, 0);
    assert(value.numTri() > 0 || allowEmpty);
    return value;
  }
  function prepare(mesh) {
    const flags = orient(mesh);
    const { indices, positions, normals, colors, weights } = mesh;
    assert.equal(mesh.materialTable.length, 1);
    assert(mesh.materialIds.every((id) => id === 0));
    const id = Manifold.reserveIDs(1);
    materials.set(id, mesh.materialTable[0]);
    // Keep a separate property vertex per corner and share its topology explicitly.
    const first = new Map();
    const from = [];
    const to = [];
    const triVerts = new Uint32Array(indices.length);
    const vertProperties = new Float32Array(indices.length * 14);
    for (let i = 0; i < indices.length; i++) {
      const key = indices[i];
      if (first.has(key)) {
        from.push(i);
        to.push(first.get(key));
      } else first.set(key, i);
      const flip = flags[Math.floor(i / 3)];
      triVerts[i] = flip ? i + 2 - 2 * (i % 3) : i;
      vertProperties.set(positions[key], 14 * i);
      for (let k = 0; k < 3; k++)
        vertProperties[14 * i + 3 + k] = normals[i * 3 + k] * (flip ? -1 : 1);
      for (let k = 0; k < 4; k++) {
        vertProperties[14 * i + 6 + k] = colors[4 * i + k];
        vertProperties[14 * i + 10 + k] = weights[4 * i + k];
      }
    }
    return keep(
      new Manifold(
        new Mesh({
          numProp: 14,
          vertProperties,
          triVerts,
          mergeFromVert: Uint32Array.from(from),
          mergeToVert: Uint32Array.from(to),
          runIndex: new Uint32Array([0, indices.length]),
          runOriginalID: new Uint32Array([id]),
        }),
      ),
    );
  }
  function combine(op, a, b) {
    const method = op === 'intersect' ? 'intersection' : op;
    return keep(Manifold[method](a, b));
  }
  function buffers(s, frame) {
    assert.equal(frame.scale, 1);
    assert(frame.position.every((x) => x === 0));
    assert(frame.orientation[3] === 1);
    const m = s.getMesh(0);
    const { triVerts: ids, vertProperties: p, numProp } = m;
    assert.equal(numProp, 14);
    const n = ids.length;
    const positions = new Float32Array(n * 4);
    const normals = new Float32Array(n * 3);
    const colors = new Float32Array(n * 4);
    const weights = new Float32Array(n * 4);
    const materialIds = new Uint32Array(n / 3);
    const table = [];
    for (const [r, id] of m.runOriginalID.entries()) {
      const mat = materials.get(id);
      assert(mat);
      let j = table.indexOf(mat);
      if (j === -1) j = table.push(mat) - 1;
      materialIds.fill(j, m.runIndex[r] / 3, m.runIndex[r + 1] / 3);
    }
    for (let i = 0; i < n; i++) {
      const j = ids[i] * numProp;
      for (let k = 0; k < 3; k++) positions[i * 4 + k] = p[j + k];
      positions[i * 4 + 3] = 1;
      for (let k = 0; k < 4; k++) {
        colors[i * 4 + k] = p[j + 6 + k];
        weights[i * 4 + k] = p[j + 10 + k];
      }
      const len = Math.hypot(p[j + 3], p[j + 4], p[j + 5]);
      for (let k = 0; k < 3; k++) normals[i * 3 + k] = p[j + 3 + k] / (len || 1);
    }
    // Use the geometric normal for absent or inward attributes, as in solidBuffers.
    for (let i = 0; i < n; i += 3) {
      const a = i * 4;
      const u = positions[a + 4] - positions[a];
      const v = positions[a + 5] - positions[a + 1];
      const w = positions[a + 6] - positions[a + 2];
      const x = positions[a + 8] - positions[a];
      const y = positions[a + 9] - positions[a + 1];
      const z = positions[a + 10] - positions[a + 2];
      const nx = v * z - w * y;
      const ny = w * x - u * z;
      const nz = u * y - v * x;
      const len = Math.hypot(nx, ny, nz);
      assert(len > 0, 'Zero geometric normal on export');
      for (let j = 3 * i; j < 3 * i + 9; j += 3) {
        if (normals[j] * nx + normals[j + 1] * ny + normals[j + 2] * nz <= 0) {
          normals[j] = nx / len;
          normals[j + 1] = ny / len;
          normals[j + 2] = nz / len;
        }
      }
    }
    return {
      positions,
      normals,
      colors,
      weights,
      bones: new Uint16Array(n),
      materials: table,
      materialIds,
    };
  }
  return {
    prepare,
    combine,
    buffers,
    dispose() {
      for (const s of allocated) s.delete();
      allocated.length = 0;
      materials.clear();
    },
  };
}
