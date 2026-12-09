import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { createModeler } from '../../../src/api/index.js';
import {
  type SceneManifest,
  fetchSceneResource,
  loadScene,
  loadSceneResource,
  parseSceneManifest,
} from '../../../src/scene/index.js';
import { fakeBackend } from '../api/helpers.js';

const source =
  'startshape MAIN\nrule MAIN { LINETO(P) { z 1 } }\nrule P { GLYPHS("heading", "B") CAP }';
const bytes = (s: string) => new TextEncoder().encode(s);
const manifest = (patch: Partial<SceneManifest> = {}): SceneManifest => ({
  version: 1,
  source: 'model.mdg',
  ...patch,
});

it('[API-R025] validates version, shapes, unknown fields and snapshots metadata', () => {
  const original = manifest({ resources: { preview: { kind: 'image', uri: 'thumb.webp' } } });
  const r = parseSceneManifest(JSON.stringify(original));
  expect(r.ok).toBe(true);
  if (!r.ok) throw Error('parse');
  expect(r.value).toEqual(original);
  expect(r.value).not.toBe(original);
  for (const bad of [
    null,
    [],
    {},
    { ...original, version: 2 },
    { ...original, extra: 1 },
    { ...original, source: '' },
    { ...original, resources: { x: { kind: 'other', uri: 'x' } } },
    { ...original, presets: { x: { title: 2 } } },
    { ...original, render: { environment: { resource: 'preview', intensity: -1 } } },
  ]) {
    expect(parseSceneManifest(JSON.stringify(bad))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'API-E006' }],
    });
  }
  expect(parseSceneManifest('{').ok).toBe(false);
});

it('[API-R028] validates reference kinds and inspects metadata without loading', () => {
  const m = manifest({
    resources: {
      p: { kind: 'image', uri: 'not-loaded' },
      e: { kind: 'environment', uri: 'also-not-loaded' },
    },
    presets: {
      shiny: {
        title: 'Shiny',
        description: 'Metal',
        thumbnail: { resource: 'p', alt: 'Preview' },
        render: { environment: { resource: 'e', intensity: 2, rotation: 1 } },
      },
    },
    render: { environment: { resource: 'e' } },
  });
  expect(parseSceneManifest(JSON.stringify(m))).toMatchObject({ ok: true, value: m });
  for (const resource of ['missing', 'e', 'toString']) {
    expect(
      parseSceneManifest(JSON.stringify({ ...m, presets: { shiny: { thumbnail: { resource } } } }))
        .ok,
    ).toBe(false);
  }
  expect(
    parseSceneManifest(JSON.stringify({ ...m, render: { environment: { resource: 'p' } } })).ok,
  ).toBe(false);
  const hostile =
    '{"version":1,"source":"x","resources":{"__proto__":{"kind":"image","uri":"data:,ok"}},"presets":{"__proto__":{"thumbnail":{"resource":"__proto__"}}}}';
  expect(parseSceneManifest(hostile).ok).toBe(true);
});

it('[API-R026] decodes base64 and percent bytes locally, including binary and plus', async () => {
  for (const [uri, expected] of [
    ['data:application/octet-stream;base64,AP+A', [0, 255, 128]],
    ['DATA:;BASE64,Zg==', [102]],
    ['data:,%00%FF+a', [0, 255, 43, 97]],
    ['data:,', []],
  ] as const) {
    const load = vi.fn();
    const r = await loadSceneResource(manifest({ resources: { x: { kind: 'image', uri } } }), 'x', {
      load,
    });
    expect(r).toEqual({ ok: true, value: new Uint8Array(expected), diagnostics: [] });
    expect(load).not.toHaveBeenCalled();
  }
  for (const uri of [
    'data:bad',
    'data:,%GG',
    'data:,%A',
    'data:,é',
    'data:;base64,Zg',
    'data:;base64,Zh==',
    'data:;base64,!!!!',
  ]) {
    expect(
      await loadSceneResource(manifest({ resources: { x: { kind: 'image', uri } } }), 'x'),
    ).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E007' }] });
  }
});

it('[API-R026] resolves relative URLs, delegates schemes, copies bytes and reports failures', async () => {
  const m = manifest({ resources: { x: { kind: 'image', uri: '../thumb.webp' } } });
  const input = new Uint8Array([1, 2]);
  const load = vi.fn(async () => input);
  const r = await loadSceneResource(m, 'x', {
    baseURL: 'https://example.test/scenes/a/scene.json',
    load,
  });
  expect(load).toHaveBeenCalledWith('https://example.test/scenes/thumb.webp');
  input.fill(0);
  expect(r).toMatchObject({ ok: true, value: new Uint8Array([1, 2]) });
  expect(await loadSceneResource(m, 'missing')).toMatchObject({
    diagnostics: [{ code: 'API-E006' }],
  });
  expect((await loadSceneResource(m, 'x')).ok).toBe(false);
  expect((await loadSceneResource(m, 'x', { baseURL: 'https://example.test/scene.json' })).ok).toBe(
    false,
  );
  for (const load of [
    async () => {
      throw Error('offline');
    },
    async () => new Uint8Array(16 * 1024 * 1024 + 1),
  ]) {
    expect((await loadSceneResource(m, 'x', { baseURL: 'https://example.test/', load })).ok).toBe(
      false,
    );
  }
  const custom = manifest({ resources: { x: { kind: 'image', uri: 'asset:thumbnail' } } });
  expect((await loadSceneResource(custom, 'x', { load })).ok).toBe(true);
  expect(load).toHaveBeenLastCalledWith('asset:thumbnail');
});

