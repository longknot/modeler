import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'Modeler',
      formats: ['es', 'umd'],
      fileName: (format) => (format === 'es' ? 'modeler.es.js' : 'modeler.umd.cjs'),
    },
    sourcemap: true,
    emptyOutDir: true,
  },
});
