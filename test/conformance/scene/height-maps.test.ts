import { crc32, deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { compileGeometry } from '../../../src/index.js';
import {
  type SceneManifest,
  loadScene,
  loadSceneResource,
  parseSceneManifest,
} from '../../../src/scene/index.js';

function u32(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(name: string, data = Buffer.alloc(0)) {
  const body = Buffer.concat([Buffer.from(name), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
}
function png(
  raw: number[],
  kind = 0,
  width = 2,
  height = 2,
  depth = 8,
  interlace = 0,
  extra = Buffer.alloc(0),
) {
  const encoded = deflateSync(Buffer.from(raw));
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk(
      'IHDR',
      Buffer.concat([u32(width), u32(height), Buffer.from([depth, kind, 0, 0, interlace])]),
    ),
    extra,
    chunk('IDAT', encoded.subarray(0, 3)),
    chunk('IDAT', encoded.subarray(3)),
    chunk('IEND'),
  ]);
}
const rows = [0, 0, 255, 0, 128, 64];
const image = png(rows);
const asset = (uri: string) => ({ kind: 'heightmap' as const, uri });
const embedded = (data: Buffer) => asset(`data:image/png;base64,${data.toString('base64')}`);
const source =
  'startshape S\nrule S {material {displacement "H" midpoint 0} VERTEX {v 1} VERTEX {x 1 u 1 v 1} VERTEX {y 1}}';
const scene: SceneManifest = {
  version: 1,
  source: `data:,${encodeURIComponent(source)}`,
  resources: { H: asset('relief.png') },
};
it('[API-R069] prepares named maps and preserves lazy images, ordinary bytes and loader isolation', async () => {
  const manifest: SceneManifest = {
    ...scene,
    resources: {
      ...scene.resources,
      ['__proto__']: embedded(image),
      Photo: { kind: 'image', uri: 'other.png' },
    },
  };
  const fetched: string[] = [];
  const options = {
    baseURL: 'https://example.test/a/demo.scene.json',
    load: async (url: string) => {
      fetched.push(url);
      return image;
    },
  };
  const result = await loadScene(manifest, options);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  expect(fetched).toEqual(['https://example.test/a/relief.png']);
  const maps = result.value.heightMaps;
  expect(maps?.H).toEqual({
    width: 2,
    height: 2,
    data: Uint8Array.of(0, 255, 128, 64),
  });
  expect(maps?.__proto__).toEqual(maps?.H);
  expect(maps?.__proto__).not.toBe(maps?.H);
  expect(compileGeometry(result.value.source, result.value).geometry?.positions[6]).toBe(1);
  expect((await loadSceneResource(manifest, 'H', options)).value).toEqual(Uint8Array.from(image));
  expect((await loadScene({ version: 1, source: scene.source })).value?.heightMaps).toBeUndefined();
  for (const resources of [
    { H: { ...asset('a'), format: 'png' } },
    { H: { ...asset('a'), params: {} } },
    { ['h'.repeat(257)]: asset('a') },
    Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i, asset('x')])),
  ]) {
    expect(parseSceneManifest(JSON.stringify({ ...scene, resources })).diagnostics[0]?.code).toBe(
      'API-E006',
    );
  }
  expect(parseSceneManifest(JSON.stringify({ ...scene, thumbnail: { resource: 'H' } })).ok).toBe(
    false,
  );
});
it('[API-R070] unfilters rows 0 through 4 across IDAT boundaries with no gamma transfer', async () => {
  const input = png(
    [0, 5, 20, 1, 7, 18, 2, 1, 2, 3, 6, 12, 4, 1, 1],
    0,
    2,
    5,
    8,
    0,
    chunk('gAMA', u32(45455)),
  );
  const result = await loadScene({
    ...scene,
    resources: { H: embedded(input) },
  });
  expect(result.value?.heightMaps?.H?.data).toEqual(
    Uint8Array.of(5, 20, 7, 25, 8, 27, 10, 30, 11, 31),
  );
  for (const [kind, pixel] of [
    [2, [80, 80, 80]],
    [4, [80, 255]],
    [6, [80, 80, 80, 255]],
  ] as const) {
    const row = [1, ...pixel, ...pixel.map(() => 0)];
    const r = await loadScene({
      ...scene,
      resources: { H: embedded(png([...row, ...row], kind)) },
    });
    expect(r.value?.heightMaps?.H?.data).toEqual(new Uint8Array(4).fill(80));
  }
});
it('[API-R069] [API-R070] fails atomically on invalid, unsupported or oversized PNG resources', async () => {
  const corrupt = Buffer.from(image);
  corrupt[31] = 0;
  for (const bad of [
    Buffer.of(1),
    corrupt,
    image.subarray(0, -1),
    Buffer.concat([image, Buffer.of(0)]),
    png([5, ...rows.slice(1)]),
    png(rows.slice(1)),
    png([...rows, 0]),
    png(rows, 0, 2, 2, 16),
    png(rows, 0, 2, 2, 8, 1),
    png(rows, 3),
    png(rows, 0, 4097, 4096),
    png(rows, 0, 2, 2, 8, 0, chunk('tRNS', Buffer.of(0, 1))),
    png([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2),
    png(new Array(18).fill(0), 6),
  ]) {
    const r = await loadScene({
      ...scene,
      resources: { H: embedded(image), Bad: embedded(bad) },
    });
    expect(r).toMatchObject({
      ok: false,
      value: null,
      diagnostics: [{ code: 'API-E007', message: expect.stringContaining('Bad') }],
    });
  }
});
