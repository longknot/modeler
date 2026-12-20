import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { geometry, source } from '../materials/helpers.js';

it('[GEO-R072] unwraps every BALL triangle locally with pole midpoints and duplicated seam', () => {
  const make = (body: string, texture: string) =>
    geometry(source(`MATERIAL {texture "${texture}"} BALL {u .25 v -.5 H .125 L .75 ${body}}`));
  const mapped = make('', 'Map');
  const flat = make('', '');
  expect(mapped.positions).toEqual(flat.positions);
  expect(mapped.normals).toEqual(flat.normals);
  expect(mapped.primitives).toEqual(flat.primitives);
  expect(make('ry 29 x 1 s -2', 'Map').weights).toEqual(mapped.weights);
  const seam = new Set<number>();
  for (let i = 0; i < mapped.weights.length; i += 12) {
    const us = [0, 4, 8].map((j) => (mapped.weights[i + j] ?? Number.NaN) - 0.25);
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(1 / 32, 7);
    for (let j = 0; j < 3; j++) {
      const k = i + j * 4;
      const [x = Number.NaN, y = Number.NaN, z = Number.NaN] = mapped.positions.slice(k, k + 3);
      expect([...flat.weights.slice(k, k + 4)]).toEqual([0.25, -0.5, 0.125, 0.75]);
      expect([...mapped.weights.slice(k + 2, k + 4)]).toEqual([0.125, 0.75]);
      expect((mapped.weights[k + 1] ?? Number.NaN) + 0.5).toBeCloseTo(
        1 - Math.acos(y) / Math.PI,
        5,
      );
      if (Math.abs(y) === 1) expect(us[j]).toBe((Math.min(...us) + Math.max(...us)) / 2);
      else if (Math.abs(x) < 1e-6 && z < 0) seam.add(us[j] ?? Number.NaN);
      else expect(us[j]).toBeCloseTo(0.5 + Math.atan2(x, z) / (2 * Math.PI), 5);
    }
  }
  expect([...seam].sort()).toEqual([0, 1]);
});

it('[GEO-R072] retains generated UVs when spinning a textured sphere', () => {
  const backend = fakeBackend();
  const view = createModeler({
    backend: {
      ...backend,
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'raster',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
        supportedMaterialTextures: true,
      }),
    },
  });
  expect(
    view.compile(
      `duration 2\nfps 1\n${source(
        'MATERIAL {texture "Map"} P {}',
        'rule P : TURN {BALL {}} rule TURN {FRAME {} FRAME {ry 90}}',
      )}`,
    ).ok,
  ).toBe(true);
  const weights = backend.state.uploads[0]?.weights;
  expect(new Set(weights).size).toBeGreaterThan(10);
  const before = backend.state.renders.at(-1)?.bones;
  view.seek(0.5);
  expect(backend.state.renders.at(-1)?.bones).not.toEqual(before);
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
