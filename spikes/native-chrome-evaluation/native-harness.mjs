// Evaluation-only replacement for the existing launch helper. Test assertions stay unchanged.
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '../../../modeler-playground/node_modules/playwright/index.mjs';
import { cleanupNative, launchNative } from './native-chrome.mjs';
export async function withBrowser(run) {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../../', import.meta.url)),
    logLevel: 'error',
    plugins: [
      {
        name: 'native-gpu-check',
        configureServer(server) {
          server.middlewares.use('/native-gpu-check.html', (_req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end('<!doctype html><body></body>');
          });
        },
      },
    ],
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  let launch;
  let browser;
  let session;
  let runError;
  let cleanupError;
  try {
    await server.listen();
    const address = server.httpServer.address();
    const origin = `http://127.0.0.1:${address.port}`;
    launch = await launchNative(true);
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${launch.port}`, { timeout: 10000 });
    session = await browser.newBrowserCDPSession();
    const page = await browser.newPage();
    await page.goto(`${origin}/native-gpu-check.html`);
    const gpu = await page.evaluate(async () => {
      const adapter = await navigator.gpu.requestAdapter();
      return {
        vendor: adapter?.info.vendor,
        architecture: adapter?.info.architecture,
        fallback: adapter?.info.isFallbackAdapter ?? adapter?.isFallbackAdapter,
      };
    });
    await page.close();
    if (gpu.vendor !== 'nvidia' || gpu.fallback !== false)
      throw Error(`Native GPU unavailable: ${JSON.stringify(gpu)}`);
    console.log(`NATIVE_GPU ${JSON.stringify(gpu)}`);
    await run({ browser, url: `${origin}/spikes/webgpu-pathtracer/` });
  } catch (error) {
    runError = error;
  } finally {
    if (session) await session.send('Browser.close').catch(() => {});
    await browser?.close().catch(() => {});
    try {
      if (launch) {
        const cleanup = await cleanupNative(launch);
        if (!cleanup.profileRemoved)
          cleanupError = Error('Owned native test profile was not removed');
        else console.log('NATIVE_PROFILE_CLEANED');
      }
    } catch (error) {
      cleanupError = error;
    }
    await server.close().catch((error) => {
      cleanupError ??= error;
    });
  }
  if (runError && cleanupError) throw new AggregateError([runError, cleanupError]);
  if (runError) throw runError;
  if (cleanupError) throw cleanupError;
}
