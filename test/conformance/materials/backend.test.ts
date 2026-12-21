import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { snapshotGeometry } from '../../../src/render/validation.js';
import { fakeBackend } from '../api/helpers.js';
import { createWebGL2Backend, fakeCanvas } from '../render-contract/helpers.js';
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
    createWebGL2Backend(canvas.asCanvas(), { materialPreview: true, images: {} }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
});
