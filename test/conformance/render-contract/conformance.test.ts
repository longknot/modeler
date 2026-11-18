import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from './helpers.js';

// Explicit integration opt-in; the standalone runner always reports PASS or SKIP.
it.skipIf(process.env.MODELER_RENDER_BROWSER !== '1')(
  '[RND-R026] passes real WebGL2 conformance (integration: MODELER_RENDER_BROWSER=1)',
  async () => {
    const result = await promisify(execFile)(process.execPath, [
      '--import',
      'tsx',
      'scripts/render-contract-browser.ts',
    ]);
    expect(result.stdout).toContain('[RND-R026] PASS');
  },
  90_000,
);
