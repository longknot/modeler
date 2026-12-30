import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { withBrowser } from '../webgpu-pathtracer/browser-harness.mjs';

test('[WGM-S002] [WGM-S003] compare ordered studio draws, RGBA and geometry costs', async () => {
  const software = process.env.MODELER_BROWSER === 'swiftshader';
  const width = software ? 512 : 1280;
  const height = (width * 9) / 16;
  const source = await readFile(
    process.argv[2] ?? '../third-party/chatgpt/games/Foundry-Game/arena.mdg',
    'utf8',
  );
  const config = { width, height, samples: 4, rounds: 4, cycles: software ? 2 : 10 };
  let result;
  await withBrowser(async ({ browser, url }) => {
    const page = await browser.newPage();
    page.on('console', (m) => {
      if (['log', 'error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 600));
    });
    await page.route('**/__materials__', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    );
    await page.goto(new URL('/__materials__', url).href);
    const data = await page.evaluate(
      async (options) => {
        const { benchmark } = await import('/spikes/webgpu-materials/measure.mjs');
        return benchmark(options);
      },
      { ...config, source },
    );
    await page.close();
    result = { browser: browser.version(), config, ...data };
  });
  assert.equal(result.workloads.length, 2);
  for (const w of result.workloads) {
    assert.ok(w.nonzeroFirst && w.poses >= 3);
    assert.deepEqual(Object.keys(w.layouts), ['stock', 'vertex', 'triangle', 'fragment']);
    for (const [mode, row] of Object.entries(w.layouts)) {
      assert.equal(row.pixels.length, w.poses);
      assert.ok(
        row.pixels.every(
          (p) => p.covered > 0 && Number.isInteger(p.changed) && Number.isInteger(p.maxDelta),
        ),
      );
      const stride = mode === 'stock' ? 112 : 64;
      assert.equal(
        row.bytes,
        w.vertices * stride + row.tableBytes + (mode === 'triangle' ? (w.vertices / 3) * 4 : 0),
      );
      for (const k of ['pack', 'uploadSubmit', 'uploadDone', 'frameSubmit', 'frameDone']) {
        assert.equal(row.rounds[k].length, config.rounds);
        assert.ok(row.rounds[k].every((t) => Number.isFinite(t) && t >= 0));
      }
    }
    console.table(
      Object.entries(w.layouts).map(([layout, r]) => ({
        layout,
        bytes: r.bytes,
        ...r.median,
        changed: Math.max(...r.pixels.map((p) => p.changed)),
        maxDelta: Math.max(...r.pixels.map((p) => p.maxDelta)),
      })),
    );
  }
  if (process.env.RESULTS)
    await writeFile(process.env.RESULTS, `${JSON.stringify(result, null, 2)}\n`);
});
