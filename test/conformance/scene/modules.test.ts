import { expect, it } from 'vitest';
import type { ModuleResolver } from '../../../src/index.js';
import { compileGeometry, createModeler } from '../../../src/index.js';
import {
  type SceneManifest,
  loadScene,
  loadSceneResource,
  parseSceneManifest,
} from '../../../src/scene/index.js';
import { fakeBackend } from '../api/helpers.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const data = (text: string) => `data:,${encodeURIComponent(text)}`;
const mdg = (uri: string) => ({ kind: 'mdg' as const, uri });
const root = 'import "tree"\nstartshape WOOD\nrule WOOD { TREE {} TREE { x 4 } }';
const tree = 'import "leaf"\nrule TREE { LEAF {} }';
const leaf = 'rule LEAF shared { BALL {} }';
const baseURL = 'https://example.test/garden/garden.scene.json';

it('[API-R057] accepts external and embedded MDG resources with ordinary schema and byte semantics', async () => {
  for (const entry of [
    { kind: 'mdg', uri: '' },
    { ...mdg('tree.mdg'), format: 'obj' },
    { ...mdg('x'), source: 'x' },
  ]) {
    expect(
      parseSceneManifest(JSON.stringify({ version: 1, source: 'root', resources: { tree: entry } }))
        .diagnostics[0]?.code,
    ).toBe('API-E006');
  }
  const manifest: SceneManifest = {
    version: 1,
    source: 'garden.mdg',
    resources: {
      tree: mdg('parts/tree.mdg'),
      leaf: mdg(data(leaf)),
      photo: { kind: 'image', uri: 'x.png' },
      unused: mdg('../unused.mdg'),
    },
  };
  const calls: string[] = [];
  const files = [root, tree, ''];
  const pending = loadScene(manifest, {
    baseURL,
    load: async (url) => {
      calls.push(url);
      return bytes(files.shift() ?? 'unexpected');
    },
  });
  Object.assign(manifest.resources?.tree ?? {}, { uri: 'changed.mdg' });
  const loaded = await pending;
  if (!loaded.ok) throw Error(JSON.stringify(loaded.diagnostics));
  expect(loaded.value.source).toBe(root);
  expect(loaded.value.resolver?.resolve('unused')).toBe('');
  expect(calls).toEqual([
    'https://example.test/garden/garden.mdg',
    'https://example.test/garden/parts/tree.mdg',
    'https://example.test/unused.mdg',
  ]);
  expect((await loadSceneResource(manifest, 'leaf')).value).toEqual(bytes(leaf));
});

it('[API-R057] fails atomically on invalid, oversized or unavailable module bytes and identifies the key', async () => {
  for (const uri of [
    'data:,%ff',
    'data:,%GG',
    'relative.mdg',
    'https://example.test/large',
    'https://example.test/error',
  ]) {
    const result = await loadScene(
      { version: 1, source: data(root), resources: { tree: mdg(uri), leaf: mdg(data(leaf)) } },
      {
        load: async (url) => {
          if (url.endsWith('large')) return new Uint8Array(16 * 1024 * 1024 + 1);
          throw Error('unavailable');
        },
      },
    );
    expect(result).toMatchObject({
      ok: false,
      value: null,
      diagnostics: [{ code: 'API-E007', message: expect.stringContaining('tree') }],
    });
  }
});

it('[API-R058] compiles nested imports and repeated shared placements against a per-scene snapshot', async () => {
  const manifest: SceneManifest = {
    version: 1,
    source: data(root),
    resources: {
      tree: mdg(data(tree)),
      leaf: mdg(data(leaf)),
      ['__proto__']: mdg(data('雪')),
      constructor: mdg(data('C')),
      photo: { kind: 'image', uri: 'x' },
    },
  };
  const result = await loadScene(manifest);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const loaded = result.value;
  const resolver = loaded.resolver;
  expect(resolver?.resolve('__proto__')).toBe('雪');
  expect(resolver?.resolve('constructor')).toBe('C');
  for (const name of ['Tree', 'toString', 'photo', './tree', 'https://example.test/leaf'])
    expect(resolver?.resolve(name)).toBeUndefined();
  Object.assign(loaded.manifest.resources?.tree ?? {}, { uri: data('different') });
  expect(resolver?.resolve('tree')).toBe(tree);
  const expanded = compileGeometry(root.replace('import "tree"', `${leaf}\nrule TREE { LEAF {} }`));
  expect(expanded.ok).toBe(true);
  expect(compileGeometry(loaded.source, loaded)).toEqual(expanded);
  const view = createModeler({ ...loaded, backend: fakeBackend() });
  expect(view.compile(loaded.source).ok).toBe(true);
  expect(view.getGeometry()).toEqual(expanded.geometry);
  view.dispose();
  const bare = await loadScene({ version: 1, source: data(root) });
  expect(bare.value).not.toHaveProperty('resolver');
});

