import { expect, it } from 'vitest';
import { type MeshData, parseMesh, snapshotMeshResources } from '../../../src/meshes/index.js';
const bytes = (text: string) => new TextEncoder().encode(text);
const obj =
  'v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nvn 0 0 2\nf -4/-4/1 -3/-3/1 -2/-2/1 -1/-1/1\n';
const ascii =
  'solid original\nfacet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid original\n';
function mesh(text: string, format: 'obj' | 'stl' = 'obj') {
  const result = parseMesh(bytes(text), format);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.mesh;
}
function binary() {
  const data = new Uint8Array(134);
  data.set(bytes('solid binary'));
  const view = new DataView(data.buffer);
  view.setUint32(80, 1, true);
  view.setFloat32(108, 1, true);
  view.setFloat32(124, 1, true);
  return data;
}
it('[MSH-R001] decodes independent negative indices, supplied normals and UVs from a quad', () => {
  const m = mesh(obj);
  expect(m.positions.length).toBe(18);
  expect(m.uvs?.length).toBe(12);
  for (let i = 0; i < m.normals.length; i += 3)
    expect([...m.normals.slice(i, i + 3)]).toEqual([0, 0, 1]);
  for (let i = 0; i < m.positions.length / 3; i++) {
    expect(m.uvs?.[i * 2]).toBe(m.positions[i * 3]);
    expect(m.uvs?.[i * 2 + 1]).toBe(m.positions[i * 3 + 1]);
  }
  expect(mesh('v 0 0 0\nv 2 0 0\nv 2 2 0\nv 1 1 0\nv 0 2 0\nf 1 2 3 4 5').positions.length).toBe(
    27,
  );
  expect(mesh('v 0 0 0 2\nv 2 0 0 2\nv 0 2 0 2\nf 1 2 3').positions[3]).toBe(1);
});
it('[MSH-R001] rejects malformed, mixed-UV, degenerate, self-intersecting and nonplanar OBJ', () => {
  for (const source of [
    '',
    'v NaN 0 0',
    obj.replace(' -1/-1/1', ' 0/1/1'),
    obj.replace(' -1/-1/1', ' 99/1/1'),
    obj.replace(' -1/-1/1', ' -1'),
    obj.replace('vn 0 0 2', 'vn 0 0 0'),
    `${obj}l 1 2`,
    obj.replace('v 0 1 0', 'v 0 1 .1'),
    'v 0 0 0\nv 1 1 0\nv 0 1 0\nv 1 0 0\nf 1 2 3 4',
    'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3 1',
  ])
    expect(parseMesh(bytes(source), 'obj').ok, source).toBe(false);
  expect(
    mesh(`# comment\n${obj}mtllib missing.mtl\nusemtl ignored\ng GROUP\ns off\n`).positions.length,
  ).toBe(18);
});
it('[MSH-R002] handles ASCII and solid-prefixed binary STL with derived face normals', () => {
  expect(
    mesh(
      'solid T\nfacet normal 0 0 0 outer loop vertex 0 0 0 vertex 1 0 0 vertex 0 1 0 endloop endfacet\nendsolid T',
      'stl',
    ).positions.length,
  ).toBe(9);
  expect([...mesh(ascii, 'stl').normals]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const data = binary();
  const result = parseMesh(data, 'stl');
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect([...result.mesh.positions]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const offset = new Uint8Array(data.length + 9);
  offset.set(data, 9);
  expect(parseMesh(offset.subarray(9), 'stl')).toEqual(result);
  expect(parseMesh(data.subarray(0, 133), 'stl').ok).toBe(false);
  expect(parseMesh(bytes(ascii.replace('vertex 0 1 0', 'vertex 1 0 0')), 'stl').ok).toBe(false);
  expect(parseMesh(bytes(`${ascii}facet normal 0 0 1`), 'stl').ok).toBe(false);
});
it('[MSH-R003] snapshots arrays and bounds names, numeric data and resource counts', () => {
  const original = mesh(obj);
  const expected = original.positions[0];
  const copied = snapshotMeshResources({ A: original });
  original.positions[0] = 100;
  original.uvs?.fill(0.5);
  expect(copied.A?.positions[0]).toBe(expected);
  expect(copied.A?.positions[0]).not.toBe(100);
  expect(copied.A?.uvs?.[0]).not.toBe(0.5);
  const special = snapshotMeshResources(
    Object.fromEntries([
      ['__proto__', mesh(obj)],
      ['constructor', mesh(obj)],
    ]),
  );
  expect(Object.keys(special)).toEqual(['__proto__', 'constructor']);
  expect(() =>
    snapshotMeshResources(
      Object.fromEntries(Array.from({ length: 17 }, (_, i) => [String(i), mesh(obj)])),
    ),
  ).toThrow();
  expect(() =>
    snapshotMeshResources({ bad: { ...mesh(obj), normals: new Float32Array(18) } }),
  ).toThrow();
  expect(parseMesh(new Uint8Array(16 * 1024 * 1024 + 1), 'obj')).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MSH-E002' }],
  });
  const tooMany = new Uint8Array(84 + 50 * 100001);
  new DataView(tooMany.buffer).setUint32(80, 100001, true);
  expect(parseMesh(tooMany, 'stl')).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MSH-E002' }],
  });
  const nonunit: MeshData = {
    positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: Float32Array.from([0, 0, 5, 0, 0, 5, 0, 0, 5]),
  };
  expect(snapshotMeshResources({ N: nonunit }).N?.normals[2]).toBe(1);
});

