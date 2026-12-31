import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { linkage } from './linkage.mjs';

test('[QUERY-S009] WebGL2 redraws are independent and repeatable', async (t) => {
  const bundle = await readFile(new URL('./dist/probe.mjs', import.meta.url), 'utf8');
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.setContent('<canvas width="256" height="192"></canvas>'.repeat(2));
    const [initial, changed, restored] = await page.evaluate(
      async ({ bundle, linkage }) => {
        const url = URL.createObjectURL(new Blob([bundle], { type: 'text/javascript' }));
        const { compileModel } = await import(url);
        URL.revokeObjectURL(url);
        const { model } = compileModel(linkage);
        const views = Array.from(document.querySelectorAll('canvas'), (element) => {
          const result = model.attach({ element });
          if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
          const view = result.value;
          view.setCamera({ position: [0, 0, 4], target: [0, 0, 0] });
          return { view, gl: element.getContext('webgl2') };
        });
        views[1].view.seek(0.2);
        // Read both drawing buffers immediately after an explicit redraw.
        function capture(time) {
          views[0].view.seek(time);
          return views.map(({ view, gl }) => {
            // A repeated seek is a no-op on a timeline. Force both renders.
            view.resize(256, 192);
            const pixels = new Uint8Array(256 * 192 * 4);
            gl.readPixels(0, 0, 256, 192, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL read failed');
            const colors = new Set(new Uint32Array(pixels.buffer));
            if (colors.size < 3) throw Error('Blank canvas');
            return gl.canvas.toDataURL();
          });
        }
        const result = [capture(0), capture(0.5), capture(0)];
        for (const { view } of views) view.dispose();
        model.dispose();
        return result;
      },
      { bundle, linkage },
    );
    assert.ok(initial[0] !== initial[1]);
    assert.ok(initial[0] !== changed[0]);
    assert.ok(initial[1] === changed[1]);
    assert.ok(restored.every((image, i) => image === initial[i]));
    t.diagnostic('Both PNGs restored byte for byte after independent seeks.');
  } finally {
    await browser.close();
  }
});

test('[QUERY-S009] demo controls change only the selected panel', async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 740 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(new URL('./dist/demo.html', import.meta.url).href);
    const panels = page.locator('article');
    const left = panels.first();
    const right = panels.last();
    const peer = await right.innerText();
    await left.getByLabel('Time').fill('0.75');
    await left.getByLabel('Camera').fill('28');
    await left.getByLabel('Lift').fill('0.75');
    assert.match(await left.innerText(), /0\.750 s/);
    assert.match(await left.innerText(), /28°/);
    assert.match(await left.innerText(), /1\.0000/);
    assert.equal(await right.innerText(), peer);
    assert.match(await left.innerText(), /0\.75$/);
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(
      await page
        .locator('canvas')
        .evaluateAll((elements) => elements.map((c) => c.getContext('webgl2').isContextLost())),
      [false, false],
    );
    if (process.env.DEMO_SCREENSHOT)
      await page.screenshot({ path: process.env.DEMO_SCREENSHOT, fullPage: true });
  } finally {
    await browser.close();
  }
});
