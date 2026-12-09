import { expect, it } from 'vitest';
import { type SceneManifest, loadScene, parseSceneManifest } from '../../../src/scene/index.js';

const obj = new TextEncoder().encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3');

const stl = new TextEncoder().encode(
  'solid T\nfacet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid T',
);

it('[MSH-R006] loads OBJ/STL meshes and keeps old unmeshed result shapes', async () => {
  const dataURI = (bytes: Uint8Array) =>
    `data:application/octet-stream;base64,${Buffer.from(bytes).toString('base64')}`;
  const sourceURI = (source: string) =>
    `data:text/plain;charset=utf-8,${encodeURIComponent(source)}`;
  const manifest: SceneManifest = {
    version: 1,
    source: sourceURI('startshape S\nrule S {MESH("OBJ")}'),
    resources: {
      OBJ: { kind: 'mesh', format: 'obj', uri: dataURI(obj) },
      STL: { kind: 'mesh', format: 'stl', uri: dataURI(stl) },
    },
  };
  const loaded = await loadScene(manifest);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) return;
  expect(loaded.value.meshes?.OBJ?.positions.length).toBe(9);
  expect(loaded.value.meshes?.STL?.positions.length).toBe(9);
  const empty = await loadScene({ version: 1, source: sourceURI('') });
  if (!empty.ok) throw Error('empty');
  expect(Object.hasOwn(empty.value, 'meshes')).toBe(false);
  for (const resource of [
    { kind: 'mesh', uri: dataURI(obj) },
    { kind: 'mesh', format: 'unknown', uri: dataURI(obj) },
    { kind: 'font', format: 'obj', uri: dataURI(obj) },
  ])
    expect(
      parseSceneManifest(JSON.stringify({ ...manifest, resources: { bad: resource } })).ok,
    ).toBe(false);
  expect(
    await loadScene({
      ...manifest,
      resources: { bad: { kind: 'mesh', format: 'obj', uri: dataURI(new Uint8Array([0])) } },
    }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E007' }] });
});
