import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import {
  type HeightMap,
  type HeightMaps,
  compileGeometry,
  createModeler,
} from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { stream, source } from '../materials/helpers.js';

function materialBackend() {
  const backend = fakeBackend();
  backend.getCapabilities = () => ({
    contractVersion: 1,
    technology: 'custom',
    mode: 'custom',
    supportedFeatures: [],
    enabledFeatures: [],
    supportedMaterialModels: ['surface-v1'],
  });
  return backend;
}
const quad = `
 VERTEX {v 1} VERTEX {z 1 R .5} VERTEX {x 1 u 1 v 1}
 VERTEX {x 1 z 1 u 1} VERTEX {x 1 u 1 v 1} VERTEX {z 1}`;
const terrain = (level: number) =>
  source(
    'MATERIAL LAND {subdivision $Detail} PATCH {}',
    `param int Detail = ${level}
material BASE {displacement "H" midpoint 0 amplitude 2}
material LAND : BASE {amplitude 1 subdivision 1}
rule PATCH {${quad}}`,
  );
const ball = (n = 0) => source(`MATERIAL {displacement "H" midpoint 0 subdivision ${n}} BALL {}`);
const map = (data: HeightMap['data'] = Float32Array.of(0, 1, 0, 1), width = 2, height = 2) => ({
  H: { data, width, height },
});
function mesh(text: string, heightMaps: HeightMaps = map()) {
  const result = compileGeometry(text, { heightMaps });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.geometry;
}
function rejects(text: string, heightMaps: HeightMaps) {
  expect(compileGeometry(text, { heightMaps })).toMatchObject({
    ok: false,
    geometry: null,
    diagnostics: [{ code: 'GEO-E012' }],
  });
}

it('[API-R068] snapshots signed samples and opaque grayscale bytes, validating all inputs', () => {
  const bytes = Uint8ClampedArray.from([0, 128, 0, 128].flatMap((n) => [n, n, n, 255]));
  for (const data of [
    bytes,
    Uint8Array.of(0, 128, 0, 128),
    Float32Array.of(0, 128 / 255, 0, 128 / 255),
  ]) {
    expect(mesh(terrain(0), map(data)).positions[9]).toBe(Math.fround(128 / 255));
  }
  bytes[3] = 0;
  for (const invalid of [
    map(bytes),
    map(new Uint8Array(4), 2n as unknown as number),
    map(new Uint8Array(3)),
    map(Float32Array.of(0, 1, 2, Number.NaN)),
    map(new Uint8Array(4), 1, 4),
    map(new Uint8Array(4), 2.5),
    map(new Uint8Array(4), 8192, 8192),
    { '': map().H },
    Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i, map().H])),
  ])
    rejects(source('BALL {}'), invalid);
  const data = Float32Array.of(-1, -1, -1, -1);
  const view = createModeler({ backend: materialBackend(), heightMaps: map(data) });
  const text = `startshape S\nduration 2\nrule S : MOVE dynamic {material {displacement "H" midpoint 0} ${quad}} rule MOVE fps 1 {FRAME {} FRAME {x 1}}`;
  expect(view.compile(text).ok).toBe(true);
  data.fill(1);
  view.seek(0.5);
  expect(view.getGeometry().positions.slice(0, 3)).toEqual(Float32Array.of(0.5, -1, 0));
  expect(view.compile(text).ok).toBe(true);
  expect(view.getGeometry().positions[1]).toBe(1);
  view.dispose();
});

it('[GEO-R139] opts in explicitly, clears scoped settings and leaves other drawables alone', () => {
  const s = stream(ball());
  expect(buildGeometry(s)).toMatchObject({ ok: true, buffers: { primitives: [{ kind: 'ball' }] } });
  rejects(ball(), {});
  rejects(terrain(1), { h: map().H });
  expect(
    mesh(source('material {displacement "H"} material {displacement ""} BALL {}'), {}).positions
      .length,
  ).toBe(960 * 12);
  const line = source('material {displacement "H"} LINETO {y 1}');
  expect(compileGeometry(line, { heightMaps: {} })).toEqual(compileGeometry(line));
});

