import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
const root = new URL('./', import.meta.url);
const bundle = await build({
  entryPoints: [new URL('app.mjs', root).pathname],
  bundle: true,
  platform: 'browser',
  minify: true,
  write: false,
});
const read = (path) => readFile(new URL(path, root), 'utf8');
const notices = await Promise.all(
  [
    '../../LICENSE',
    '../../node_modules/earcut/LICENSE',
    '../../node_modules/@fredli74/typr/LICENSE',
  ].map(read),
);
const html = (await read('demo.html'))
  .replace('/* BUNDLE */', () => bundle.outputFiles[0].text.replaceAll('</script', '<\\/script'))
  .replace(
    '<!-- Notices -->',
    () =>
      `<!-- Modeler.js engine source https://github.com/longknot/modeler\n${notices.join('\n')} -->`,
  );
await writeFile(new URL('displacement.html', root), html);
