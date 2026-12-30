import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { experiment } from './bundle.mjs';
const { project } = await experiment();
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const source = await read('layered.mdg');
const pack = ({ positions }) =>
  Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength).toString('base64');
const data = {};
for (const [id, args] of [
  ['down', ', 0, -1, 0'],
  ['up', ', 0, 1, 0'],
  ['nearest', ''],
]) {
  const clause = `project(SHELVES${args})`;
  const r = project(source.replace('project(SHELVES, 0, -1, 0)', clause));
  data.target ??= pack(r.surfaces.get('SHELVES'));
  data[id] = {
    clause,
    sites: r.sites.map(({ origin, hit }) => [origin, hit?.position]),
    markers: pack(r.geometry),
  };
}
const viewer = await read('viewer.mjs');
const html = (await read('preview.html'))
  .replace('/* data */', () => JSON.stringify(data))
  .replace('/* viewer */', () => viewer);
const out = new URL('../../../outputs/', import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL('surface-projection.html', out), html);
