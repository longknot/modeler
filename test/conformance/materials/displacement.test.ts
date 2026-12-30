import { expect, it } from 'vitest';
import { type Displacement, compileGeometry, createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { snapshotMaterial } from '../../../src/materials/index.js';
import { packScene } from '../../../src/render/pathtracer/scene.js';
import { textureDrawRuns } from '../../../src/render/texture-images.js';
import { mappedMaterialVertices } from '../../../src/render/webgpu-environment.js';
import { fakeBackend } from '../api/helpers.js';
import { TRI, geometry, lower, source } from './helpers.js';

const defaults: Displacement = {
  image: 'Moon',
  amplitude: 1,
  midpoint: 0.5,
  subdivision: 0,
  interpolation: 'linear',
};

it('[MAT-R023] parses contextual properties, parameters and spans', () => {
  const text = source(
    'MATERIAL {displacement "Moon" interpolation spline amplitude $A midpoint 0 subdivision $N} BALL {}',
    'param float A = -.15\nparam int N = 3\nrule interpolation {}',
  );
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const rule = parsed.ast.statements[1];
  if (rule?.kind !== 'rule') throw Error('Expected rule');
  const m = rule.body.items[0];
  if (m?.kind !== 'material') throw Error('Expected material');
  expect(m.properties.map((p) => text.slice(p.span.start, p.span.end))).toEqual([
    'displacement "Moon"',
    'interpolation spline',
    'amplitude $A',
    'midpoint 0',
    'subdivision $N',
  ]);
  expect(m.properties.slice(0, 2)).toMatchObject([
    { text: 'Moon', values: [] },
    { text: 'spline', values: [] },
  ]);
  expect(geometry(text).materials?.[0]?.displacement).toEqual({
    image: 'Moon',
    amplitude: -0.15,
    midpoint: 0,
    subdivision: 3,
    interpolation: 'spline',
  });
  for (const body of [
    'displacement Moon',
    'interpolation "linear"',
    'displacement "A" displacement "B"',
    'subdivision 2 subdivision 1',
  ]) {
    expect(parse(source(`material {${body}}`))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'MAT-E001' }],
    });
  }
});

it('[MAT-R024] composes sparse displacement and restores scoped settings', () => {
  const g = geometry(
    source(
      `material CHILD { midpoint .25 } material {subdivision 3} ${TRI}
    PUSH material {displacement ""} ${TRI} material {displacement "Other"} ${TRI} POP
    INNER {} ${TRI}`,
      `
    material BASE {texture "Paint" displacement "Moon" amplitude 2 interpolation spline}
    material CHILD : BASE {amplitude .2}
    rule INNER { material { amplitude 0 } ${TRI} }`,
    ),
  );
  const d = {
    image: 'Moon',
    amplitude: 0.2,
    midpoint: 0.25,
    subdivision: 3,
    interpolation: 'spline',
  };
  expect(g.materials?.map((m) => m.displacement)).toEqual([
    d,
    undefined,
    { ...d, image: 'Other' },
    { ...d, amplitude: 0 },
  ]);
  expect(g.materials?.every((m) => m.texture === 'Paint')).toBe(true);
  expect([...(g.materialIds ?? [])]).toEqual([0, 1, 2, 3, 0]);
  expect(geometry(source(`material {amplitude 2} ${TRI}`))).toEqual(
    geometry(source(`material {} ${TRI}`)),
  );
});

it('[MAT-R025] validates domains and round-trips sparse IR', () => {
  for (const bad of [
    'amplitude 1e40',
    'midpoint -.1',
    'midpoint 1.1',
    'interpolation cubic',
    'subdivision -1',
    'subdivision 2.5',
    'subdivision 9',
    `displacement "${'a'.repeat(257)}"`,
  ]) {
    expect(lower(source('BALL {}', `material UNUSED { ${bad} }`)), bad).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'MAT-E002', sourceId: 0, span: { line: 3 } }],
    });
  }
  const r = lower(source('material {subdivision 8} BALL {}'));
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  const serialized = serializeDocument(r.document);
  expect(parseDocument(serialized)).toEqual({ ok: true, value: r.document, diagnostics: [] });
  const data = JSON.parse(serialized);
  const patch = data.scene.rules[0].body.items[0].material;
  expect(patch).toEqual({ displacement: { subdivision: 8 } });
  for (const invalid of [
    null,
    [],
    true,
    'Moon',
    { unknown: 1 },
    { amplitude: '2' },
    { midpoint: -1 },
    { image: 12 },
    { subdivision: 9 },
    { interpolation: 'nearest' },
  ]) {
    patch.displacement = invalid;
    expect(parseDocument(JSON.stringify(data))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'MAT-E002' }],
    });
  }
});

it('[MAT-R026] interns descriptors and detaches public snapshots', () => {
  const text = source(`material {displacement "Moon"} ${TRI}
    material {subdivision 0 midpoint .5 amplitude 1 interpolation linear} ${TRI}
    material {subdivision 1} ${TRI}`);
  const result = compileGeometry(text);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const g = result.geometry;
  expect(g.materials?.map((m) => m.displacement)).toEqual([
    defaults,
    { ...defaults, subdivision: 1 },
  ]);
  expect([...(g.materialIds ?? [])]).toEqual([0, 0, 1]);
  const m = g.materials?.[0];
  for (const invalid of [
    null,
    {},
    { image: 'Moon' },
    { ...defaults, image: '' },
    { ...defaults, other: 1 },
    { ...defaults, amplitude: Number.NaN },
  ]) {
    expect(() => snapshotMaterial({ ...m, displacement: invalid })).toThrow();
  }
  const view = createModeler({
    backend: {
      ...fakeBackend(),
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'custom',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      }),
    },
  });
  try {
    expect(view.compile(text).ok).toBe(true);
    const snapshot = view.getGeometry();
    expect(snapshot).toEqual(g);
    Object.assign(snapshot.materials?.[0]?.displacement ?? {}, { image: 'Mutated' });
    expect(view.getGeometry()).toEqual(g);
  } finally {
    view.dispose();
  }
});

it('[MAT-R027] preserves base geometry and shader packing', () => {
  const plain = geometry(source('material {} BALL {}'));
  const relief = geometry(source('material {displacement "Missing" subdivision 8} BALL {}'));
  expect(plain.materials?.[0]).not.toHaveProperty('displacement');
  expect({ ...relief, materials: plain.materials }).toEqual(plain);
  expect(mappedMaterialVertices(relief)).toEqual(mappedMaterialVertices(plain));
  expect(packScene(relief).materials).toEqual(packScene(plain).materials);
  const mixed = geometry(
    source(`material {} ${TRI} material {displacement "A"} ${TRI}
    material {displacement "B"} ${TRI} material {metallicity .5} ${TRI}`),
  );
  expect([...(mixed.materialIds ?? [])]).toEqual([0, 1, 2, 3]);
  expect(textureDrawRuns(mixed, {}, 'preview').map((r) => r.count)).toEqual([9, 3]);
});
