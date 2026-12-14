import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../modeler-playground/node_modules/playwright/index.mjs';
import { createServer } from '../../../modeler-playground/node_modules/vite/dist/node/index.js';
import { compatibility, webappSmoke } from './compatibility.mjs';
import { gpuProbes } from './gpu-probes.mjs';
import { cleanupNative, launchNative } from './native-chrome.mjs';
import { renderCases } from './render-cases.mjs';
const output = process.env.NATIVE_EVAL_OUTPUT ?? '/tmp/modeler-native-chrome-evaluation';
await mkdir(output, { recursive: true });
const root = fileURLToPath(new URL('../../../modeler-playground', import.meta.url));
const library = `/@fs${fileURLToPath(new URL('../../src', import.meta.url))}`;
const server = await createServer({
  root,
  configFile: fileURLToPath(new URL('../../../modeler-playground/vite.config.ts', import.meta.url)),
  logLevel: 'error',
  resolve: {
    alias: { '/src/render': fileURLToPath(new URL('../../src/render', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    port: 0,
    hmr: false,
    fs: { allow: [fileURLToPath(new URL('../../../', import.meta.url))] },
  },
  plugins: [
    {
      name: 'native-eval-page',
      configureServer(server) {
        server.middlewares.use('/native-eval.html', (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end('<!doctype html><body></body>');
        });
      },
    },
  ],
});
const results = [];
try {
  await server.listen();
  const address = server.httpServer.address();
  const url = `http://127.0.0.1:${address.port}/native-eval.html`;
  for (const mode of process.env.NATIVE_ONLY
    ? ['native-high-performance']
    : ['native-default', 'native-high-performance', 'swiftshader']) {
    let launch;
    let browser;
    let session;
    const started = performance.now();
    try {
      if (mode === 'swiftshader')
        browser = await chromium.launch({
          headless: true,
          args: [
            '--no-sandbox',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--enable-unsafe-webgpu',
            '--use-vulkan=swiftshader',
            '--enable-features=Vulkan',
            '--disable-vulkan-surface',
          ],
        });
      else {
        launch = await launchNative(mode === 'native-high-performance');
        await writeFile(`${output}/${mode}-launch.json`, JSON.stringify(launch, null, 2));
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${launch.port}`, {
          timeout: 10000,
        });
      }
      console.log(
        JSON.stringify({
          mode,
          connected: true,
          browser: browser.version(),
          launchMs: performance.now() - started,
        }),
      );
      session = await browser.newBrowserCDPSession();
      const system = await session.send('SystemInfo.getInfo');
      const page = await browser.newPage({
        viewport: { width: 640, height: 480 },
        acceptDownloads: true,
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(url, { timeout: 15000 });
      const gpu = await page.evaluate(async () => {
        const list = [];
        for (const preference of [undefined, 'high-performance']) {
          const adapter = await navigator.gpu?.requestAdapter(
            preference ? { powerPreference: preference } : {},
          );
          list.push(
            adapter
              ? {
                  preference: preference ?? 'default',
                  vendor: adapter.info.vendor,
                  architecture: adapter.info.architecture,
                  device: adapter.info.device,
                  description: adapter.info.description,
                  isFallbackAdapter:
                    adapter.info.isFallbackAdapter ?? adapter.isFallbackAdapter ?? null,
                }
              : null,
          );
        }
        return { secure: isSecureContext, webgpu: !!navigator.gpu, adapters: list };
      });
      if (
        mode === 'native-high-performance' &&
        (gpu.adapters[0]?.vendor !== 'nvidia' || gpu.adapters[0]?.isFallbackAdapter !== false)
      )
        throw Error('High-performance mode did not select a native NVIDIA adapter');
      const row = {
        mode,
        browser: browser.version(),
        gpu,
        devices: system.gpu.devices,
        renderer: system.gpu.auxAttributes?.glRenderer,
        errors,
      };
      results.push(row);
      console.log(JSON.stringify(row));
      if (mode !== 'native-default') {
        if (process.env.NATIVE_PROBES) {
          row.probes = await gpuProbes(page, library);
          console.log(JSON.stringify({ mode, probes: row.probes }));
        }
        row.cases = [];
        for (const rendered of await renderCases(page, library)) {
          const { png, pixels, ...summary } = rendered;
          row.cases.push(summary);
          await writeFile(`${output}/${mode}-${rendered.sample}.png`, Buffer.from(png, 'base64'));
          await writeFile(`${output}/${mode}-${rendered.sample}.rgba`, Buffer.from(pixels));
          console.log(JSON.stringify({ mode, case: summary }));
        }
        row.compatibility = await compatibility(browser, page, session, launch, output);
        console.log(JSON.stringify({ mode, compatibility: row.compatibility }));
        if (mode === 'native-high-performance') {
          row.webapp = await webappSmoke(browser, new URL(url).origin, output);
          console.log(JSON.stringify({ mode, webapp: row.webapp }));
        }
      }
      await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
      await page.screenshot({ path: `${output}/${mode}-connection.png` });
      await page.close();
    } catch (error) {
      results.push({ mode, error: String(error) });
      console.error(mode, String(error));
      await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
    } finally {
      if (session) await session.send('Browser.close').catch(() => {});
      await browser?.close().catch(() => {});
      if (launch) {
        const cleanup = await cleanupNative(launch);
        console.log(JSON.stringify({ mode, cleanup }));
        await writeFile(`${output}/${mode}-cleanup.json`, JSON.stringify(cleanup));
      }
    }
  }
} finally {
  await server.close();
}
if (results.some((row) => row.error)) process.exitCode = 1;
