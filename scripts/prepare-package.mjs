import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(process.argv[2] ?? `${root}/dist`);
await mkdir(dist, { recursive: true });
// Keep the original .cjs.map reference and .cjs artifacts for existing hosts.
await readFile(`${dist}/modeler.umd.cjs.map`);
await copyFile(`${dist}/modeler.umd.cjs`, `${dist}/modeler.umd.js`);
const notices = ['Bundled third-party software\n'];
for (const name of ['earcut', '@fredli74/typr']) {
  const dependency = `${root}/node_modules/${name}`;
  const pkg = JSON.parse(await readFile(`${dependency}/package.json`, 'utf8'));
  const license = (await readFile(`${dependency}/LICENSE`, 'utf8')).trim();
  notices.push(`${pkg.name}@${pkg.version}\nLicense: ${pkg.license}\n\n${license}\n`);
}
await writeFile(`${dist}/THIRD_PARTY_NOTICES.txt`, notices.join('\n---\n\n'));