it('[MSH-R001] [MSH-R003] budgets actual output for a collinear face at the triangle limit', () => {
  const header = 'v 0 0 0\nv .5 0 0\nv 1 0 0\nv 0 1 0\n';
  const tail = 'f 1 2 3 4\n';
  const count = mesh(header + tail).positions.length / 9;
  const result = parseMesh(bytes(header + 'f 1 3 4\n'.repeat(100000 - count) + tail), 'obj');
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.mesh.positions.length / 9).toBe(100000);
}, 20000);

it('[MSH-R001] preserves winding and mixed supplied/generated normals with OBJ continuations', () => {
  const source = '\uFEFFv 0 0 0\nv 0 1 0\nv 1 0 0\nvn 0 1 0\nf 1//1 2 \\\n3 # mixed normals';
  const result = mesh(source);
  expect([...result.positions]).toEqual([0, 0, 0, 0, 1, 0, 1, 0, 0]);
  expect([...result.normals]).toEqual([0, 1, 0, 0, 0, -1, 0, 0, -1]);
  for (const invalid of [
    'f 1 2 3\nv 0 0 0\nv 1 0 0\nv 0 1 0',
    obj.replace('-1/-1/1', '1.5/1/1'),
    obj.replace('vt 0 0', 'vt 0 0 1'),
    obj.replace('v 0 0 0', 'v 0 0 0 1 1 1'),
    obj.replace('v 0 0 0', 'v 0 0 0 0'),
    obj.replace('v 0 0 0', 'v 1000001 0 0'),
  ])
    expect(parseMesh(bytes(invalid), 'obj').ok, invalid).toBe(false);
});
it('[MSH-R002] rejects nonfinite binary data and ignores finite normals and attribute colors', () => {
  const data = binary();
  const view = new DataView(data.buffer);
  view.setFloat32(84, 99, true);
  view.setUint16(132, 0xffff, true);
  expect(parseMesh(data, 'stl')).toMatchObject({
    ok: true,
    mesh: { normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]) },
  });
  view.setFloat32(84, Number.POSITIVE_INFINITY, true);
  expect(parseMesh(data, 'stl').ok).toBe(false);
  view.setFloat32(84, 0, true);
  view.setFloat32(96, Number.NaN, true);
  expect(parseMesh(data, 'stl').ok).toBe(false);
  expect(parseMesh(bytes(ascii.replace('vertex 0 1 0', 'vertex 0 1e309 0')), 'stl').ok).toBe(false);
});
it('[MSH-R003] rejects empty/long names, malformed attribute buffers and aggregate source triangle overflow', () => {
  for (const name of ['', 'A'.repeat(257)])
    expect(() => snapshotMeshResources({ [name]: mesh(obj) })).toThrow('mesh resource');
  expect(() =>
    snapshotMeshResources({ Bad: { ...mesh(obj), uvs: new Float32Array(2) } }),
  ).toThrow();
  expect(() =>
    snapshotMeshResources({ Bad: { ...mesh(obj), positions: new Float32Array(18) } }),
  ).toThrow();
  const one = mesh('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3');
  const large = { positions: new Float32Array(100000 * 9), normals: new Float32Array(100000 * 9) };
  for (let i = 0; i < 100000; i++) {
    large.positions.set(one.positions, i * 9);
    large.normals.set(one.normals, i * 9);
  }
  expect(() => snapshotMeshResources({ A: large, B: large, C: one })).toThrow('budget');
}, 20000);