it('[API-R027] prepares source and fonts, leaves images lazy and compiles text', async () => {
  const font = Uint8Array.from(
    readFileSync(new URL('../../fixtures/fonts/profile.otf', import.meta.url)),
  );
  const m = manifest({
    resources: {
      heading: { kind: 'font', uri: 'heading.otf' },
      preview: { kind: 'image', uri: 'missing.webp' },
      studio: { kind: 'environment', uri: 'missing.hdr' },
    },
  });
  const load = vi.fn(async (uri: string) => (uri.endsWith('.otf') ? font : bytes(source)));
  const r = await loadScene(m, { baseURL: 'https://example.test/scene.json', load });
  expect(r.ok).toBe(true);
  expect(load.mock.calls.map(([uri]) => uri)).toEqual([
    'https://example.test/model.mdg',
    'https://example.test/heading.otf',
  ]);
  if (!r.ok) throw Error('prepare');
  const view = createModeler({ backend: fakeBackend(), fonts: r.value.fonts });
  expect(view.compile(r.value.source).ok).toBe(true);
  view.dispose();
  expect(
    await loadScene(m, { load: async () => bytes('bad'), baseURL: 'https://example.test/' }),
  ).toMatchObject({ ok: false, value: null, diagnostics: [{ code: 'API-E007' }] });
  expect((await loadScene(manifest({ source: 'data:;base64,/w==' }))).ok).toBe(false);
  expect(await loadScene(manifest({ source: 'data:,hello' }))).toMatchObject({
    ok: true,
    value: { source: 'hello' },
  });
});

it('[API-R027] snapshots inputs before awaits and never loads on invalid metadata', async () => {
  const m = {
    version: 1 as const,
    source: 'model.mdg',
    resources: { f: { kind: 'font' as const, uri: 'original.otf' } },
  };
  const font = Uint8Array.from(
    readFileSync(new URL('../../fixtures/fonts/profile.otf', import.meta.url)),
  );
  const options = {
    baseURL: 'https://example.test/a.json',
    load: vi.fn(async (uri: string) => {
      m.resources.f.uri = 'changed.otf';
      options.baseURL = 'https://other.test/a.json';
      return uri.endsWith('.otf') ? font : bytes(source);
    }),
  };
  expect((await loadScene(m, options)).ok).toBe(true);
  expect(options.load).toHaveBeenLastCalledWith('https://example.test/original.otf');
  const load = vi.fn();
  expect((await loadScene({ ...m, version: 2 } as unknown as SceneManifest, { load })).ok).toBe(
    false,
  );
  expect(load).not.toHaveBeenCalled();
});

it('[API-R029] publishes optional scene entry and explicit fetch adapter', async () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  expect(pkg.exports['./scene']).toEqual({
    types: './dist/types/scene/index.d.ts',
    import: './dist/scene.js',
  });
  const fetcher = vi.fn(async () => new Response(new Uint8Array([4, 5])));
  vi.stubGlobal('fetch', fetcher);
  try {
    expect(await fetchSceneResource('https://example.test/file')).toEqual(new Uint8Array([4, 5]));
    fetcher.mockImplementation(async () => new Response(null, { status: 404 }));
    await expect(fetchSceneResource('https://example.test/missing')).rejects.toThrow('404');
    const r = await loadScene(manifest({ source: 'https://example.test/missing' }), {
      load: fetchSceneResource,
    });
    expect(r).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E007' }] });
  } finally {
    vi.unstubAllGlobals();
  }
});

it('[API-R025] rejects malformed nested shapes and preserves own resource keys', async () => {
  const invalid = [
    { resources: [] },
    { resources: null },
    { resources: { '': { kind: 'font', uri: 'x' } } },
    { resources: { x: { kind: ['image'], uri: 'x' } } },
    { resources: { x: { kind: 'image', uri: 'x', base64: 'Zg==' } } },
    { presets: { x: { thumbnail: [] } } },
    { presets: { x: { extra: true } } },
    { render: { environment: null } },
  ];
  for (const patch of invalid)
    expect(parseSceneManifest(JSON.stringify({ version: 1, source: 'x', ...patch })).ok).toBe(
      false,
    );
  const r = parseSceneManifest(
    '{"version":1,"source":"data:,model","resources":{"__proto__":{"kind":"image","uri":"data:,own"}}}',
  );
  if (!r.ok) throw Error('parse');
  expect(await loadSceneResource(r.value, '__proto__')).toMatchObject({
    ok: true,
    value: bytes('own'),
  });
});

it('[API-R026] decodes large base64 and enforces the decoded size boundary', async () => {
  const m = (uri: string) => manifest({ resources: { x: { kind: 'image', uri } } });
  const payload = new Uint8Array(1024 * 1024).fill(231);
  const uri = `data:application/octet-stream;base64,${Buffer.from(payload).toString('base64')}`;
  const first = await loadSceneResource(m(uri), 'x');
  expect(first).toEqual({ ok: true, value: payload, diagnostics: [] });
  expect(await loadSceneResource(m(uri), 'x')).toEqual(first);
  expect((await loadSceneResource(m(`data:,${'a'.repeat(16 * 1024 * 1024)}`), 'x')).ok).toBe(true);
  expect((await loadSceneResource(m(`data:,${'a'.repeat(16 * 1024 * 1024 + 1)}`), 'x')).ok).toBe(
    false,
  );
});