it('[GEO-R140] samples top first, clamps edges, separates texture transforms and preserves spline overshoot', () => {
  const data = map(Float32Array.of(0, 1, 1, 0, 0, 1, 1, 0), 4);
  const sample = (mode: string, u: number, v: number, values: HeightMaps = data) =>
    mesh(
      source(`material {texture "H" uvscale 3 2 displacement "H" interpolation ${mode} midpoint 0}
 VERTEX {u ${u} v ${v}} VERTEX {x 1} VERTEX {y 1}`),
      values,
    ).positions[2];
  expect(sample('linear', 0.5, 0.5)).toBe(1);
  expect(sample('spline', 0.5, 0.5)).toBe(1.125);
  expect(sample('spline', 1 / 6, 0)).toBe(0.5625);
  for (const mode of ['linear', 'spline']) {
    const values = map(Float32Array.of(0, 1, 2, 3));
    expect(sample(mode, 0.25, 0.25, values)).toBe(1.75);
    expect(sample(mode, 2, -1, values)).toBe(3);
    expect(sample(mode, 0, 1, values)).toBe(0);
  }
});

it('[GEO-R141] subdivides inherited terrain with shared edges, smooth normals and interpolated corner attributes', () => {
  const result = mesh(terrain(7));
  expect(result.positions.length).toBe(32768 * 12);
  const sites = new Set<string>();
  for (let i = 0; i < result.bones.length; i++) {
    const x = result.positions[i * 4] as number;
    const z = result.positions[i * 4 + 2] as number;
    if (
      result.positions[i * 4 + 1] !== x ||
      result.weights[i * 4] !== x ||
      result.weights[i * 4 + 1] !== 1 - z ||
      result.normals[i * 3] !== Math.fround(-Math.SQRT1_2) ||
      result.normals[i * 3 + 1] !== Math.fround(Math.SQRT1_2)
    )
      throw Error('crack or incorrect normal');
    sites.add(`${x},${z}`);
  }
  expect(sites.size).toBe(129 ** 2);
  expect(new Set(result.materialIds).size).toBe(1);
  const base = mesh(terrain(0));
  const half = mesh(terrain(1));
  expect(half.colors[4]).toBe(((base.colors[0] as number) + (base.colors[4] as number)) / 2);
  expect(half.colors[4]).not.toBe(base.colors[0]);
  const peak = mesh(terrain(1), map(Float32Array.of(0, 0, 0, 1)));
  const shared = Array.from(peak.bones.keys()).filter(
    (i) => peak.positions[4 * i] === 0.5 && peak.positions[4 * i + 2] === 0.5,
  );
  expect(shared).toHaveLength(6);
  expect(new Set(shared.map((i) => peak.normals.slice(i * 3, i * 3 + 3).join())).size).toBe(1);
});

it('[GEO-R142] projects BALL midpoints, welds poles and seam and removes displaced analytic primitives', () => {
  const constant = mesh(ball(2), map(new Float32Array(4).fill(0.25)));
  expect(constant.positions.length).toBe(15360 * 12);
  for (let i = 0; i < constant.positions.length; i += 4) {
    if (Math.abs(Math.hypot(...constant.positions.subarray(i, i + 3)) - 1.25) > 1e-6)
      throw Error('faceted midpoint');
  }
  const text = source(
    'material {texture "T" displacement "H" midpoint 0 subdivision 1} BALL {} material {displacement ""} BALL {x 4}',
  );
  const result = buildGeometry(stream(text), { heightMaps: map() });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const { primitives, positions, weights, normals } = result.buffers;
  expect(primitives).toMatchObject([{ firstTriangle: 3840 }]);
  const seam = new Map<number, string>();
  for (let i = 0; i < 3840 * 3; i++) {
    const u = weights[4 * i];
    const v = weights[4 * i + 1];
    if (v === 1 || v === 0) expect(Math.abs(positions[4 * i + 1] as number)).toBe(1.5);
    if ((u === 0 || u === 1) && v === 0.5) {
      expect(positions[4 * i + 2]).toBe(-1);
      seam.set(u, normals.slice(i * 3, i * 3 + 3).join());
    }
  }
  expect(seam.size).toBe(2);
  expect(seam.get(0)).toEqual(seam.get(1));
});

