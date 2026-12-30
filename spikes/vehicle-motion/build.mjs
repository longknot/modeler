import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
const base = new URL('./', import.meta.url);
const read = (name) => readFile(new URL(name, base), 'utf8');
const mdg = process.argv.includes('--mdg');
const models = mdg
  ? (
      await Promise.all(
        ['scenery', 'vehicle'].map(
          async (name) =>
            `<script type="text/plain" id="${name}-mdg">\n${await read(`mdg/${name}.mdg`)}\n</script>`,
        ),
      )
    ).join('\n')
  : '';
const result = await build({
  entryPoints: [new URL(mdg ? 'mdg/start.mjs' : 'classic.mjs', base).pathname],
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
  .replace('<title>Dustline', mdg ? '<title>Dustline MDG' : '<title>Dustline')
  .replace('<script>/* bundle */', () => `${models}\n<script>/* bundle */`)
  .replace('/* bundle */', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
  .replace(
    '</html>',
    () =>
      `<!-- Modeler.js engine source https://github.com/longknot/modeler\n${notices.join('\n')} -->\n</html>`,
  );
await mkdir(new URL('../../../outputs/', base), { recursive: true });
await writeFile(
  new URL(mdg ? '../../../outputs/dustline-mdg.html' : '../../../outputs/dustline.html', base),
  html,
);
