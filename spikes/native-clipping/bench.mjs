import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { chromium } from 'playwright';
import { examples } from '../boolean-sweep/fixtures.mjs';
import { make } from './bundle.mjs';
import { stress } from './cases.mjs';

const builds = {};
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('console', (message) => console.log(message.text()));
  // Each UMD must work in isolation without access to the other script.
  for (const native of [false, true, 'filtered']) {
    const key = native === 'filtered' ? 'filtered' : native ? 'native' : 'reference';
    const { code, ...meta } = await make(native, true);
    builds[key] = meta;
    const isolated = await browser.newPage();
    await isolated.addScriptTag({ content: code });
    const compiled = await isolated.evaluate(
      (examples) =>
        examples.map(([name, source]) => {
          const r = window.Modeler.compileGeometry(source);
          if (!r.ok) throw Error(name + JSON.stringify(r.diagnostics));
          return r.geometry.positions.length / 12;
        }),
      examples,
    );
    assert(compiled.every((n) => n >= 0));
    builds[key].triangles = compiled;
    console.log(key, meta.bytes, meta.gzip, meta.packages.join(','));
    await isolated.close();
    await page.addScriptTag({ content: (await make(native)).code });
  }
  assert.deepEqual(builds.native.triangles, builds.reference.triangles);
  assert.deepEqual(builds.filtered.triangles, builds.reference.triangles);
  const timings = await page.evaluate(
    ({ examples, raw }) => {
      const engines = [window.Reference, window.Native, window.Filtered];
      let sink = 0;
      const jobs = raw.map(([name, op, input]) => ({
        name,
        type: 'clip',
        perform: (i) => {
          sink += engines[i].raw(op, input).length;
        },
      }));
      for (const [name, source] of examples) {
        const scenes = engines.map((engine) => engine.read(source));
        jobs.push({
          name,
          type: 'sample',
          perform: (i) => {
            const result = engines[i].sample(scenes[i]);
            if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
            sink += result.buffers.positions.length;
          },
        });
      }
      const rows = [];
      for (const reverse of [false, true]) {
        for (let k = 0; k < 3; k++)
          for (const job of jobs) for (const i of [0, 1, 2]) job.perform(i);
        for (const { name, type, perform } of reverse ? jobs.slice().reverse() : jobs) {
          const batch = (i, n) => {
            const start = performance.now();
            for (let j = 0; j < n; j++) perform(i);
            return performance.now() - start;
          };
          const counts = engines.map((_, i) => {
            let n = 1;
            let ms = batch(i, n);
            while (ms < 3 && n < 4096) {
              n *= 2;
              ms = batch(i, n);
            }
            return Math.max(1, Math.round((8 * n) / Math.max(ms, 0.1)));
          });
          const samples = [[], [], []];
          for (let r = 0; r < 11; r++)
            for (let j = 0; j < 3; j++) {
              const i = (r + (reverse ? 2 - j : j)) % 3;
              const time = batch(i, counts[i]) / counts[i];
              if (r >= 2) samples[i].push(time);
            }
          const [reference, native, filtered] = samples.map((times) => {
            times.sort((a, b) => a - b);
            return [2, 4, 6].map((j) => Number(times[j].toPrecision(5)));
          });
          rows.push({ name, type, reverse, reference, native, filtered });
          console.log(
            reverse ? 'R' : 'F',
            name,
            reference[1],
            native[1],
            filtered[1],
            (reference[1] / filtered[1]).toFixed(2),
          );
        }
      }
      if (!sink) throw Error('Missing output');
      return rows;
    },
    { examples, raw: stress() },
  );
  const result = { browser: browser.version(), cpu: cpus()[0].model, builds, timings };
  await writeFile(new URL('bench.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
} finally {
  await browser.close();
}
