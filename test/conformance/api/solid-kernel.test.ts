import Module from 'manifold-3d';
import { expect, it, vi } from 'vitest';
import {
  compileGeometry,
  compileGeometryAsync,
  createModeler,
  createModelerAsync,
} from '../../../src/index.js';
import { fakeCanvas } from '../render/helpers.js';
import { fakeBackend } from './helpers.js';

function materialBackend() {
  return {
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
}
const ordinary = 'startshape MAIN\nrule MAIN { BALL {} }';
const parts = `rule A { MATERIAL {basecolor 1 0 0} MOVETO {z -1} LINETO(P) {z 2} }
rule B { MATERIAL {basecolor 0 0 1} MOVETO {x 1 z -1} LINETO(P) {z 2} }
rule P { VERTEX {x -1 y -1} VERTEX {x -1 y 1} VERTEX {x 1 y 1} VERTEX {x 1 y -1} CLOSE CAP }`;
const scene = `startshape CUT
rule CUT = difference(BASE,solid(B))
rule BASE = solid(A)
${parts}`;
const options = { solidKernel: 'manifold', loadManifold: () => Module() } as const;
const unavailable = { ok: false, diagnostics: [{ code: 'API-E008' }] };
const stale = { ok: false, diagnostics: [{ code: 'API-E009' }] };

it('[API-R060] selects kernels independently', async () => {
  const loadManifold = vi.fn(options.loadManifold);
  const view = createModeler({ backend: materialBackend(), loadManifold });
  expect(view.solidKernel).toBe('native');
  expect(await view.compileAsync(scene)).toEqual(view.compile(scene));
  expect(loadManifold).not.toHaveBeenCalled();
  expect(compileGeometry(scene, { solidKernel: 'manifold' })).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'API-E004' }],
  });
  expect(() =>
    createModeler({ backend: materialBackend(), solidKernel: 'other' as 'native' }),
  ).toThrow();
  view.dispose();
});
it('[API-R061] shares and retries demanded loads without replaying resolution', async () => {
  const loadManifold = vi.fn(options.loadManifold).mockRejectedValueOnce(Error('offline'));
  const config = { ...options, loadManifold };
  expect((await compileGeometryAsync(`${ordinary}\nrule UNUSED = solid(MAIN)`, config)).ok).toBe(
    true,
  );
  expect(loadManifold).not.toHaveBeenCalled();
  expect(await compileGeometryAsync(scene, config)).toMatchObject(unavailable);
  const resolve = vi.fn(() => scene);
  const results = await Promise.all([
    compileGeometryAsync('import "kit" as K\nstartshape K.CUT', {
      ...config,
      resolver: { resolve },
    }),
    compileGeometryAsync(scene, config),
  ]);
  for (const r of results) expect(r.diagnostics).toEqual([]);
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(loadManifold).toHaveBeenCalledTimes(2);
});
it('[API-R062] keeps sync calls synchronous and preserves the previous frame on unavailable kernels', async () => {
  const loadManifold = vi.fn(options.loadManifold).mockRejectedValueOnce(Error('offline'));
  const config = { ...options, loadManifold };
  const view = createModeler({ ...config, backend: materialBackend() });
  expect(view.solidKernel).toBe('manifold');
  expect(view.compile(ordinary).ok).toBe(true);
  const before = view.getGeometry();
  expect(view.compile(scene)).toMatchObject(unavailable);
  expect(loadManifold).not.toHaveBeenCalled();
  expect(await view.compileAsync(scene)).toMatchObject(unavailable);
  expect(view.getGeometry()).toEqual(before);
  expect((await view.compileAsync(scene)).diagnostics).toEqual([]);
  expect(compileGeometry(scene, config).geometry).toEqual(view.getGeometry());
  expect(view.exportGLB().length).toBeGreaterThan(0);
  view.dispose();
});
it('[API-R063] discards stale work after replacement, parameter changes or disposal', async () => {
  for (const action of ['replace', 'params', 'dispose']) {
    const view = createModeler({
      ...options,
      backend: materialBackend(),
      loadManifold: async () => {
        if (action === 'replace') throw Error('offline');
        return Module();
      },
    });
    const pending = view.compileAsync(scene);
    if (action === 'replace') view.compile(ordinary);
    else if (action === 'params') view.setParams({});
    else view.dispose();
    expect(await pending).toMatchObject(stale);
    if (action === 'replace')
      expect(view.getGeometry()).toEqual(compileGeometry(ordinary).geometry);
    view.dispose();
    await expect(view.compileAsync(scene)).rejects.toMatchObject({ code: 'API-E001' });
  }
});
it('[GEO-R136] releases a chain after both success and failure', async () => {
  const wasm = await Module();
  const config = { ...options, loadManifold: async () => wasm };
  const del = vi.spyOn(wasm.Manifold.prototype, 'delete');
  const chain = scene.replace('difference(BASE,solid(B))', 'intersect(union(BASE,solid(B)),BASE)');
  expect((await compileGeometryAsync(chain, config)).diagnostics).toEqual([]);
  expect(del).toHaveBeenCalledTimes(4);
  vi.spyOn(wasm.Manifold, 'difference').mockImplementationOnce(() => {
    throw Error('operation failed');
  });
  expect(compileGeometry(scene, config)).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'GEO-E010' }],
  });
  expect(del).toHaveBeenCalledTimes(6);
  expect(compileGeometry(scene, config).ok).toBe(true);
  expect(del).toHaveBeenCalledTimes(9);
});
it('[GEO-R137] checks placed attributes, mirror winding and empty identities', async () => {
  const placed = scene.replace('startshape CUT', 'startshape MAIN\nrule MAIN { CUT {x 3 s -2} }');
  const g = await compileGeometryAsync(placed, options);
  expect(g.diagnostics).toEqual([]);
  if (!g.ok) throw Error('compile');
  const { positions: p, normals: n, materials, materialIds } = g.geometry;
  expect(materials?.length).toBe(2);
  expect(new Set(materialIds).size).toBe(2);
  const xs = p.filter((_, i) => i % 4 === 0);
  expect([Math.min(...xs), Math.max(...xs)]).toEqual([3, 5]);
  for (let i = 0; i < p.length; i += 12) {
    const u = [0, 1, 2].map((k) => Number(p[i + 4 + k]) - Number(p[i + k]));
    const v = [0, 1, 2].map((k) => Number(p[i + 8 + k]) - Number(p[i + k]));
    const dot = [0, 1, 2].reduce(
      (s, k) =>
        s +
        Number(n[(3 * i) / 4 + k]) *
          (Number(u[(k + 1) % 3]) * Number(v[(k + 2) % 3]) -
            Number(u[(k + 2) % 3]) * Number(v[(k + 1) % 3])),
      0,
    );
    expect(dot).toBeGreaterThan(0);
  }
  const empty = scene.replace('difference(BASE,solid(B))', 'difference(BASE,BASE)');
  expect(compileGeometry(empty, options).geometry?.positions.length).toBe(0);
});

