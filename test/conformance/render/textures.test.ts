import { expect, it } from 'vitest';
import { DEFAULT_SHADERS, createWebGL2Backend } from '../../../src/render/index.js';
import { TRI, geometry, source } from '../materials/helpers.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from './helpers.js';
function image() {
  return { width: 2, height: 1, data: new Uint8Array([0, 255, 0, 255, 255, 0, 0, 255]) };
}
const mapped = (name = 'A', extra = '') =>
  geometry(source(`MATERIAL {basecolor 1 1 1 texture "${name}" ${extra}} ${TRI}`));

it('[RND-R177] validates image options before GL and restricts material admission to the opt-in Phong subset', () => {
  const canvas = fakeCanvas();
  expect(() =>
    createWebGL2Backend(canvas.asCanvas(), { images: {}, shaders: DEFAULT_SHADERS }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
  expect(() =>
    createWebGL2Backend(canvas.asCanvas(), { images: { A: { ...image(), width: 0 } } }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(canvas.contextRequests).toEqual([]);
  const plain = createWebGL2Backend(canvas.asCanvas());
  expect(() => plain.upload(mapped())).toThrow('texture');
  plain.dispose();
  const gl = createWebGL2Backend(canvas.asCanvas(), { images: { A: image() } });
  expect(gl.getCapabilities()).toMatchObject({
    supportedMaterialTextures: true,
    supportedMaterialModels: ['phong-basecolor'],
  });
  for (const setting of [
    'transmission 1',
    'metallicity .5',
    'emission 1 0 0',
    'reflectivity .7',
    'ior 2',
    'glossiness .1',
  ]) {
    expect(() => gl.upload(mapped('A', setting))).toThrowError(
      expect.objectContaining({ code: 'RND-E006' }),
    );
  }
  expect(() => gl.upload(mapped('missing'))).toThrow('missing');
  const bad = mapped();
  bad.weights[0] = 1e7;
  expect(() => gl.upload(bad)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  gl.dispose();
});

it('[RND-R178] [RND-R179] separates colors, captures ordered draws and restores snapshots after failed replacement and context loss', async () => {
  const gl = new FakeGL();
  const canvas = fakeCanvas(gl);
  const A = { ...image(), data: Buffer.from(image().data) };
  const backend = createWebGL2Backend(canvas.asCanvas(), { images: { A } });
  A.data.fill(0);
  const mesh = geometry(
    source(
      `${TRI} MATERIAL {texture "A" basecolor 1 0 0} ${TRI} ${TRI} MATERIAL {basecolor 0 1 0} ${TRI}`,
    ),
  );
  backend.upload(mesh);
  backend.render(frame());
  const expected = [
    [0, 3],
    [3, 6],
    [9, 3],
  ];
  const draws = () =>
    gl
      .callsNamed('drawArrays')
      .slice(-3)
      .map((c) => c.args.slice(1));
  expect(draws()).toEqual(expected);
  expect(() => backend.upload(mapped('missing'))).toThrow('missing');
  await backend.capturePixels(8, 8);
  expect(gl.callsNamed('drawArrays')).toHaveLength(6);
  expect(draws()).toEqual(expected);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(backend.isAvailable()).toBe(true);
  backend.render(frame());
  expect(draws()).toEqual(expected);
  expect(gl.callsNamed('drawArrays')).toHaveLength(9);
  const levels = gl
    .callsNamed('texImage2D')
    .filter((c) => c.args[2] === gl.SRGB8_ALPHA8 && c.args[3] === 2);
  expect(levels).toHaveLength(2);
  expect(levels[1]?.args[8]).toEqual(image().data);
  const fixed = mapped();
  backend.uploadParts?.([fixed, mapped()]);
  backend.render(frame());
  backend.uploadParts?.([fixed, mapped()]);
  backend.render(frame());
  expect(
    gl.callsNamed('texImage2D').filter((c) => c.args[2] === gl.SRGB8_ALPHA8 && c.args[3] === 2),
  ).toHaveLength(2);
  backend.dispose();
  expect(gl.createdTextures).toBe(gl.deletedTextures);
});

it('[RND-R015] [RND-R178] ignores trailing legacy vertices with image bindings enabled', () => {
  const gl = new FakeGL();
  const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas(), { images: {} });
  for (const n of [4, 5]) {
    backend.upload(geometryBuffers(n));
    backend.render(frame());
    expect(gl.callsNamed('drawArrays').at(-1)?.args).toEqual([gl.TRIANGLES, 0, 3]);
  }
  backend.dispose();
});
