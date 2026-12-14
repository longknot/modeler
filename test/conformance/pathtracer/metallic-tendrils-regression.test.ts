import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { it as test } from 'vitest';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import type { RenderBackend } from '../../../src/render/index.js';

test('[MAT-R006] metallic tendrils fixture has pure metal growth, four plane triangles and diffuse receivers', async () => {
  const source = await readFile(
    new URL(
      '../../fixtures/regression-public/samples/pathtracer/trace-metallic-tendrils.mdg',
      import.meta.url,
    ),
    'utf8',
  );
  let geometry: GeometryBuffers | undefined;
  const backend: RenderBackend = {
    getCapabilities() {
      return {
        contractVersion: 1,
        technology: 'custom',
        mode: 'path-traced',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      };
    },
    resize() {},
    upload(g) {
      geometry = g;
    },
    render() {},
    isAvailable() {
      return true;
    },
    async capturePixels() {
      return new Uint8Array(4);
    },
    dispose() {},
  };
  const view = createModeler({ backend });
  try {
    assert.deepEqual(view.compile(source), { ok: true, diagnostics: [] });
    if (!geometry?.materials || !geometry.materialIds) throw Error('Missing material geometry');
    const positions = geometry.positions;
    const types = geometry.materials.map((m) =>
      m.metallicity === 1
        ? 'metal'
        : m.reflectivity === 1 && m.metallicity === 0
          ? 'mirror'
          : m.reflectivity === 0 && m.metallicity === 0
            ? 'diffuse'
            : 'other',
    );
    const counts = { metal: 0, mirror: 0, diffuse: 0, other: 0 };
    const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    geometry.materialIds.forEach((id, t) => {
      const kind = types[id];
      assert.ok(kind);
      counts[kind]++;
      if (kind === 'metal')
        for (let v = 0; v < 3; v++)
          for (let k = 0; k < 3; k++) {
            const x = positions[t * 12 + v * 4 + k];
            if (x === undefined) throw Error('Missing vertex coordinate');
            low[k] = Math.min(low[k] ?? Number.POSITIVE_INFINITY, x);
            high[k] = Math.max(high[k] ?? Number.NEGATIVE_INFINITY, x);
          }
    });
    assert.ok(counts.metal > 1000 && counts.metal < 50000);
    assert.equal(counts.mirror, 4);
    assert.ok(counts.diffuse >= 400);
    assert.equal(counts.other, 0);
    assert.ok((low[1] ?? 0) > 0.005 && (high[1] ?? 0) < 5, 'Tendrils fit above floor inside room');
    assert.ok(
      (low[0] ?? 0) > -3.2 && (high[0] ?? 0) < 3.2 && (low[2] ?? 0) > -3 && (high[2] ?? 0) < 2.5,
      'Tendrils fit between mirror panels',
    );
    assert.ok(
      geometry.bones.every((v) => v === 0),
      'Static bone-zero scene',
    );
    assert.equal(geometry.primitives?.length ?? 0, 0);
    console.log(`metallic tendrils geometry ${JSON.stringify({ counts, low, high })}`);
  } finally {
    view.dispose();
  }
});
