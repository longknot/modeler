import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { DEFAULT_SHADERS } from '../../../src/render/index.js';
import { snapshotGeometry } from '../../../src/render/validation.js';
import { fakeBackend } from '../api/helpers.js';
import { createWebGL2Backend, fakeCanvas } from '../render-contract/helpers.js';
import { frame } from '../render/helpers.js';
import { TRI, geometry, source } from './helpers.js';
it('[MAT-R007] preflights legacy and described unsupported backends before upload while preserving CPU export', () => {
  for (const described of [false, true]) {
    const backend = fakeBackend();
    const view = createModeler({
      backend: described
        ? {
            ...backend,
            getCapabilities: () => ({
              contractVersion: 1,
              technology: 'custom',
              mode: 'custom',
              supportedFeatures: [],
              enabledFeatures: [],
              supportedMaterialModels: [],
            }),
          }
        : backend,
    });
    expect(() => view.compile(source(`MATERIAL {} ${TRI}`))).toThrowError(
      expect.objectContaining({ code: 'RND-E006' }),
    );
    expect(backend.state.uploads).toHaveLength(0);
    expect(view.exportSTL().length).toBe(134);
    view.dispose();
  }
});
it('[MAT-R008] snapshots material records and IDs and rejects malformed tables and BALL metadata', () => {
  const g = geometry(source('MATERIAL {} BALL {}'));
  const snapshot = snapshotGeometry(g, null);
  expect(snapshot.materials).toEqual(g.materials);
  expect(snapshot.materials).not.toBe(g.materials);
  expect(snapshot.materialIds).not.toBe(g.materialIds);
  for (const changed of [
    { ...g, materialIds: undefined },
    { ...g, materialIds: new Uint32Array(1) },
    { ...g, materials: [] },
    { ...g, primitives: g.primitives?.map((p) => ({ ...p, materialId: 2 })) },
    { ...g, primitives: g.primitives?.map(({ materialId: _id, ...p }) => p) },
  ])
    expect(() => snapshotGeometry(changed as typeof g, snapshot)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
  if (g.materialIds) g.materialIds[0] = 123;
  expect(snapshot.materialIds?.[0]).toBe(0);
  expect(() => snapshotGeometry(g, snapshot)).toThrow();
});
it('[MAT-R009] recognizes material-only mutation despite identical geometry array identities', () => {
  const g = geometry(source(`MATERIAL {} ${TRI}`));
  const a = snapshotGeometry(g, null);
  Object.assign(g.materials?.[0] ?? {}, { glossiness: 0.9 });
  const b = snapshotGeometry(g, a);
  expect(b).not.toBe(a);
  expect(b.materials?.[0]?.glossiness).toBe(0.9);
  expect(a.materials?.[0]?.glossiness).toBe(0.5);
});
it('[MAT-R014] declares no built-in material shading and validates direct uploads before unsupported rejection', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  expect(backend.getCapabilities().supportedMaterialModels).toEqual([]);
  const g = geometry(source(`MATERIAL {} ${TRI}`));
  expect(() => backend.upload(g)).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
  expect(() => backend.upload({ ...g, materialIds: new Uint32Array([42]) })).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  backend.dispose();
});

it('[RND-R191] opts into WebGL2 preview shading and distinguishes material properties per draw', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas(), { materialPreview: true });
  expect(backend.getCapabilities().supportedMaterialModels).toEqual(['surface-v1']);
  const g = geometry(
    source(
      `material {basecolor 1 0 0 metallicity 1} ${TRI} material {glossiness .9} ${TRI} material {emission 1 0 0} ${TRI}`,
    ),
  );
  backend.upload(g);
  backend.render({
    viewProjection: Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  });
  expect(canvas.gl.calls.filter((c) => c.name === 'drawArrays')).toHaveLength(3);
  expect(() => backend.upload(geometry(source(`material {texture "Tile"} ${TRI}`)))).toThrowError(
    expect.objectContaining({ code: 'RND-E006' }),
  );
  backend.dispose();
  expect(() =>
    createWebGL2Backend(canvas.asCanvas(), { materialPreview: true, shaders: DEFAULT_SHADERS }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
});

it('[RND-R193] combines studio and image bindings, validates every UV and restores accepted draws', async () => {
  const canvas = fakeCanvas();
  const data = new Uint8Array([0, 255, 0, 255, 255, 0, 0, 255]);
  const images = { Tile: { width: 2, height: 1, data } };
  const b = createWebGL2Backend(canvas.asCanvas(), { materialPreview: true, images });
  expect(b.getCapabilities()).toMatchObject({
    supportedMaterialTextures: true,
    supportedMaterialModels: ['surface-v1'],
  });
  const g = geometry(
    source(`material {texture "Tile" metallicity 1} ${TRI} ${TRI} material {glossiness .9} ${TRI}`),
  );
  b.upload(g);
  b.render(frame());
  const draws = () =>
    canvas.gl
      .callsNamed('drawArrays')
      .slice(-2)
      .map((c) => c.args.slice(1));
  expect(draws()).toEqual([
    [0, 6],
    [6, 3],
  ]);
  const bad = g.weights.slice();
  bad[12] = 1e7;
  expect(() => b.upload({ ...g, weights: bad })).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(() => b.upload(geometry(source(`material {texture "missing"} ${TRI}`)))).toThrow(
    'missing',
  );
  await b.capturePixels(8, 8);
  expect(draws()).toEqual([
    [0, 6],
    [6, 3],
  ]);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  b.render(frame());
  expect(draws()).toEqual([
    [0, 6],
    [6, 3],
  ]);
  b.dispose();
  const empty = createWebGL2Backend(fakeCanvas().asCanvas(), { materialPreview: true, images: {} });
  expect(() => empty.upload(g)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  empty.dispose();
  const view = createModeler({ element: fakeCanvas().asCanvas(), images, materialPreview: true });
  expect(view.compile(source(`material {texture "Tile" metallicity 1} ${TRI}`)).ok).toBe(true);
  view.dispose();
});
