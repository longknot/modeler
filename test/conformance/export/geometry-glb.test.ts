import { createRequire } from 'node:module';
import { expect, it, vi } from 'vitest';
import { glbLength } from '../../../src/export/glb.js';
import {
  type GeometryBuffers,
  compileGeometry,
  compileGeometryAsync,
  createModeler,
  exportGLB,
} from '../../../src/index.js';
import { LEGACY_MATERIAL_ID, resolveMaterial } from '../../../src/materials/index.js';
import { expectReference, reference } from '../animation/retained-helpers.js';
import { EMPTY_GEOMETRY_SOURCE, expectModelerError, fakeBackend } from '../api/helpers.js';
import { geometry, parseStl } from './helpers.js';

const validator = createRequire(import.meta.url)('gltf-validator') as {
  validateBytes(
    bytes: Uint8Array,
  ): Promise<{ issues: { numErrors: number; numWarnings: number; messages: unknown[] } }>;
};
async function validate(bytes: Uint8Array) {
  const { issues } = await validator.validateBytes(bytes);
  expect([issues.numErrors, issues.numWarnings], JSON.stringify(issues.messages)).toEqual([0, 0]);
}
const triangle = 'VERTEX {} VERTEX {x 1} VERTEX {y 1}';
const motion = 'rule MOVE fps 1 {FRAME {} FRAME {x 2 ry 90}}';
const source = `startshape S
duration 1
param int Size = 1 [1,3]
rule S : MOVE {s $Size ${triangle}}
${motion}`;
const mixed = `startshape S
duration 1
rule S {ARM {} PULSE {x 5} TAIL {x 8}}
rule ARM : MOVE {MATERIAL {metallicity .2} ${triangle}}
rule PULSE : CHANGE dynamic {${triangle}}
rule CHANGE fps 1 {FRAME {} FRAME {R .5 y 2}}
rule TAIL {MATERIAL {metallicity .8} ${triangle}}
${motion}`;

it('[API-R038] samples headless scenes like a view', () => {
  const params = { Size: 2 };
  const view = createModeler({ backend: fakeBackend(), params });
  expect(view.compile(source).ok).toBe(true);
  for (const time of [-1, 0, 0.5, 1, 2]) {
    view.seek(time);
    const result = compileGeometry(source, { params, time });
    expect(result).toEqual({
      ok: true,
      geometry: view.getGeometry(),
      anchors: [],
      diagnostics: [],
    });
    expectReference(
      view.getGeometry(),
      reference(source.replace('1 [1,3]', '2 [1,3]'), Math.min(1, Math.max(0, time))),
    );
  }
  expect(compileGeometry(source)).toEqual(compileGeometry(source, { time: 0 }));
  const ball = compileGeometry('startshape S\nrule S {BALL {}}');
  expect(ball.geometry?.primitives).toBeUndefined();
  expect(ball.geometry?.bones.length).toBeGreaterThan(0);
  view.dispose();
});

it('[API-R038] forwards local modules, meshes and font resources', () => {
  const options = {
    resolver: {
      resolve: (name: string) =>
        name === 'glyph' ? 'rule P {GLYPHS("local", "A") CAP}' : undefined,
    },
    meshes: {
      panel: {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      },
    },
    fonts: {
      local: {
        outline: () =>
          [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          ] as const,
      },
    },
  };
  const input = 'startshape MAIN\nimport "glyph"\nrule MAIN { MESH("panel") LINETO(P) {z 1} }';
  const result = compileGeometry(input, options);
  expect(result.diagnostics).toEqual([]);
  expect(result.geometry?.bones.length).toBeGreaterThan(3);
  const view = createModeler({ ...options, backend: fakeBackend() });
  expect(view.compile(input).ok).toBe(true);
  expect(result.geometry).toEqual(view.getGeometry());
  view.dispose();
});

it('[API-R076] samples detached anchors alongside geometry, including anchor-only scenes', async () => {
  const layout = 'startshape S\nrule S { ANCHOR["gate"] {x 1} ANCHOR["gate"] {x 2} }';
  const model = `startshape S
import "arm"
duration 1
param int Size = 1 [1,3]
rule S : MOVE { ARM["arm"] {s $Size} }
${motion}`;
  const resolve = vi.fn(() => `rule ARM { ANCHOR["tip"] {x 1} ${triangle} }`);
  const options = { resolver: { resolve }, params: { Size: 2 } };
  const view = createModeler({ ...options, backend: fakeBackend() });
  expect(view.compile(model).ok).toBe(true);
  for (const compile of [compileGeometry, compileGeometryAsync]) {
    const empty = await compile(layout);
    expect(empty.geometry?.positions).toHaveLength(0);
    expect(empty.anchors).toMatchObject([
      { name: 'gate', index: 0, position: [1, 0, 0] },
      { name: 'gate', index: 1, position: [2, 0, 0] },
    ]);
    expect((await compile(source)).anchors).toEqual([]);
    for (const time of [0, 0.5, 2]) {
      view.seek(time);
      resolve.mockClear();
      const result = await compile(model, { ...options, time });
      expect(resolve).toHaveBeenCalledTimes(1);
      expect(result.geometry).toEqual(view.getGeometry());
      expect(result.anchors).toEqual(view.getAnchors());
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
      const tip = result.anchors[1];
      if (!tip) throw Error('Missing tip anchor');
      expect(tip.name).toBe('tip');
      tip.matrix.fill(42);
      Reflect.set(tip.position, 0, 42);
      Reflect.set(tip.rotation, 0, 42);
      expect((await compile(model, { ...options, time })).anchors).toEqual(view.getAnchors());
    }
  }
  view.dispose();
});

