import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it.skipIf(process.env.MODELER_ANIMATION_BROWSER !== '1')(
  '[ANIM-R026] renders orbital and axial landmarks on both real raster backends (integration)',
  async () => {
    const result = await promisify(execFile)(process.execPath, [
      '--import',
      'tsx',
      'scripts/animation-browser.ts',
    ]);
    expect(result.stdout).toContain('PASS');
    expect(result.stdout).toContain('webgl2');
    expect(result.stdout).toContain('webgpu');
  },
  90000,
);
