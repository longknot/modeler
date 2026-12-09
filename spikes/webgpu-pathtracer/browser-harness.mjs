import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

import { launchTestBrowser, withCleanup } from '../../scripts/browser-session.mjs';
export async function withBrowser(run) {
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../../', import.meta.url)),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  let session;
  return withCleanup(
    async () => {
      await server.listen();
      const address = server.httpServer.address();
      assert.ok(address && typeof address !== 'string');
      session = await launchTestBrowser();
      await run({
        browser: session.browser,
        url: `http://127.0.0.1:${address.port}/spikes/webgpu-pathtracer/`,
      });
    },
    () =>
      withCleanup(
        async () => session?.close(),
        () => server.close(),
      ),
  );
}