it('[API-R039] [API-R077] returns no partial anchors on headless failures', async () => {
  for (const compile of [compileGeometry, compileGeometryAsync]) {
    for (const options of [
      { time: Number.NaN },
      { params: { x: Number.POSITIVE_INFINITY } },
      null as never,
    ]) {
      expect(await compile(source, options)).toMatchObject({
        ok: false,
        geometry: null,
        anchors: null,
        diagnostics: [{ code: 'API-E004' }],
      });
    }
    expect(await compile('rule {')).toMatchObject({
      ok: false,
      geometry: null,
      anchors: null,
      diagnostics: expect.arrayContaining([
        expect.objectContaining({ code: expect.stringMatching(/^LANG-/) }),
      ]),
    });
    const miss = `startshape S
duration 1
rule S : LINK {ANCHOR["initial"] {} ${triangle}}
rule A fps 1 spline {FRAME(0){x -1} FRAME(1){x 4}}
rule B fps 1 spline {FRAME(0){} FRAME(1){y 3}}
rule LINK * A : connect(B, 2) { FRAME {} }`;
    const initial = await compile(miss);
    expect(initial.ok).toBe(true);
    expect(initial.anchors).toHaveLength(1);
    expect(await compile(miss, { time: 1 })).toMatchObject({
      ok: false,
      geometry: null,
      anchors: null,
      diagnostics: [{ code: 'ANIM-E008' }],
    });
  }
});

it('[API-R040] detaches mixed posed parts and material tables', () => {
  const backend = fakeBackend();
  backend.uploadParts = () => backend.state.calls.push('parts');
  backend.getCapabilities = () => ({
    contractVersion: 1,
    technology: 'custom',
    mode: 'custom',
    supportedFeatures: [],
    enabledFeatures: [],
    supportedMaterialModels: ['surface-v1'],
  });
  const view = createModeler({ backend });
  expect(view.compile(mixed)).toMatchObject({ ok: true });
  view.seek(0.5);
  const calls = [...backend.state.calls];
  const snapshot = view.getGeometry();
  expectReference(snapshot, reference(mixed, 0.5));
  expect(snapshot.bones).toEqual(new Uint16Array(9));
  expect(snapshot.materialIds).toEqual(new Uint32Array([0, LEGACY_MATERIAL_ID, 1]));
  expect(snapshot.materials?.map((m) => m.metallicity)).toEqual([0.2, 0.8]);
  const headless = compileGeometry(mixed, { time: 0.5 }).geometry;
  expect(snapshot).toEqual(headless);
  const stl = parseStl(view.exportSTL());
  expect(stl.facets.map((f) => f.vertices).flat(2)).toEqual(
    Array.from(snapshot.positions).filter((_, i) => i % 4 !== 3),
  );
  for (const array of [
    snapshot.positions,
    snapshot.normals,
    snapshot.colors,
    snapshot.weights,
    snapshot.bones,
    snapshot.materialIds,
  ])
    array?.fill(7);
  const color = snapshot.materials?.[0]?.baseColor;
  if (color) Reflect.set(color, 0, 0.12345);
  expect(view.getGeometry()).toEqual(headless);
  expect(backend.state.calls).toEqual(calls);
  view.dispose();
});

it('[API-R041] exports current geometry and enforces lifecycle', () => {
  const view = createModeler({ backend: fakeBackend({ available: false }) });
  const check = (code: string) => {
    expectModelerError(() => view.getGeometry(), code);
    expectModelerError(() => view.exportGLB(), code);
  };
  check('API-E004');
  expect(view.compile(source).ok).toBe(true);
  const initial = view.exportGLB();
  view.seek(0.5);
  expect(view.exportGLB()).not.toEqual(initial);
  expect(view.exportGLB()).toEqual(exportGLB(view.getGeometry()));
  view.compile('rule {');
  check('API-E004');
  view.dispose();
  check('API-E001');
});