it('[GEO-R143] bounds aggregate refinement before expansion and diagnoses bad source triangles', () => {
  expect(
    compileGeometry(ball().replace('BALL {}', 'BALL {s 1e-50}'), { heightMaps: map() }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E003' }] });
  rejects(ball(4), map());
  rejects(terrain(8).replace('PATCH {}', 'PATCH {} PATCH {x 2}'), map());
  rejects(source('material {displacement "H"} VERTEX {}'), map());
  rejects(source('material {displacement "H"} VERTEX {} VERTEX {} VERTEX {}'), map());
});

it('[GEO-R143] retains and exports the same displaced mesh at the sampled pose', () => {
  const text = `startshape S\nduration 2\nrule S : MOVE {material {displacement "H" midpoint 0 subdivision 2} PATCH {s 2}} rule PATCH {${quad}} rule MOVE fps 1 {FRAME {} FRAME {y 1}}`;
  const backend = materialBackend();
  const view = createModeler({ backend, heightMaps: map() });
  expect(view.compile(text).ok).toBe(true);
  view.seek(0.5);
  const g = view.getGeometry();
  expect(Math.max(...g.positions)).toBe(2.5);
  expect(compileGeometry(text, { heightMaps: map(), time: 0.5 }).geometry).toEqual(g);
  expect(backend.state.uploads).toHaveLength(1);
  const stl = view.exportSTL();
  expect(new DataView(stl.buffer, stl.byteOffset).getUint32(80, true)).toBe(32);
  const facets = new DataView(stl.buffer, stl.byteOffset);
  for (let i = 0; i < g.bones.length; i++) {
    const offset = 84 + Math.floor(i / 3) * 50 + 12 + (i % 3) * 12;
    expect(facets.getFloat32(offset + 4, true)).toBe(g.positions[i * 4 + 1]);
  }
  const glb = view.exportGLB();
  const header = new DataView(glb.buffer, glb.byteOffset);
  expect(header.getUint32(0, true)).toBe(0x46546c67);
  const doc = JSON.parse(
    new TextDecoder().decode(glb.subarray(20, 20 + header.getUint32(12, true))),
  );
  expect(doc.accessors[0].max[1]).toBe(2.5);
  view.dispose();
});

it('[GEO-R139] [GEO-R141] selects a single first-corner material per source triangle', () => {
  const ignored = source('VERTEX {} VERTEX {x 1 material {displacement "Missing"}} VERTEX {y 1}');
  expect(compileGeometry(ignored, { heightMaps: {} })).toEqual(compileGeometry(ignored));
  const inherited = source(
    'VERTEX {material {displacement "H" subdivision 1}} VERTEX {x 1 R .5} VERTEX {y 1}',
  );
  const g = mesh(inherited);
  expect(g.materialIds).toEqual(new Uint32Array(4));
  expect(g.positions[2]).toBe(-0.5);
});
it('[GEO-R142] preserves closed sphere topology across the periodic chart with nonuniform relief', () => {
  const g = mesh(ball(1), map(Float32Array.of(0, 0.1, 0.2, 0.3)));
  const edges = new Set<string>();
  const point = (i: number) => g.positions.subarray(i * 4, i * 4 + 3).join();
  for (let i = 0; i < g.bones.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = point(i + k);
      const b = point(i + ((k + 1) % 3));
      if (!edges.delete(`${b}/${a}`)) edges.add(`${a}/${b}`);
    }
  expect(edges.size).toBe(0);
});
