import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const here = new URL('.', import.meta.url);
const assets = new URL('../../../modeler-playground/public/samples/mechanical/', here);
const read = (file, encoding = 'base64') => readFileSync(new URL(file, assets), encoding);
const data = {
  source: read('vingslag-flight.mdg', 'utf8'),
  hdr: read('reed-bed.hdr'),
  music: read('vingslag-flight.mp3'),
};
const result = await build({
  entryPoints: [fileURLToPath(new URL('viewer.js', here))],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  loader: { '.wgsl': 'text' },
  plugins: [
    {
      name: 'scene',
      setup(b) {
        b.onResolve({ filter: /^flight-assets$/ }, () => ({
          path: 'flight-assets',
          namespace: 'assets',
        }));
        b.onLoad({ filter: /.*/, namespace: 'assets' }, () => ({
          contents: JSON.stringify(data),
          loader: 'json',
        }));
      },
    },
  ],
});
const html = readFileSync(new URL('viewer.html', here), 'utf8').replace(
  '/*BUNDLE*/',
  () => result.outputFiles[0].text,
);
mkdirSync(new URL('../../../outputs/', here), { recursive: true });
writeFileSync(new URL('../../../outputs/vingslag-lens.html', here), html);