function decode(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (i: number) => view.getUint32(i, true);
  expect([u32(0), u32(4), u32(8), u32(16)]).toEqual([0x46546c67, 2, bytes.length, 0x4e4f534a]);
  const end = 20 + u32(12);
  expect(end % 4).toBe(0);
  expect([u32(end), u32(end + 4)]).toEqual([bytes.length - end - 8, 0x004e4942]);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)));
  const binary = end + 8;
  function indices(group: number) {
    const accessor = json.accessors[json.meshes[0].primitives[group].indices];
    const start =
      binary + (json.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return Array.from({ length: accessor.count }, (_, i) => u32(start + i * 4));
  }
  function record(index: number) {
    const start = binary + index * 28;
    return [
      ...Array.from({ length: 6 }, (_, i) => view.getFloat32(start + i * 4, true)),
      ...bytes.subarray(start + 24, start + 28),
    ];
  }
  return { json, indices, record };
}
function pair(): GeometryBuffers {
  return geometry([
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 0],
    [0, 1, 0],
    [-1, 0, 0],
  ]);
}
it('[EXP-R014] writes deterministic Khronos-valid GLB', async () => {
  const input = pair();
  const bytes = exportGLB(input);
  const { json } = decode(bytes);
  expect(json.accessors[0]).toMatchObject({ min: [-1, 0, 0], max: [1, 1, 0], count: 4 });
  expect(json.buffers[0].uri).toBeUndefined();
  expect(json.animations).toBeUndefined();
  expect(exportGLB(input)).toEqual(bytes);
  expect(input).toEqual(pair());
  await validate(bytes);
});
it('[EXP-R015] indexes packed records with seams', () => {
  const input = pair();
  input.colors.set([1, 0, 0, -0.5], 12);
  input.weights.set([1 / 3, 0], 14);
  const file = decode(exportGLB(input));
  expect(file.indices(0)).toEqual([0, 1, 2, 3, 2, 4]);
  expect(file.record(0)).toEqual([0, 0, 0, 0, 0, 1, 255, 255, 255, 255]);
  expect(file.record(3)).toEqual([0, 0, 0, 0, 0, 1, 0, 255, 0, 128]);
  input.normals.set([0, 2, 0], 12);
  const seam = decode(exportGLB(input));
  expect(seam.record(4)).toEqual([0, 1, 0, 0, 1, 0, 255, 255, 255, 255]);
  expect(seam.indices(0)).toEqual([0, 1, 2, 3, 4, 5]);
});
it('[EXP-R016] converts material groups to PBR', async () => {
  const input = pair();
  input.colors.set([0, 0, 0, -0.5]);
  const material = resolveMaterial(
    {
      baseColor: [0.2, 0.3, 0.4],
      metallicity: 0.7,
      glossiness: 0.75,
      emission: [2, 0, 0.5],
      texture: 'ignored',
    },
    [0, 0, 0, 0],
  );
  const bytes = exportGLB({
    ...input,
    materials: [material],
    materialIds: new Uint32Array([0, LEGACY_MATERIAL_ID]),
  });
  const { json, indices, record } = decode(bytes);
  expect(json.materials).toMatchObject([
    {
      doubleSided: true,
      alphaMode: 'BLEND',
      emissiveFactor: [1, 0, 0.5],
      pbrMetallicRoughness: {
        baseColorFactor: [0.2, 0.3, 0.4, 1],
        metallicFactor: 0.7,
        roughnessFactor: 0.25,
      },
    },
    { doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } },
  ]);
  expect(json.images).toBeUndefined();
  expect(record(0).slice(-4)).toEqual([255, 255, 255, 128]);
  expect(indices(0)).toEqual([0, 1, 2]);
  expect(indices(1)).toEqual([3, 2, 4]);
  await validate(bytes);
});
it('[EXP-R016] preserves triangle order within disjoint material groups', async () => {
  const result = compileGeometry(mixed, { time: 0.5 });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const bytes = exportGLB({ ...result.geometry, materialIds: new Uint32Array([1, 0, 1]) });
  const { json, indices } = decode(bytes);
  expect(
    json.materials.map(
      (m: { pbrMetallicRoughness: { metallicFactor: number } }) =>
        m.pbrMetallicRoughness.metallicFactor,
    ),
  ).toEqual([0.8, 0.2]);
  expect(indices(0)).toEqual([0, 1, 2, 6, 7, 8]);
  expect(indices(1)).toEqual([3, 4, 5]);
  await validate(bytes);
});

it('[EXP-R017] rejects invalid geometry and oversized layouts', () => {
  expect(compileGeometry(EMPTY_GEOMETRY_SOURCE).ok).toBe(true);
  for (const input of [
    geometry([]),
    geometry([[1, 2, 3]]),
    { ...pair(), normals: new Float32Array(2) },
    { ...pair(), materials: [], materialIds: new Uint32Array(2) },
    { ...pair(), bones: new Uint16Array(6).fill(1) },
    { ...pair(), weights: new Float32Array(24).fill(Number.NaN) },
  ]) {
    expectModelerError(() => exportGLB(input), 'EXP-E001');
  }
  expectModelerError(() => glbLength(4, 0xfffffff0), 'EXP-E003');
});