it('[GEO-R137] carries legacy and explicit material faces with corner color and weight', async () => {
  const source = `startshape MAIN
rule MAIN { MATERIAL {basecolor 0 1 0} PART {R .25 u .5} }
rule PART = solid(PAIR)
rule PAIR { REDBOX {} LEGACY {x 4} }
rule LEGACY { MOVETO {z -1} LINETO(P) {z 2} }
${parts.replace('rule A ', 'rule REDBOX ')}`;
  const result = await compileGeometryAsync(source, options);
  expect(result.diagnostics).toEqual([]);
  if (!result.ok) throw Error('compile');
  const { positions, colors, weights, materials, materialIds } = result.geometry;
  expect(materials).toHaveLength(2);
  for (let i = 0; i < positions.length; i += 4) {
    const id = Number(materialIds?.[Math.floor(i / 12)]);
    expect(materials?.[id]?.baseColor).toEqual(Number(positions[i]) < 2 ? [1, 0, 0] : [0, 1, 0]);
    expect(colors[i]).toBe(0.25);
    expect(weights[i]).toBe(0.5);
  }
});
it('[GEO-R137] rejects invalid input and unsafe placement without falling back', async () => {
  const result = await compileGeometryAsync(scene.replace('CLOSE CAP', 'CLOSE'), options);
  expect(result.diagnostics[0]?.code).toBe('GEO-E010');
  const unsafe = scene.replace(
    'startshape CUT',
    'startshape MAIN\nrule MAIN { CUT {x 1000000000} }',
  );
  expect(compileGeometry(unsafe, options).diagnostics[0]?.code).toBe('GEO-E011');
});

it('[API-R060] snapshots kernel and loader before renderer initialization', async () => {
  const loadManifold = vi.fn(options.loadManifold);
  const input = {
    element: fakeCanvas().asCanvas(),
    solidKernel: 'manifold' as 'native' | 'manifold',
    loadManifold: options.loadManifold,
  };
  input.loadManifold = loadManifold;
  const pending = createModelerAsync(input);
  input.solidKernel = 'native';
  input.loadManifold = options.loadManifold;
  const view = await pending;
  expect(view.solidKernel).toBe('manifold');
  expect(loadManifold).not.toHaveBeenCalled();
  expect((await view.compileAsync(scene)).diagnostics).toEqual([]);
  expect(loadManifold).toHaveBeenCalledTimes(1);
  view.dispose();
});
it('[API-R063] invalidates pending work on live edits but ignores empty patches', async () => {
  for (const changed of [true, false]) {
    const view = createModeler({
      ...options,
      backend: materialBackend(),
      loadManifold: () => Module(),
    });
    expect(
      view.compile('param live float X = 0 [-10,10]\nstartshape S\nrule S { BALL {x $X} }').ok,
    ).toBe(true);
    const pending = view.compileAsync(scene);
    view.setLiveParams(changed ? { X: 1 } : {});
    expect(await pending).toMatchObject(changed ? stale : { ok: true });
    view.dispose();
  }
});
