import { expect, it } from 'vitest';
import {
  createWebGPUPathTracerBackend,
  validateTracerOptions,
} from '../../../src/render/pathtracer/backend.js';
it('[RND-R104] defaults Fresnel suppression off and snapshots an explicit boolean', () => {
  expect(validateTracerOptions().suppressFresnel).toBe(false);
  expect(validateTracerOptions({ suppressFresnel: false }).suppressFresnel).toBe(false);
  const input = { suppressFresnel: true };
  const resolved = validateTracerOptions(input);
  input.suppressFresnel = false;
  expect(resolved.suppressFresnel).toBe(true);
});
it('[RND-R104] rejects nonboolean suppression before platform acquisition', async () => {
  for (const suppressFresnel of [null, 0, 1, 'true', [], {}]) {
    await expect(
      createWebGPUPathTracerBackend({} as HTMLCanvasElement, { suppressFresnel } as never),
    ).rejects.toMatchObject({ code: 'RND-E008' });
  }
});
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R104] verifies native GPU suppression, retained TIR, branch weights and captures',
  async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const result = await promisify(execFile)(process.execPath, [
      'scripts/fresnel-suppression-browser.mjs',
    ]);
    expect(result.stdout).toContain('PASS [RND-R104]');
  },
  240000,
);
