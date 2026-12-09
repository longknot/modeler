import { expect, it, vi } from 'vitest';
import { loadSceneResource, parseSceneManifest } from '../../../src/scene/index.js';

it('[API-R032] validates scene metadata and resolves embedded/external image references without implicit I/O', async () => {
  const load = vi.fn(async () => new Uint8Array([1, 2]));
  const original = {
    version: 1,
    source: './model.mdg',
    title: '<b>Scene</b>',
    description: '',
    tags: ['metal', 'Animated'],
    thumbnail: { resource: 'preview', alt: 'A model' },
    resources: { preview: { kind: 'image', uri: 'data:image/png;base64,AP+A' } },
  };
  const parsed = parseSceneManifest(JSON.stringify(original));
  expect(parsed).toMatchObject({ ok: true, value: original });
  expect(load).not.toHaveBeenCalled();
  original.tags.push('changed');
  if (!parsed.ok) throw Error('metadata');
  expect(parsed.value.tags).toEqual(['metal', 'Animated']);
  expect(await loadSceneResource(parsed.value, 'preview', { load })).toMatchObject({
    ok: true,
    value: new Uint8Array([0, 255, 128]),
  });
  expect(load).not.toHaveBeenCalled();
  const external = { ...original, resources: { preview: { kind: 'image', uri: './preview.png' } } };
  const checked = parseSceneManifest(JSON.stringify(external));
  if (!checked.ok) throw Error('external');
  await loadSceneResource(checked.value, 'preview', {
    baseURL: 'https://example.test/scene/model.scene.json',
    load,
  });
  expect(load).toHaveBeenCalledWith('https://example.test/scene/preview.png');
  for (const patch of [
    { title: 2 },
    { description: null },
    { tags: 'metal' },
    { tags: [1] },
    { tags: [' '] },
    { thumbnail: { resource: 'missing' } },
    { thumbnail: { resource: 'preview', alt: 1 } },
    { thumbnail: { resource: 'preview', surprise: true } },
    { resources: { preview: { kind: 'font', uri: 'x' } } },
  ])
    expect(parseSceneManifest(JSON.stringify({ ...original, ...patch }))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'API-E006' }],
    });
  expect(parseSceneManifest(JSON.stringify({ version: 1, source: 'old.mdg' })).ok).toBe(true);
});
