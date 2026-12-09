import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { TRI, source } from './helpers.js';
it('[MAT-R013] preserves STL bytes across materials and retains static material BALL animation', () => {
  const backend = fakeBackend();
  const view = createModeler({
    backend: {
      ...backend,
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
  expect(view.compile(source(TRI)).ok).toBe(true);
  const old = view.exportSTL();
  expect(view.compile(source(`MATERIAL {} ${TRI}`)).ok).toBe(true);
  expect(view.exportSTL()).toEqual(old);
  expect(
    view.compile(
      `duration 2\nfps 1\n${source(
        'MATERIAL {glossiness .9} OBJ {}',
        'rule OBJ : MOVE { BALL {} } rule MOVE { FRAME {} FRAME { x 1 } }',
      )}`,
    ).ok,
  ).toBe(true);
  const uploads = backend.state.uploads.length;
  const last = backend.state.uploads[uploads - 1];
  expect(last?.materials?.[0]?.glossiness).toBe(0.9);
  expect(last?.primitives?.[0]?.materialId).toBe(0);
  view.seek(0.5);
  view.seek(1);
  expect(backend.state.uploads).toHaveLength(uploads);
  view.dispose();
});
