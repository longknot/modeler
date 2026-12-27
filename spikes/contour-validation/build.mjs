import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const page = await readFile(new URL('./demo.html', import.meta.url), 'utf8');
const output = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: {
      entry: fileURLToPath(new URL('./app.mjs', import.meta.url)),
      name: 'Validation',
      formats: ['iife'],
      fileName: () => 'app.js',
    },
  },
});
const code = output[0].output[0].code;
await writeFile(
  new URL('./index.html', import.meta.url),
  page.replace('/*code*/', () => code.replace(/<\/script/gi, '<\\/script')),
);
