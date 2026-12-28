import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(process.argv[2] ?? `${root}/dist`);
await mkdir(dist, { recursive: true });
// Keep the original .cjs.map reference and .cjs artifacts for existing hosts.
await readFile(`${dist}/modeler.umd.cjs.map`);
for (const name of ['modeler.js', 'modeler.umd.js']) {
  await copyFile(`${dist}/modeler.umd.cjs`, `${dist}/${name}`);
}
const notices = ['Bundled third-party software\n'];
const licenses = {
  earcut: 'LICENSE',
  '@fredli74/typr': 'LICENSE',
};
for (const [name, file] of Object.entries(licenses)) {
  const dependency = `${root}/node_modules/${name}`;
  const pkg = JSON.parse(await readFile(`${dependency}/package.json`, 'utf8'));
  const license = (await readFile(`${dependency}/${file}`, 'utf8')).trim();
  if (!license) throw Error(`Missing license for ${name}`);
  notices.push(`${pkg.name}@${pkg.version}\nLicense: ${pkg.license}\n\n${license}\n`);
}
await writeFile(`${dist}/THIRD_PARTY_NOTICES.txt`, notices.join('\n---\n\n'));
