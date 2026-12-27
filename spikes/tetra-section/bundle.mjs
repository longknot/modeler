import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
export async function bundle(directory, { title, solid, intro, controls = '' }) {
  const here = (file) => new URL(file, directory);
  const result = await build({
    entryPoints: [fileURLToPath(here('main.mjs'))],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    write: false,
    minify: true,
  });
  const license = await readFile(here('../../node_modules/earcut/LICENSE'), 'utf8');
  const template = await readFile(new URL('template.html', import.meta.url), 'utf8');
  const script = `/* Earcut\n${license}*/\n${result.outputFiles[0].text}`;
  await writeFile(
    here('index.html'),
    template
      .replaceAll('{{title}}', title)
      .replaceAll('{{solid}}', solid)
      .replace('{{intro}}', intro)
      .replace('{{controls}}', controls)
      .replace('/*BUNDLE*/', () => script),
  );
}
