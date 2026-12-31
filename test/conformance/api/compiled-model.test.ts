import { expect, it, vi } from 'vitest';
import {
  type AttachedView,
  type ModelerView,
  compileGeometry,
  compileModel,
} from '../../../src/index.js';
import { fakeBackend } from './helpers.js';
import { bound, failure, linkage, platform, value } from './model-fixtures.js';

it('[API-R080] exposes compiled models and narrows attached views', () => {
  const model = bound(platform);
  const view: AttachedView = value(model.attach({ backend: fakeBackend() }));
  for (const key of ['compile', 'compileAsync', 'setParams']) expect(key in view).toBe(false);
  const acceptsLegacy = (v: ModelerView): AttachedView => v;
  expect(acceptsLegacy).toBeTypeOf('function');
  expect(model.solidKernel).toBe('native');
  view.dispose();
  model.dispose();
});
it('[API-R081] binds once without executing the start rule', async () => {
  const resolve = vi.fn(
    () => `rule PATH {FRAME {} FRAME {x 1}}
rule SITES = resample(PATH,4)
rule WORLD { MISSING {} }`,
  );
  const loadManifold = vi.fn(async () => ({}));
  const model = bound('import "parts" as Kit\nstartshape Kit.WORLD', {
    resolver: { resolve },
    solidKernel: 'manifold',
    loadManifold,
  });
  expect(value(model.track('Kit.SITES')).keys()).toHaveLength(5);
  expect(model.sample()).toMatchObject(failure('EVAL-E006'));
  expect(await model.sampleAsync()).toMatchObject(failure('EVAL-E006'));
  expect(value(model.track('Kit.SITES')).keys()).toHaveLength(5);
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(loadManifold).not.toHaveBeenCalled();
  expect(compileModel('rule BAD {').ok).toBe(false);
  expect(compileModel('rule BAD = resample(MISSING,2)').ok).toBe(false);
  model.dispose();
});
it('[API-R082] snapshots mutable inputs before queries and waits', async () => {
  const src = `startshape LAND
param float Size = 1 [1,3]
rule LAND { MATERIAL { displacement "H" amplitude .5 midpoint 0 } BALL {s $Size} }`;
  const data = new Float32Array(4).fill(1);
  const options = { params: { Size: 2 }, heightMaps: { H: { width: 2, height: 2, data } } };
  const ref = compileGeometry(src, options);
  const model = bound(src, options);
  data.fill(0);
  options.params.Size = 3;
  expect((await model.sampleAsync()).geometry).toEqual(ref.geometry);
  expect(value(model.surface('LAND')).getGeometry().positions).toEqual(ref.geometry?.positions);
  const backend = {
    ...fakeBackend(),
    getCapabilities: () =>
      ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'raster',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      }) as const,
  };
  const view = value(model.attach({ backend }));
  expect(view.getParamValues()).toEqual({ Size: 2 });
  expect(view.getGeometry()).toEqual(ref.geometry);
  view.dispose();
  model.dispose();
});
it('[API-R083] resolves exact qualified names and hides helpers', () => {
  const resolve = vi.fn(
    () => `${linkage}
rule SITES = resample(GUIDE,4)
rule ALIAS = SITES
rule RIM = profile(GUIDE)
rule SHAPE { BALL {} }
rule BODY = solid(SHAPE)`,
  );
  const model = bound('import "parts" as Kit\nstartshape Kit.WORLD', { resolver: { resolve } });
  expect(
    value(model.track('Kit.ALIAS'))
      .keys()
      .map((f) => f.position[0]),
  ).toEqual([-2, -1, 0, 1, 2]);
  expect(value(model.track('Kit.SLIDER')).sampleTime(0.5)?.position[0]).toBeCloseTo(-1);
  for (const name of [
    'SITES',
    'Kit.MISSING',
    ' Kit.GUIDE',
    'Kit.guide',
    'Kit.RIM',
    '@connect.0',
    'Kit.@connect.0',
  ]) {
    expect(model.track(name)).toMatchObject(failure('EVAL-E006'));
    expect(model.surface(name)).toMatchObject(failure('EVAL-E001'));
  }
  expect(model.track('Kit.BODY')).toMatchObject(failure('EVAL-E006'));
  expect(model.surface('Kit.ALIAS')).toMatchObject(failure('EVAL-E001'));
  expect(resolve).toHaveBeenCalledTimes(1);
  model.dispose();
});

it('[API-R082] keeps original mesh arrays, quaternion overrides and font providers', () => {
  const source = `startshape SCENE
param live quaternion Orientation
rule SCENE { MESH("Part")["part"] {q $Orientation} }
rule TEXT { LINETO(P) {z 1} }
rule P {GLYPHS("Label","X") CAP}`;
  const part = {
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  };
  const orientation: [number, number, number, number] = [0, 0, 1, 0];
  const outline = vi.fn(
    () =>
      [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      ] as const,
  );
  const fonts = { Label: { outline } };
  const options = { meshes: { Part: part }, fonts, params: { Orientation: orientation } };
  const ref = compileGeometry(source, options);
  expect(ref.ok).toBe(true);
  const model = bound(source, options);
  orientation.fill(0);
  part.positions.fill(20);
  part.normals.fill(0);
  fonts.Label = {
    outline: vi.fn(() => {
      throw Error('replaced');
    }),
  };
  expect(model.sample()).toEqual(ref);
  expect(value(model.surface('TEXT')).getGeometry().positions.length).toBeGreaterThan(0);
  expect(outline).toHaveBeenCalledOnce();
  model.dispose();
});
