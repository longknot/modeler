import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const here = (file) => new URL(file, import.meta.url);
const result = await build({
  entryPoints: [fileURLToPath(here('viewer.mjs'))],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  minify: true,
});
const license = await readFile(here('../../node_modules/earcut/LICENSE'), 'utf8');
const template = await readFile(here('template.html'), 'utf8');
const script = `/* Earcut\n${license}*/\n${result.outputFiles[0].text}`;
await writeFile(
  here('index.html'),
  template.replace('/*BUNDLE*/', () => script),
);
