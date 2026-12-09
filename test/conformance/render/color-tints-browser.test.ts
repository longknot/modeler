import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

it.skipIf(process.env.MODELER_TINT_BROWSER !== '1')(
  '[RND-R089] [RND-R090] [RND-R091] native GPU tint vectors interpolation and accepted resources',
  async () => {
    const result = await promisify(execFile)(
      process.execPath,
      ['scripts/color-tints-browser.mjs'],
      { timeout: 180000 },
    );
    expect(result.stdout).toContain('PASS native tints');
  },
  190000,
);
