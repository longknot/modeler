import { writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { chromium } from 'playwright';
import { bundle } from './probe.mjs';

const reverse = process.argv.includes('--reverse');
const code = await bundle();
const reference = await bundle('Reference');
const browser = await chromium.launch({ args: ['--disable-background-timer-throttling'] });
try {
  const page = await browser.newPage();
  page.on('console', (message) => console.log(message.text()));
  await page.addScriptTag({ content: reference });
  await page.addScriptTag({ content: code });
  const data = await page.evaluate(
    (reverse) => window.Probe.run(window.Reference, window.Probe, { reverse }),
    reverse,
  );
  const results = { browser: `Chromium ${browser.version()}`, cpu: cpus()[0].model, ...data };
  await writeFile(
    new URL(reverse ? './reverse.json' : './results.json', import.meta.url),
    `${JSON.stringify(results, null, 2)}\n`,
  );
} finally {
  await browser.close();
}
