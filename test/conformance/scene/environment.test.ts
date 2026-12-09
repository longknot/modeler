import { expect, it } from 'vitest';
import {
  decodeRadianceHDR,
  loadSceneEnvironment,
  parseSceneManifest,
} from '../../../src/scene/index.js';

function hdr(data: number[], resolution = '-Y 1 +X 1', extra = ''): Uint8Array {
  const header = new TextEncoder().encode(
    `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n${extra}\n${resolution}\n`,
  );
  return Uint8Array.from([...header, ...data]);
}
const pixel = [128, 64, 32, 129];

it('[API-R030] decodes linear RGBE, black, header corrections and owns its output', () => {
  const bytes = hdr([...pixel, 23, 45, 67, 0], '-Y 1 +X 2', 'EXPOSURE=2\nCOLORCORR=1 2 4\n');
  const result = decodeRadianceHDR(bytes);
  expect(result.ok).toBe(true);
  if (!result.ok) throw Error('HDR decoding failed');
  expect(result.value.width).toBe(2);
  expect(result.value.height).toBe(1);
  expect(Array.from(result.value.pixels)).toEqual([
    1.00390625 / 2,
    0.50390625 / 4,
    0.25390625 / 8,
    0,
    0,
    0,
  ]);
  bytes.fill(0);
  expect(result.value.pixels[0]).toBe(1.00390625 / 2);
  const crlf = hdr(pixel);
  const header = new TextEncoder().encode('#?RGBE\r\nFORMAT=32-bit_rle_rgbe\r\n\r\n-Y 1 +X 1\r\n');
  expect(decodeRadianceHDR(Uint8Array.from([...header, ...crlf.slice(-4)]))).toEqual(
    decodeRadianceHDR(hdr(pixel)),
  );
});

it('[API-R030] normalizes every supported signed Y/X orientation', () => {
  const colors = [
    [128, 0, 0, 129],
    [0, 128, 0, 129],
    [0, 0, 128, 129],
    [128, 128, 128, 129],
  ];
  const canonical = decodeRadianceHDR(hdr(colors.flat(), '-Y 2 +X 2'));
  for (const [resolution, order] of [
    ['-Y 2 -X 2', [1, 0, 3, 2]],
    ['+Y 2 +X 2', [2, 3, 0, 1]],
    ['+Y 2 -X 2', [3, 2, 1, 0]],
  ] as const)
    expect(
      decodeRadianceHDR(
        hdr(
          order.flatMap((i) => colors[i] ?? []),
          resolution,
        ),
      ),
    ).toEqual(canonical);
});

it('[API-R030] decodes old repeat runs and modern literal/repeat channel packets', () => {
  expect(decodeRadianceHDR(hdr([...pixel, 1, 1, 1, 0, 1, 1, 1, 1], '-Y 1 +X 257'))).toEqual(
    decodeRadianceHDR(hdr(Array.from({ length: 257 }, () => pixel).flat(), '-Y 1 +X 257')),
  );
  expect(decodeRadianceHDR(hdr([...pixel, 1, 1, 1, 1], '-Y 1 +X 2'))).toEqual(
    decodeRadianceHDR(hdr([...pixel, ...pixel], '-Y 1 +X 2')),
  );
  const encoded = [2, 2, 0, 8, 2, 128, 64, 134, 32, 136, 64, 136, 32, 136, 129];
  const flat = [
    128,
    64,
    32,
    129,
    64,
    64,
    32,
    129,
    ...Array.from({ length: 6 }, () => [32, 64, 32, 129]).flat(),
  ];
  expect(decodeRadianceHDR(hdr(encoded, '-Y 1 +X 8'))).toEqual(
    decodeRadianceHDR(hdr(flat, '-Y 1 +X 8')),
  );
});

it('[API-R030] rejects malformed, truncated and oversized HDR without throwing', () => {
  const invalid = [
    new Uint8Array(),
    new Uint8Array(16 * 1024 * 1024 + 1),
    hdr(pixel.slice(0, 3)),
    hdr([...pixel, 0]),
    hdr(pixel, '-Y 0 +X 1'),
    hdr(pixel, '-Y 4097 +X 1'),
    hdr(pixel, '-Y 4096 +X 4096'),
    hdr(pixel, '+X 1 -Y 1'),
    hdr([255, 0, 0, 200]),
    hdr([1, 1, 1, 1]),
    hdr([...pixel, 1, 1, 1, 2], '-Y 1 +X 2'),
    hdr([...pixel, ...Array.from({ length: 5 }, () => [1, 1, 1, 0]).flat()], '-Y 1 +X 2'),
    hdr([2, 2, 0, 7], '-Y 1 +X 8'),
    hdr([2, 2, 0, 8, 0], '-Y 1 +X 8'),
    hdr([2, 2, 0, 8, 137, 128], '-Y 1 +X 8'),
    hdr([2, 2, 0, 8, 8, 128], '-Y 1 +X 8'),
    hdr(pixel, '-Y 1 +X 1', 'EXPOSURE=0\n'),
    hdr(pixel, '-Y 1 +X 1', 'EXPOSURE=1e300\nEXPOSURE=1e300\n'),
    hdr(pixel, '-Y 1 +X 1', 'EXPOSURE=1e-300\nEXPOSURE=1e-300\n'),
    hdr(pixel, '-Y 1 +X 1', 'EXPOSURE=1e-300\nCOLORCORR=1e-300 1 1\n'),
    hdr(pixel, '-Y 1 +X 1', 'COLORCORR=1 NaN 1\n'),
    hdr(pixel, '-Y 1 +X 1', 'FORMAT=32-bit_rle_xyze\n'),
  ];
  for (const bytes of invalid)
    expect(decodeRadianceHDR(bytes)).toMatchObject({
      ok: false,
      value: null,
      diagnostics: [{ code: 'API-E007' }],
    });
});

