import { expect, it } from 'vitest';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from './helpers.js';

class PaletteGL extends FakeGL {
  tables: Float32Array[] = [];
  bindAttribLocation() {}
  uniform4fv(_location: object, data: Float32Array) {
    this.tables.push(data.slice());
  }
}
function scene(n = 64, size = 2) {
  const g = geometryBuffers(n * 3);
  for (let i = 0; i < g.positions.length; i += 4) g.positions[i] = 0;
  return {
    ...g,
    materials: Array.from({ length: size }, (_, i) => ({
      model: 'surface-v1' as const,
      baseColor: [i / 32, 0.25, 0.5] as const,
      emission: [0.25, 0, 0.5] as const,
      metallicity: 0.75,
      glossiness: 0.5,
      transmission: 0,
      ior: 1.5,
      reflectivity: 0.25,
    })),
    materialIds: Uint32Array.from({ length: n }, (_, i) => i % size),
  };
}
function setup(gl = new PaletteGL(), options = {}) {
  const canvas = fakeCanvas(gl);
  const backend = createWebGL2Backend(canvas.asCanvas(), { materialPreview: true, ...options });
  return { gl, canvas, backend };
}
it('[RND-R237] selects eligible studio runs and falls back safely', () => {
  const mixed = scene();
  mixed.materialIds[12] = 0xffffffff;
  for (const [g, opts, expected] of [
    [scene(63), {}, 63],
    [scene(), {}, 1],
    [scene(64, 16), {}, 1],
    [scene(64, 17), {}, 64],
    [mixed, {}, 64],
    [scene(), { images: {} }, 64],
    [scene(), { surfaceShader: 'vec4 shadeSurface(vec4 s,vec3 b,vec3 n,vec3 e){return s;}' }, 64],
  ] as const) {
    const { gl, backend } = setup(undefined, opts);
    backend.upload(g);
    backend.render(frame());
    expect(gl.draws).toHaveLength(expected);
    backend.dispose();
  }
  const { gl, backend } = setup();
  gl.linkStatus = false;
  backend.upload(scene());
  backend.render(frame());
  expect(gl.draws).toHaveLength(64);
  backend.dispose();
  expect(gl.deletedPrograms).toBe(gl.createdPrograms);
});
it('[RND-R238] packs full bone indices and compact surface fields', () => {
  const { gl, backend } = setup();
  const g = scene(64, 17);
  g.materialIds.forEach((_, i) => {
    g.materialIds[i] = i % 2 ? 0 : 16;
  });
  g.bones[0] = 65535;
  backend.upload(g);
  expect(gl.createdBuffers).toBe(5);
  const streams = gl.calls.filter((c) => c.name === 'bufferData').map((c) => c.args[1]);
  expect(streams.slice(0, 4)).toEqual([g.positions, g.normals, g.colors, g.weights]);
  expect((streams[4] as Uint16Array).slice(0, 12)).toEqual(
    Uint16Array.of(65535, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1),
  );
  expect(gl.tables[0]?.slice(0, 12)).toEqual(
    Float32Array.of(0.5, 0.25, 0.5, 0, 0.25, 0, 0.5, 0.75, 0.5, 0, 1.5, 0.25),
  );
  expect(
    gl.calls
      .filter((c) => c.name === 'vertexAttribIPointer')
      .at(-1)
      ?.args.slice(1),
  ).toEqual([2, gl.UNSIGNED_SHORT, 4, 0]);
  backend.dispose();
});
it('[RND-R239] merges adjacent ranges within passes and parts', async () => {
  const { gl, backend } = setup();
  const a = scene(300);
  for (let i = 300; i < 600; i++) a.positions[i * 4] = 10;
  backend.uploadParts?.([a, scene(2), scene()]);
  backend.render(frame());
  const draws = () => gl.draws.map((d) => [d.first, d.count]);
  const expected = [
    [0, 300],
    [600, 300],
    [0, 3],
    [3, 3],
    [0, 192],
  ];
  expect(draws()).toEqual(expected);
  await backend.capturePixels(16, 16);
  expect(draws().slice(5, 10)).toEqual(expected);
  expect(gl.tables.length).toBe(2);
  backend.dispose();
});
it('[RND-R240] retains and restores accepted palette data', () => {
  const { gl, canvas, backend } = setup();
  const a = scene();
  backend.upload(a);
  backend.upload(a);
  a.materialIds.fill(0);
  backend.render(frame());
  backend.render(frame());
  expect(gl.tables.length).toBe(1);
  gl.error = 0x505;
  expect(() => backend.upload(scene(3))).toThrow();
  backend.render(frame());
  expect(gl.draws.at(-1)?.count).toBe(192);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  backend.render(frame());
  expect(gl.draws.at(-1)?.count).toBe(192);
  expect(gl.tables.at(-1)).toEqual(gl.tables[0]);
  backend.upload(scene(3));
  backend.render(frame());
  expect(gl.draws.at(-1)?.count).toBe(3);
  backend.dispose();
  expect(gl.deletedPrograms).toBe(gl.createdPrograms);
  expect(gl.deletedBuffers).toBe(gl.createdBuffers);
});
it('[RND-R237] isolates optional program allocation errors from the ordinary upload', () => {
  const { gl, backend } = setup();
  gl.error = 0x505;
  expect(() => backend.upload(scene())).toThrow();
  Object.assign(gl, {
    createProgram() {
      gl.error = 0x505;
      return null;
    },
  });
  backend.upload(scene());
  backend.render(frame());
  expect(gl.draws).toHaveLength(64);
  backend.dispose();
  expect(gl.createdShaders).toBe(gl.deletedShaders);
});
