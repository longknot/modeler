import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = new URL('./', import.meta.url);
const bundle = await build({
  absWorkingDir: fileURLToPath(root),
  stdin: {
    contents: "export {prepare} from './connect.ts';export {examples} from './examples.ts';",
    resolveDir: fileURLToPath(root),
  },
  bundle: true,
  globalName: 'spike',
  write: false,
  platform: 'browser',
  minify: true,
});
const html = await readFile(new URL('demo.html', root), 'utf8');
await writeFile(
  process.argv[2] ?? 'connect-demo.html',
  html.replace('/* BUNDLE */', () =>
    bundle.outputFiles[0].text.replaceAll('</script', '<\\/script'),
  ),
);
