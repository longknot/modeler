import { expect, it, vi } from 'vitest';
import { loadScene, loadSceneShaders, parseSceneManifest } from '../../../src/scene/index.js';
const manifest = {
  version: 1,
  source: 'data:text/plain,MODEL',
  resources: {
    v: { kind: 'shader', uri: 'v.glsl' },
    f: { kind: 'shader', uri: 'data:text/plain,FRAG' },
    g: { kind: 'shader', uri: 'g.wgsl' },
    i: { kind: 'image', uri: 'img.png' },
  },
  render: { shaders: { webgl2: { vertex: 'v', fragment: 'f' } } },
  presets: { a: { render: { shaders: { webgpu: 'g' } } }, b: {} },
} as const;
it('[API-R043] resolves only selected shader sources', async () => {
  const load = vi.fn(async (url: string) => new TextEncoder().encode(new URL(url).pathname));
  const options = { load, baseURL: 'https://example.test/scene.json' };
  expect((await loadScene(manifest, options)).ok).toBe(true);
  expect(load).not.toHaveBeenCalled();
  expect(await loadSceneShaders(manifest, { ...options, preset: 'a' })).toMatchObject({
    ok: true,
    value: { webgpu: '/g.wgsl' },
  });
  expect(load).toHaveBeenCalledTimes(1);
  expect(await loadSceneShaders(manifest, { ...options, preset: 'b' })).toMatchObject({
    ok: true,
    value: { webgl2: { vertex: '/v.glsl', fragment: 'FRAG' } },
  });
  expect(await loadSceneShaders({ version: 1, source: 'x' })).toEqual({
    ok: true,
    value: null,
    diagnostics: [],
  });
});
it('[API-R043] rejects invalid references and source data', async () => {
  for (const shaders of [
    {},
    { webgl2: { vertex: 'v' } },
    { webgpu: 'i' },
    { webgpu: 'unknown' },
    { webgpu: 'g', code: 'x' },
    { webgl2: { vertex: 'v', fragment: 'f', extra: 0 } },
  ]) {
    expect(parseSceneManifest(JSON.stringify({ ...manifest, render: { shaders } }))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'API-E006' }],
    });
  }
  expect(await loadSceneShaders(manifest, { preset: 'missing' })).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'API-E006' }],
  });
  for (const uri of [
    'data:text/plain;base64,/w==',
    'data:text/plain,%20',
    'data:text/plain,x%00',
    'missing',
  ]) {
    expect(
      await loadSceneShaders({
        ...manifest,
        resources: { ...manifest.resources, v: { kind: 'shader', uri } },
      }),
    ).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E007' }] });
  }
});

it('[API-R043] snapshots the group and reads a shared resource once', async () => {
  const pair = { vertex: 'v', fragment: 'v' };
  const load = vi.fn(async () => new TextEncoder().encode('shared'));
  const pending = loadSceneShaders(
    { ...manifest, render: { shaders: { webgl2: pair } } },
    { baseURL: 'https://example.test/', load },
  );
  pair.fragment = 'f';
  const result = await pending;
  expect(result.value).toEqual({ webgl2: { vertex: 'shared', fragment: 'shared' } });
  expect(load).toHaveBeenCalledTimes(1);
});
