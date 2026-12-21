import { expect, it } from 'vitest';
import { loadScene, loadSceneResource, parseSceneManifest } from '../../../src/scene/index.js';

const track = { resource: 'sea' };
const manifest = {
  version: 1,
  source: 'data:,startshape%20S',
  resources: { sea: { kind: 'audio', uri: './sea.mp3' }, sky: { kind: 'image', uri: 'sky.png' } },
  audio: {
    tracks: [
      track,
      { ...track, loop: true, start: 2, offset: 1, volume: 0.8, fadeIn: 1, fadeOut: 2 },
    ],
  },
} as const;

it('[API-R044] validates audio and loads bytes only on request', async () => {
  const calls: string[] = [];
  const options = {
    baseURL: 'https://example.test/a/scene.json',
    load: async (url: string) => {
      calls.push(url);
      return new Uint8Array([5, 6]);
    },
  };
  const scene = await loadScene(manifest, options);
  if (!scene.ok) throw Error(scene.diagnostics[0]?.message);
  expect(scene.value.manifest.audio).toEqual(manifest.audio);
  expect(calls).toEqual([]);
  const result = await loadSceneResource(scene.value.manifest, 'sea', options);
  expect(result.value).toEqual(new Uint8Array([5, 6]));
  expect(calls).toEqual(['https://example.test/a/sea.mp3']);
  expect((await loadSceneResource(manifest, 'sea')).diagnostics[0]?.code).toBe('API-E007');
});

it('[API-R044] rejects malformed audio, unknown fields and mismatched references', () => {
  const invalid = [
    null,
    {},
    { tracks: [] },
    { tracks: 'bad' },
    { tracks: [track], other: 0 },
    ...[
      null,
      {},
      { resource: 'sky' },
      { resource: 'missing' },
      { resource: 'constructor' },
      ...[
        { start: -1 },
        { offset: '0' },
        { fadeIn: -2 },
        { fadeOut: null },
        { volume: 1.1 },
        { volume: -1 },
        { loop: 0 },
        { other: true },
      ].map((fields) => ({ ...track, ...fields })),
    ].map((item) => ({ tracks: [item] })),
  ];
  for (const audio of invalid) {
    const result = parseSceneManifest(JSON.stringify({ ...manifest, audio }));
    expect(result.diagnostics[0]?.code).toBe('API-E006');
  }
  expect(parseSceneManifest(JSON.stringify(manifest).replace('0.8', '1e400')).ok).toBe(false);
});
