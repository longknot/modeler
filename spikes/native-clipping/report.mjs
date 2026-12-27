import { readFile, writeFile } from 'node:fs/promises';
import { examples } from '../boolean-sweep/fixtures.mjs';
import { load } from './bundle.mjs';
const file = (name) => new URL(name, import.meta.url);
const read = (name) => readFile(file(name), 'utf8');
const source = examples.find(([name]) => name === 'Odd parity')[1];
const shapes = [];
for (const native of [false, 'filtered']) {
  const api = await load(native);
  const { profile } = api.sample(api.read(source));
  shapes.push(profile.contours.map((c) => c.points.map((p) => p.position.slice(0, 2))));
}
const center = shapes[0].flat().find(([x, y]) => x === 0 && y > 1 && y < 1.1);
if (!center) throw Error('Revisit the upper XOR junction');
const data = {
  shapes,
  center,
  source,
  bench: JSON.parse(await read('bench.json')),
  checks: JSON.parse(await read('checks.json')),
};
const app = await read('view.mjs');
const page = (await read('template.html')).replace(
  '/*script*/',
  () => `const data=${JSON.stringify(data).replaceAll('<', '\\u003c')};\n${app}`,
);
await writeFile(file('index.html'), page);
