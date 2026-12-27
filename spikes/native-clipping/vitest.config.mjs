import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Run the existing conformance tests unchanged with only the clipping import redirected.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^polygon-clipping$/,
        replacement: fileURLToPath(
          new URL(process.env.CLIP_EXACT ? './native.mjs' : './filtered.mjs', import.meta.url),
        ),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['test/conformance/geometry/*.test.ts'],
    passWithNoTests: false,
  },
});
