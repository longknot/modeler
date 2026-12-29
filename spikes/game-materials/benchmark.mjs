import { readFileSync } from 'node:fs';
import { withBrowser } from '../webgpu-pathtracer/browser-harness.mjs';

const source = readFileSync(
  process.argv[2] ?? '../third-party/chatgpt/games/Foundry-Game/arena.mdg',
  'utf8',
);
const software = process.env.MODELER_BROWSER === 'swiftshader';
const width = software ? 832 : 1280;
const height = (width * 9) / 16;
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (message) => {
    if (['log', 'error'].includes(message.type())) console.log(message.text().slice(0, 1000));
  });
  await page.route('**/__arena__', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body style="margin:0"></body>',
    }),
  );
  await page.goto(new URL('/__arena__', url).href);
  await page.evaluate(
    async (config) => {
      const { benchmark } = await import('/spikes/game-materials/frames.mjs');
      await benchmark(config);
    },
    {
      source,
      width,
      height,
      software,
      layouts: process.env.LAYOUTS === '1',
      production: process.env.PRODUCTION === '1',
      verifyOnly: process.env.VERIFY_ONLY === '1',
    },
  );
  await page.close();
});