function manifest() {
  const parsed = parseSceneManifest(
    JSON.stringify({
      version: 1,
      source: './model.mdg',
      resources: {
        sky: { kind: 'environment', uri: './sky.hdr' },
        studio: { kind: 'environment', uri: './studio.hdr' },
      },
      render: { environment: { resource: 'sky', intensity: 2, rotation: Math.PI } },
      presets: {
        default: {},
        studio: { render: { environment: { resource: 'studio', intensity: 0.5 } } },
      },
    }),
  );
  if (!parsed.ok) throw Error('Invalid test manifest');
  return parsed.value;
}

it('[API-R031] explicitly selects preset overrides and scene fallback without preparing source', async () => {
  const urls: string[] = [];
  const options = {
    baseURL: 'https://example.test/scene.json',
    load: async (url: string) => {
      urls.push(url);
      return hdr(pixel);
    },
  };
  const fallback = await loadSceneEnvironment(manifest(), { ...options, preset: 'default' });
  expect(fallback).toMatchObject({ ok: true, value: { intensity: 2, rotation: Math.PI } });
  const studio = await loadSceneEnvironment(manifest(), { ...options, preset: 'studio' });
  expect(studio).toMatchObject({ ok: true, value: { intensity: 0.5, rotation: 0 } });
  expect(urls).toEqual(['https://example.test/sky.hdr', 'https://example.test/studio.hdr']);
  const embedded = manifest();
  const json = JSON.parse(JSON.stringify(embedded));
  json.resources.sky.uri = `data:application/octet-stream;base64,${Buffer.from(hdr(pixel)).toString('base64')}`;
  expect((await loadSceneEnvironment(json)).ok).toBe(true);
});

it('[API-R031] returns null without an environment and diagnoses selection/loading/decoding failures', async () => {
  let calls = 0;
  const load = async () => {
    calls++;
    return hdr(pixel);
  };
  expect(await loadSceneEnvironment({ version: 1, source: './model.mdg' }, { load })).toEqual({
    ok: true,
    value: null,
    diagnostics: [],
  });
  for (const [input, options] of [
    [manifest(), { load, preset: 'missing' }],
    [{ ...manifest(), version: 2 }, { load }],
  ] as const)
    expect(await loadSceneEnvironment(input as never, options)).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'API-E006' }],
    });
  expect(calls).toBe(0);
  for (const options of [
    {},
    {
      baseURL: 'https://example.test/scene.json',
      load: async () => {
        throw Error('Offline');
      },
    },
    { baseURL: 'https://example.test/scene.json', load: async () => new Uint8Array() },
  ])
    expect(await loadSceneEnvironment(manifest(), options)).toMatchObject({
      ok: false,
      value: null,
      diagnostics: [{ code: 'API-E007' }],
    });
  const tooBright = JSON.parse(JSON.stringify(manifest()));
  tooBright.render.environment.intensity = 1001;
  expect(
    await loadSceneEnvironment(tooBright, { baseURL: 'https://example.test/scene.json', load }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E007' }] });
});

it('[API-R031] snapshots selected metadata and load options before awaiting bytes', async () => {
  const input = JSON.parse(JSON.stringify(manifest()));
  let release: (value: Uint8Array) => void = () => {
    throw Error('Not waiting');
  };
  const bytes = new Promise<Uint8Array>((resolve) => {
    release = resolve;
  });
  const options = {
    baseURL: 'https://example.test/scene.json',
    preset: 'studio',
    load: async () => bytes,
  };
  const pending = loadSceneEnvironment(input, options);
  input.presets.studio.render.environment.intensity = 99;
  options.preset = 'missing';
  options.baseURL = 'invalid';
  release(hdr(pixel));
  expect(await pending).toMatchObject({ ok: true, value: { intensity: 0.5, rotation: 0 } });
});
