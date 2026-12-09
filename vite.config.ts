import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: 'src/index.ts',
        language: 'src/language/index.ts',
        render: 'src/render/index.ts',
        fonts: 'src/fonts/index.ts',
        scene: 'src/scene/index.ts',
      },
      formats: ['es'],
      fileName: (_format, entryName) =>
        entryName === 'index' ? 'modeler.es.js' : `${entryName}.js`,
    },
    sourcemap: true,
    emptyOutDir: true,
  },
});
