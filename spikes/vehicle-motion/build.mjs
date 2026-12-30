import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
const base = new URL('./', import.meta.url);
const read = (name) => readFile(new URL(name, base), 'utf8');
const result = await build({
  entryPoints: [new URL('app.mjs', base).pathname],
  platform: 'browser',
  bundle: true,
  write: false,
  minify: true,
});
const notices = await Promise.all(
  [
    '../../LICENSE',
    '../../node_modules/earcut/LICENSE',
    '../../node_modules/@fredli74/typr/LICENSE',
  ].map(read),
);
const html = (await read('index.html'))
  .replace('/* bundle */', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
  .replace(
    '</html>',
    () =>
      `<!-- Modeler.js engine source https://github.com/longknot/modeler\n${notices.join('\n')} -->\n</html>`,
  );
await mkdir(new URL('../../../outputs/', base), { recursive: true });
await writeFile(new URL('../../../outputs/dustline.html', base), html);
