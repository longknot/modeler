import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R029] [RND-R033] [RND-R189] [RND-R190] [RND-R191] [RND-R193] [RND-R194] [RND-R197] WebGPU real raster conformance (integration)',
  async () => {
    const result = await promisify(execFile)(process.execPath, [
      '--import',
      'tsx',
      'scripts/webgpu-browser.ts',
    ]);
    expect(result.stdout).toContain('PASS');
  },
  90000,
);
