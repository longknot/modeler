import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { chromium } from 'playwright';
import { bundle } from './bundle.mjs';
import { examples } from './fixtures.mjs';

const code = await bundle();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('console', (message) => console.log(message.text()));
  await page.addScriptTag({ content: code });
  const rows = await page.evaluate((examples) => {
    const { methods, prepare, run } = window.Experiment;
    const jobs = examples.map(([name, source]) => ({ name, job: prepare(source) }));
    let sink = 0;
    function batch(job, m, n) {
      const start = performance.now();
      for (let i = 0; i < n; i++) sink += run(job, m).contours.length;
      return performance.now() - start;
    }
    const rows = [];
    for (const reverse of [false, true]) {
      for (let i = 0; i < 30; i++) for (const m of methods) batch(jobs[i % jobs.length].job, m, 1);
      const order = reverse ? jobs.slice().reverse() : jobs;
      for (const { name, job } of order) {
        const samples = Object.fromEntries(methods.map((m) => [m, []]));
        const sizes = {};
        for (const m of methods) {
          let n = 1;
          let time = batch(job, m, n);
          while (time < 3 && n < 4096) {
            n *= 2;
            time = batch(job, m, n);
          }
          sizes[m] = Math.max(1, Math.round((10 * n) / Math.max(time, 0.1)));
        }
        for (let i = 0; i < 11; i++)
          for (let k = 0; k < methods.length; k++) {
            const method = methods[(i + (i % 2 ? k : methods.length - 1 - k)) % methods.length];
            const ms = batch(job, method, sizes[method]) / sizes[method];
            if (i >= 2) samples[method].push(ms);
          }
        const medians = {};
        for (const m of methods) {
          const sorted = samples[m].sort((a, b) => a - b);
          medians[m] = [2, 4, 6].map((i) => Number(sorted[i].toPrecision(5)));
        }
        rows.push({ name, reverse, ...medians });
        console.log(reverse ? 'R' : 'F', name, ...methods.map((m) => medians[m][1]));
      }
    }
    if (!sink) throw Error('No output');
    return rows;
  }, examples);
  await writeFile(
    new URL('./timings.json', import.meta.url),
    `${JSON.stringify({ browser: browser.version(), cpu: cpus()[0].model, rows }, null, 2)}\n`,
  );
} finally {
  await browser.close();
}
