import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from '../../node_modules/vite/dist/node/index.js';
import { quad, sweep } from './scenes.mjs';
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true },
  logLevel: 'silent',
});
after(() => server.close());
const { createModeler } = await server.ssrLoadModule(
  new URL('../../src/index.ts', import.meta.url).pathname,
);
test('[TEX-S001] actual geometry preserves quad axes and profile/path weight composition', () => {
  let geometry;
  const backend = {
    resize() {},
    upload(g) {
      geometry = g;
    },
    render() {},
    capturePixels: async () => new Uint8Array(),
    isAvailable() {
      return true;
    },
    dispose() {},
  };
  const view = createModeler({ backend });
  assert.equal(view.compile(quad).ok, true);
  assert.deepEqual(
    Array.from(geometry.weights).filter((_, i) => i % 4 < 2),
    [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1],
  );
  assert.equal(view.compile(sweep).ok, true);
  const weights = geometry.weights;
  assert.ok(weights.some((v, i) => i % 4 === 0 && v === 1));
  assert.ok(weights.some((v, i) => i % 4 === 1 && v === 1));
  assert.ok(weights.some((v, i) => i % 4 === 1 && v === 0.25));
  const snapshot = Array.from(weights);
  view.seek(0);
  assert.deepEqual(Array.from(geometry.weights), snapshot);
  view.dispose();
});