it('[API-R058] defers module graph and grammar diagnostics to compilation', async () => {
  for (const [text, code] of [
    ['import "photo"', 'MOD-E001'],
    ['import "tree"', 'MOD-E002'],
    ['import "leaf"\nimport "leaf"', 'MOD-E003'],
    ['rule BROKEN {', 'LANG-'],
  ] as const) {
    const loaded = await loadScene({
      version: 1,
      source: data(root),
      resources: {
        tree: mdg(data(text)),
        leaf: mdg(data(leaf)),
        photo: { kind: 'image', uri: 'x' },
      },
    });
    if (!loaded.ok) throw Error(JSON.stringify(loaded.diagnostics));
    expect(
      compileGeometry(loaded.value.source, loaded.value).diagnostics[0]?.code.startsWith(code),
    ).toBe(true);
  }
});

const settingsSource = `param float Height = 1 [0,6]
param int Count = 2 [1,8]
param bool Bright = false
param enum Style = oak { oak, ash }
param live float Shift = 0 [-4,4]
rule TREE { BALL {x $Shift y $Height} }`;
const withSettings = (params: Record<string, string | number | boolean>): SceneManifest => ({
  version: 1,
  source: data('import "tree"\nparam float Root = 1\nstartshape TREE'),
  resources: { tree: { ...mdg(data(settingsSource)), params } },
});

it('[API-R059] restricts typed defaults to MDG and snapshots per-key settings', async () => {
  for (const params of [null, [], 3, 'bad', { x: null }, { x: [1] }, { x: {} }, { '': true }]) {
    const value = { version: 1, source: 'a', resources: { tree: { ...mdg('tree.mdg'), params } } };
    expect(parseSceneManifest(JSON.stringify(value)).diagnostics[0]?.code).toBe('API-E006');
  }
  expect(
    parseSceneManifest(
      '{"version":1,"source":"a","resources":{"x":{"kind":"image","uri":"x","params":{}}}}',
    ).ok,
  ).toBe(false);
  expect(
    parseSceneManifest(
      '{"version":1,"source":"a","resources":{"x":{"kind":"mdg","uri":"x","params":{"X":1e999}}}}',
    ).ok,
  ).toBe(false);
  const params = { Height: 3, Count: 4, Bright: true, Style: 'ash' };
  const pending = loadScene(withSettings(params));
  params.Height = 1;
  const result = await pending;
  if (!result.ok) throw Error('load failed');
  Object.assign(result.value.manifest.resources?.tree?.params ?? {}, { Height: 2 });
  const settings = result.value.resolver?.resolveParams?.('tree');
  expect(settings).toEqual({ ...params, Height: 3 });
  expect(Object.isFrozen(settings)).toBe(true);
  expect(result.value.resolver?.resolveParams?.('constructor')).toBeUndefined();
});

it('[MOD-R005] applies module defaults before explicit values and restores defaults on reset', async () => {
  const params = { Height: 3, Count: 4, Bright: true, Style: 'ash', Shift: 2 };
  const result = await loadScene(withSettings(params));
  if (!result.ok) throw Error('load failed');
  const loaded = result.value;
  const view = createModeler({ ...loaded, params: { Height: 5 }, backend: fakeBackend() });
  expect(view.compile(loaded.source).ok).toBe(true);
  expect(Object.fromEntries(view.getParams().map((p) => [p.name, p.defaultValue]))).toEqual({
    ...params,
    Root: 1,
  });
  expect(view.getParamValues()).toEqual({ Height: 5 });
  expect(view.getLiveParams()).toEqual({ Shift: 2 });
  const first = view.getGeometry().positions;
  view.setLiveParams({ Shift: 3 });
  expect(view.getGeometry().positions[0]).toBeCloseTo(Number(first[0]) + 1);
  view.setParams({});
  expect(view.compile(loaded.source).ok).toBe(true);
  expect(view.getGeometry().positions[1]).toBeCloseTo(Number(first[1]) - 2);
  expect(view.getLiveParams()).toEqual({ Shift: 2 });
  view.dispose();
});

it('[MOD-R005] rejects foreign names and invalid defaults before caller overrides', async () => {
  for (const [key, value, code] of [
    ['Root', 2, 'PARAM-E003'],
    ['Missing', 1, 'PARAM-E003'],
    ['Height', 7, 'PARAM-E002'],
    ['Bright', 1, 'PARAM-E002'],
    ['Style', 'elm', 'PARAM-E002'],
    ['Count', 2.5, 'PARAM-E002'],
  ] as const) {
    const scene = await loadScene(withSettings({ [key]: value }));
    if (!scene.ok) throw Error('load failed');
    expect(
      compileGeometry(scene.value.source, { ...scene.value, params: { Height: 1 } }).diagnostics[0],
    ).toMatchObject({ code, message: expect.stringContaining('tree') });
  }
  const scene = await loadScene(withSettings({ Height: 2 }));
  if (!scene.ok) throw Error('load failed');
  const src = scene.value.source;
  expect(compileGeometry(`${src}\nparam int Height = 1`, scene.value).diagnostics[0]?.code).toBe(
    'PARAM-E001',
  );
  for (const resolveParams of [
    () => {
      throw Error('failed');
    },
    () => null,
    () => [],
  ]) {
    const resolver = { resolve: () => settingsSource, resolveParams } as unknown as ModuleResolver;
    expect(compileGeometry(src, { resolver }).diagnostics[0]?.code).toBe('MOD-E001');
  }
});
