// Geometry-only experiment on closed, already validated meshes with flat
// materials. Merge connected coplanar pieces before the next operation.
import assert from 'node:assert/strict';
import { triangulateCap } from '../../src/geometry/compound-cap.ts';
import { indexGeometry } from '../../src/geometry/intermediate.ts';
import { boundary } from '../../src/geometry/solids/boundary.ts';
import { cartesian, corners, dot, edges, normal, offset } from '../../src/geometry/solids/exact.ts';

function regions({ vertices, faces, sources }) {
  const adjacent = new Map();
  for (const [i, t] of faces.entries()) for (const [a, b] of edges(t)) adjacent.set(`${a}/${b}`, i);
  const seen = new Set();
  const patches = [];
  const keep = new Set();
  for (const start of faces.keys()) {
    if (seen.has(start)) continue;
    const ref = sources[start];
    const tri = corners(vertices, faces[start]);
    const n = normal(tri);
    const group = new Set([start]);
    const next = new Map();
    for (const i of group) {
      seen.add(i);
      for (const [a, b] of edges(faces[i])) {
        const j = adjacent.get(`${b}/${a}`);
        const src = sources[j];
        const c = faces[j].find((id) => id !== a && id !== b);
        if (
          src.mesh === ref.mesh &&
          src.mesh.materialIds[src.face] === ref.mesh.materialIds[ref.face] &&
          dot(n, offset(vertices[c], tri[0])) === 0n
        ) {
          group.add(j);
        } else {
          assert(!next.has(a), 'Branched patch outline');
          next.set(a, b);
        }
      }
    }
    const rings = [];
    while (next.size) {
      const first = next.keys().next().value;
      const ring = [];
      let i = first;
      do {
        assert(next.has(i), 'Incomplete patch outline');
        ring.push(i);
        const j = next.get(i);
        next.delete(i);
        i = j;
      } while (i !== first);
      for (const [k, id] of ring.entries()) {
        const a = vertices[ring.at(k - 1)];
        const b = vertices[id];
        const c = vertices[ring[(k + 1) % ring.length]];
        if (normal([a, b, c]).some(Boolean)) keep.add(id);
        else assert(dot(offset(b, a), offset(c, b)) > 0n);
      }
      rings.push(ring);
    }
    patches.push({ rings, n, ref });
  }
  return { patches, keep };
}

function triangulate({ rings, n }, keep, xyz) {
  // Project along the largest normal component. Use cyclic axes so that
  // a positive projected turn has a positive component on the dropped axis.
  const abs = (x) => (x < 0n ? -x : x);
  const axis = [0, 1, 2].reduce((i, j) => (abs(n[i]) >= abs(n[j]) ? i : j));
  const point = (i) => [xyz[i][(axis + 1) % 3], xyz[i][(axis + 2) % 3]];
  const loops = rings
    .map((ring) => {
      const ids = ring.filter((id) => keep.has(id));
      const area = ids.reduce((sum, id, i) => {
        const [x, y] = point(id);
        const [u, v] = point(ids[(i + 1) % ids.length]);
        return sum + (x * v - y * u) / 2;
      }, 0);
      return { ids, area };
    })
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  const indices = [];
  const holes = [];
  for (const [i, loop] of loops.entries()) {
    if (i) holes.push(indices.length);
    indices.push(...loop.ids);
  }
  const flat = triangulateCap(
    indices.flatMap(point),
    holes,
    Math.abs(loops.reduce((v, r) => v + r.area, 0)),
  );
  const out = [];
  const rim = new Set();
  for (let i = 0; i < flat.length; i += 3) {
    const t = flat.slice(i, i + 3).map((k) => indices[k]);
    if (n[axis] < 0n) t.reverse();
    out.push(t);
    for (const [a, b] of edges(t)) {
      if (!rim.delete(`${b}/${a}`)) rim.add(`${a}/${b}`);
    }
  }
  // Check that every oriented boundary edge is preserved after removal
  // of straight-through points. The 3D boundary audit runs separately.
  for (const { ids } of loops)
    for (const [i, a] of ids.entries()) assert(rim.delete(`${a}/${ids[(i + 1) % ids.length]}`));
  assert.equal(rim.size, 0);
  return out;
}

export function compact(s) {
  const { patches, keep } = regions(s);
  const xyz = s.vertices.map(cartesian);
  const vertices = [...keep].map((i) => s.vertices[i]);
  const remap = new Map([...keep].map((id, i) => [id, i]));
  const faces = [];
  const materials = [];
  const ids = [];
  for (const patch of patches) {
    const { mesh, face } = patch.ref;
    const m = mesh.materialTable[mesh.materialIds[face]];
    assert(m);
    if (!materials.includes(m)) materials.push(m);
    for (const t of triangulate(patch, keep, xyz)) {
      assert(dot(normal(corners(s.vertices, t)), patch.n) > 0n, 'Reversed or collapsed exact face');
      faces.push(t.map((i) => remap.get(i)));
      ids.push(materials.indexOf(m));
    }
  }
  // New triangles cross old diagonals. Use fresh flat attributes for this
  // experiment only. No claim about arbitrary interpolated attributes.
  const count = 3 * faces.length;
  const mesh = indexGeometry(
    {
      positions: faces.flat().flatMap((i) => [...cartesian(vertices[i]), 1]),
      normals: Array(3 * count).fill(0),
      weights: Array(4 * count).fill(0),
      colors: Array(4 * count).fill(0),
      bones: Array(count).fill(0),
      materialTable: materials,
      materialIds: ids,
      primitives: [],
    },
    Array.from({ length: count }, () => ({ commandIndex: 0 })),
  );
  const sources = faces.map((t, face) => ({
    mesh,
    face,
    corners: corners(vertices, t),
    reversed: false,
  }));
  return { patches: patches.length, check: () => boundary(vertices, faces, sources) };
}

// Compare oriented region outlines independently of vertex IDs and of
// the starting point of each loop. Keep distinct holes and materials.
function outlines(s) {
  const { patches, keep } = regions(s);
  return patches
    .map(({ rings, ref: { mesh, face } }) => {
      const material = mesh.materialTable[mesh.materialIds[face]];
      const loops = rings
        .map((ring) => {
          const keys = ring.filter((i) => keep.has(i)).map((i) => s.vertices[i].join(','));
          const first = keys.indexOf(keys.reduce((a, b) => (a < b ? a : b)));
          return [...keys.slice(first), ...keys.slice(0, first)].join(';');
        })
        .sort();
      return JSON.stringify([material, loops]);
    })
    .sort();
}

export function verify(a, b) {
  const shapes = (s) => s.shells.map((shell) => [shell.depth, shell.genus]).sort();
  assert.deepEqual(shapes(a), shapes(b));
  assert.deepEqual(a.volume, b.volume);
  assert.deepEqual(outlines(a), outlines(b));
}
