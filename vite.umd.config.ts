import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'Modeler',
      formats: ['umd'],
      fileName: () => 'modeler.umd.cjs',
    },
    sourcemap: true,
    emptyOutDir: false,
  },
});
