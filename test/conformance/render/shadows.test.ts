import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { type ShadowOptions, createModeler, createModelerAsync } from '../../../src/index.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { receiveGLSL } from '../../../src/render/shadow-glsl.js';
import { receiveWGSL } from '../../../src/render/shadow-wgsl.js';
import { ShadowCache, pcssDraws, shadowOptions } from '../../../src/render/shadows.js';
import { validateWebGPUOptions } from '../../../src/render/webgpu.js';
import { parseSceneManifest } from '../../../src/scene/index.js';

const canvas = {
  width: 16,
  height: 16,
  addEventListener() {},
  removeEventListener() {},
  getContext: () => {
    throw Error('device accessed');
  },
} as unknown as HTMLCanvasElement;
it('[API-R048] validates before touching devices and snapshots bounds', async () => {
  for (const bad of [
    null,
    true,
    1,
    [],
    { mode: 'foo' },
    { unknown: 0 },
    { strength: -1 },
    { strength: 1.2 },
    { softness: Number.NaN },
    { ground: Number.POSITIVE_INFINITY },
    { resolution: 400 },
    { casters: 'studio' },
    { bounds: [0, 1, 0] },
    { bounds: [1, 2] },
  ]) {
    const shadows = bad as ShadowOptions;
    for (const create of [
      () => createWebGL2Backend(canvas, { shadows }),
      () => validateWebGPUOptions({ shadows }),
    ])
      expect(create).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  }
  expect(() => createModeler({ element: canvas, shadows: { resolution: 9 as 512 } })).toThrowError(
    expect.objectContaining({ code: 'API-E005' }),
  );
  await expect(
    createModelerAsync({ element: canvas, shadows: { ground: Number.NaN } }),
  ).rejects.toMatchObject({ code: 'RND-E008' });
  expect(() =>
    createWebGL2Backend(canvas, { shadows: {}, shaders: { vertex: '', fragment: '' } }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
  expect(() => validateWebGPUOptions({ shadows: {}, shader: '' })).toThrowError(
    expect.objectContaining({ code: 'RND-E006' }),
  );
  const bounds: [number, number, number] = [1, 2, 3];
  const profile = validateWebGPUOptions({ shadows: { bounds } }).shadows;
  bounds[0] = 5;
  expect(profile).toMatchObject({
    mode: 'contact',
    bounds: [1, 2, 3],
    strength: 0.8,
    resolution: 512,
    softness: 0.6,
    ground: 0,
    casters: 'all',
  });
  for (const option of [undefined, false as const, { strength: 0 }])
    expect(shadowOptions(option)).toBeUndefined();
});
it('[API-R049] validates root and preset shadow settings without requiring resources', () => {
  const scene = {
    version: 1,
    source: 'model.mdg',
    render: { shadows: { mode: 'pcss', resolution: 128 } },
    presets: { clean: { render: { shadows: false } } },
  };
  expect(parseSceneManifest(JSON.stringify(scene)).value).toEqual(scene);
  for (const render of [
    { shadows: { bounds: [1, 2, -1] } },
    { shadows: { mode: 'magic' } },
    { shadows: null },
  ]) {
    for (const sample of [
      { ...scene, render },
      { ...scene, presets: { bad: { render } } },
    ])
      expect(parseSceneManifest(JSON.stringify(sample)).diagnostics[0]?.code).toBe('API-E006');
  }
});
function newCache(options: ShadowOptions) {
  const profile = shadowOptions(options);
  if (!profile) throw Error('Missing profile');
  return new ShadowCache(profile);
}
const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
const frame = { viewProjection: identity, bones: [identity, identity] };
const geometry = {
  positions: Float32Array.of(
    -99,
    0,
    0,
    1,
    99,
    0,
    0,
    1,
    0,
    0,
    99,
    1,
    -1,
    1,
    0,
    1,
    1,
    1,
    0,
    1,
    0,
    1,
    1,
    1,
  ),
  bones: Uint16Array.of(0, 0, 0, 1, 1, 1),
};
it('[RND-R202] [RND-R204] fits moving triangles, reuses camera-only maps and invalidates for new geometry and pose', () => {
  const cache = newCache({ casters: 'moving' });
  const maps: Float32Array[] = [];
  const draw = (m: Float32Array) => maps.push(m);
  cache.update([geometry], frame, draw);
  expect(maps[0]?.[2]).toBeLessThan(5);
  expect(maps[0]?.[2]).toBeGreaterThan(2);
  cache.update([geometry], { ...frame, cameraPosition: [1, 2, 3] }, draw);
  expect(maps).toHaveLength(1);
  const moved = identity.slice();
  moved[12] = 4;
  cache.update([geometry], { ...frame, bones: [identity, moved] }, draw);
  expect(Number(maps[1]?.[0]) - Number(maps[0]?.[0])).toBeCloseTo(4);
  cache.update([geometry], frame, draw);
  expect(maps[2]).toEqual(maps[0]);
  cache.update([{ ...geometry }], frame, draw);
  expect(maps).toHaveLength(4);
  cache.update([], frame, draw);
  expect(maps[4]?.every(Number.isFinite)).toBe(true);
  const all = newCache({});
  all.update([geometry], frame, draw);
  expect(maps.at(-1)?.[2]).toBeGreaterThan(198);
});
it('[RND-R203] [RND-R204] tracks point and spherical light positions and radii separately', () => {
  const cache = newCache({ mode: 'pcss' });
  const light = { position: [0, 1, 0], color: [1, 1, 1] } as const;
  const results: Float32Array[] = [];
  for (const radius of [0, 0, 0.2])
    cache.update([geometry], { ...frame, lights: [light, { ...light, radius }] }, (m) =>
      results.push(m),
    );
  expect(results).toHaveLength(2);
  expect(results[1]?.[15]).toBeCloseTo(0.2);
  expect(results[1]?.[11]).toBe(0);
  const moved = { ...light, position: [1, 1, 0], radius: 0.2 } as const;
  for (const color of [
    [1, 1, 1],
    [1, 0, 0],
  ] as const)
    cache.update([geometry], { ...frame, lights: [light, { ...moved, color }] }, (m) =>
      results.push(m),
    );
  expect(results).toHaveLength(3);
  expect(results[2]?.[12]).toBe(1);
});
it('[RND-R206] uses a fixed 24-position disk per phase with native cube lookups', () => {
  for (const shader of [receiveGLSL('pcss'), receiveWGSL('pcss')]) {
    expect(shader).toMatch(/samplerCube|texture_cube_array/);
    expect(shader).not.toContain('taps[j]');
    const offsets = Array.from(shader.matchAll(/u\*vec2(?:<f32>)?\(([-.\d]+),([-.\d]+)\)\.x/g));
    expect(offsets).toHaveLength(24);
    offsets.forEach(([, x, y], i) => {
      expect(Number(x)).toBeCloseTo(Math.cos(i * 2.39996323) * Math.sqrt(i / 24), 6);
      expect(Number(y)).toBeCloseTo(Math.sin(i * 2.39996323) * Math.sqrt(i / 24), 6);
    });
    expect(shader).toContain('phase<2');
  }
  expect(receiveWGSL('pcss').match(/nearestBlocker\(light,sampleRay\)/g)).toHaveLength(24);
  expect(receiveGLSL('pcss').match(/blockers\(light,d0,d1,d2,d3\)/g)).toHaveLength(6);
});
it('[RND-R207] keeps seam, mixed and uncertain casters and follows each light and pose', () => {
  const mesh = {
    positions: Float32Array.of(0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1),
    bones: Uint16Array.of(1, 1, 1),
  };
  const pose = identity.slice();
  const light = { position: [0, 0, 0], color: [1, 1, 1] } as const;
  const draws = (m = mesh) =>
    pcssDraws([m], {
      ...frame,
      bones: [identity, pose],
      lights: [light, { ...light, position: [10, 0, 0] }],
    }).map((face) => face.length);
  pose[12] = 5;
  expect(draws()).toEqual([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  expect(
    draws({
      positions: Float32Array.of(...mesh.positions, -1000, 0, 0, 1),
      bones: Uint16Array.of(1, 1, 1, 0),
    }),
  ).toEqual(draws());
  pose[13] = 5;
  expect(draws().slice(0, 6)).toEqual([1, 0, 1, 0, 0, 0]);
  pose[12] = pose[13] = 0;
  pose[14] = -5;
  expect(draws().slice(0, 6)).toEqual([0, 0, 0, 0, 0, 1]);
  expect(draws({ ...mesh, bones: Uint16Array.of(1, 0, 1) })).toEqual(Array(12).fill(1));
  pose[12] = Number.NaN;
  expect(draws()).toEqual(Array(12).fill(1));
});
it('[RND-R207] merges adjacent face ranges without crossing culled gaps or parts', () => {
  const n = 512 * 3;
  const positions = new Float32Array(4 * n * 4);
  for (let i = 0; i < 4 * n; i++) {
    positions[i * 4] = Math.floor(i / n) === 2 ? -1 : 1;
    positions[i * 4 + 3] = 1;
  }
  const mesh = { positions, bones: new Uint16Array(n * 4) };
  const faces = pcssDraws([mesh, mesh], {
    ...frame,
    lights: [{ position: [0, 0, 0], color: [1, 1, 1] }],
  });
  expect(faces[0]).toEqual(
    [0, 1].flatMap((part) => [
      { part, first: 0, count: 2 * n },
      { part, first: 3 * n, count: n },
    ]),
  );
  expect(faces[1]).toEqual([0, 1].map((part) => ({ part, first: 2 * n, count: n })));
});
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[API-R048] [RND-R202] [RND-R203] [RND-R204] [RND-R206] [RND-R207] native raster shadows, multipart pose and capture',
  async () => {
    const result = await promisify(execFile)(process.execPath, ['scripts/shadows-browser.mjs']);
    expect(result.stdout).toContain('PASS');
  },
  120000,
);
