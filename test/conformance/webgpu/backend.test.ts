import { afterEach, expect, it, vi } from 'vitest';
import { createWebGPUBackend } from '../../../src/render/index.js';
import { fakeCanvas, frame, geometryBuffers, identity } from '../render/helpers.js';

function environment() {
  const resources: Array<{ destroy: ReturnType<typeof vi.fn> }> = [];
  let lose: (value: unknown) => void = () => {};
  let mapResolve: () => void = () => {};
  let hold = false;
  const beginRenderPass = vi.fn((_descriptor: GPURenderPassDescriptor) => ({
    setPipeline: vi.fn(),
    setBindGroup: vi.fn(),
    setVertexBuffer: vi.fn(),
    draw: vi.fn(),
    end: vi.fn(),
  }));
  const copyTextureToBuffer = vi.fn();
  const device = {
    limits: {
      maxTextureDimension2D: 4096,
      maxBufferSize: 1 << 26,
      maxStorageBufferBindingSize: 1 << 26,
    },
    lost: new Promise((resolve) => {
      lose = resolve;
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    destroy: vi.fn(),
    pushErrorScope: vi.fn(),
    popErrorScope: vi.fn(async () => null),
    queue: { writeBuffer: vi.fn(), submit: vi.fn() },
    createShaderModule: vi.fn(() => ({ getCompilationInfo: async () => ({ messages: [] }) })),
    createRenderPipelineAsync: vi.fn(async (_descriptor: GPURenderPipelineDescriptor) => ({
      getBindGroupLayout: () => ({}),
    })),
    createBindGroup: vi.fn(() => ({})),
    createBuffer: vi.fn((descriptor: { size: number }) => {
      const resource = {
        destroy: vi.fn(),
        unmap: vi.fn(),
        mapAsync: vi.fn(() =>
          hold
            ? new Promise<void>((resolve) => {
                mapResolve = resolve;
              })
            : Promise.resolve(),
        ),
        getMappedRange: () => {
          const bytes = new Uint8Array(descriptor.size);
          bytes.fill(7, 0, 12);
          bytes.fill(9, 256, 268);
          return bytes.buffer;
        },
      };
      resources.push(resource);
      return resource;
    }),
    createTexture: vi.fn((_descriptor?: GPUTextureDescriptor) => {
      const view = {};
      const resource = { destroy: vi.fn(), createView: () => view };
      resources.push(resource);
      return resource;
    }),
    createCommandEncoder: () => ({
      beginRenderPass,
      copyTextureToBuffer,
      finish: () => ({}),
    }),
  };
  const context = {
    configure: vi.fn(),
    unconfigure: vi.fn(),
    getCurrentTexture: () => ({ createView: () => ({}) }),
  };
  const canvas = { width: 20, height: 10, getContext: vi.fn(() => context) };
  const gpu = { requestAdapter: vi.fn(async () => ({ requestDevice: async () => device })) };
  vi.stubGlobal('navigator', { gpu });
  return {
    device,
    beginRenderPass,
    copyTextureToBuffer,
    context,
    canvas: canvas as unknown as HTMLCanvasElement,
    gpu,
    resources,
    lose,
    hold: () => {
      hold = true;
    },
    finish: () => mapResolve(),
  };
}
afterEach(() => vi.unstubAllGlobals());
it.each([undefined, 4, 1] as const)(
  '[RND-R189] matches preview and capture sample counts and resolves once for parts (%s)',
  async (count) => {
    const e = environment();
    const b = await createWebGPUBackend(
      e.canvas,
      count === undefined ? {} : { sampleCount: count },
    );
    const samples = count ?? 4;
    expect(
      e.device.createRenderPipelineAsync.mock.calls.map(([p]) => p.multisample?.count ?? 1),
    ).toEqual([samples, samples, 1]);
    b.uploadParts?.([geometryBuffers(), geometryBuffers()]);
    b.render(frame());
    await b.capturePixels(3, 2);
    const targets = e.device.createTexture.mock.calls.map(([d], i) => ({
      format: d?.format,
      samples: d?.sampleCount ?? 1,
      texture: e.device.createTexture.mock.results[i]?.value,
    }));
    const stride = samples === 4 ? 3 : 2;
    expect(targets).toHaveLength(2 * stride);
    for (const [offset, index] of [
      [0, 0],
      [stride, 2],
    ] as const) {
      const textures = targets.slice(offset, offset + stride);
      const output = textures.find((t) => t.format === 'rgba8unorm' && t.samples === 1)?.texture;
      const color = textures.find(
        (t) => t.format === 'rgba8unorm' && t.samples === samples,
      )?.texture;
      const depth = textures.find(
        (t) => t.format === 'depth24plus' && t.samples === samples,
      )?.texture;
      const pass = e.beginRenderPass.mock.calls[index]?.[0];
      const attachment = Array.from(pass?.colorAttachments ?? [])[0];
      expect(attachment?.view).toBe(color.createView());
      expect(attachment?.resolveTarget).toBe(samples === 4 ? output.createView() : undefined);
      expect(pass?.depthStencilAttachment?.view).toBe(depth.createView());
      expect(e.beginRenderPass.mock.results[index]?.value.draw).toHaveBeenCalledTimes(2);
      if (offset) expect(e.copyTextureToBuffer.mock.calls[0]?.[0].texture).toBe(output);
    }
    expect(e.beginRenderPass).toHaveBeenCalledTimes(3);
    b.dispose();
    expect(e.resources.every((r) => r.destroy.mock.calls.length === 1)).toBe(true);
  },
);

it('[RND-R189] rejects invalid sample counts before acquiring a device', async () => {
  const e = environment();
  for (const sampleCount of [0, 2, 8, '4', null, false, Number.NaN]) {
    await expect(createWebGPUBackend(e.canvas, { sampleCount } as never)).rejects.toMatchObject({
      code: 'RND-E008',
    });
  }
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
});
it('[RND-R027] initializes asynchronously, rejects unsupported options before acquisition and exposes capabilities', async () => {
  const e = environment();
  await expect(createWebGPUBackend(e.canvas, { mode: 'path-traced' })).rejects.toMatchObject({
    code: 'RND-E006',
  });
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
  const backend = await createWebGPUBackend(e.canvas);
  expect(backend.isAvailable()).toBe(true);
  expect(backend.getCapabilities()).toEqual({
    contractVersion: 1,
    maxBones: 65536,
    technology: 'webgpu',
    mode: 'raster',
    supportedFeatures: [],
    enabledFeatures: [],
    supportedMaterialModels: ['surface-v1'],
  });
  backend.dispose();
});
it('[RND-R027] releases partial resources after pipeline failure and reports missing adapter', async () => {
  const e = environment();
  e.device.createRenderPipelineAsync.mockRejectedValueOnce(new Error('bad pipeline'));
  await expect(createWebGPUBackend(e.canvas)).rejects.toMatchObject({ code: 'RND-E002' });
  expect(e.device.destroy).toHaveBeenCalled();
  vi.stubGlobal('navigator', {});
  await expect(createWebGPUBackend(e.canvas)).rejects.toMatchObject({ code: 'RND-E007' });
});
it('[RND-R028] validates shared frames and geometry before replacing accepted GPU state', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  const geometry = geometryBuffers();
  b.upload(geometry);
  const calls = e.device.queue.writeBuffer.mock.calls.length;
  geometry.positions[0] = Number.NaN;
  expect(() => b.upload(geometry)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(e.device.queue.writeBuffer.mock.calls.length).toBe(calls);
  expect(() => b.render(frame({ bones: [new Float32Array(15)] }))).toThrowError(
    expect.objectContaining({ code: 'RND-E004' }),
  );
  b.render(frame());
  b.dispose();
});
it('[RND-R030] applies DPR once and rejects device limits atomically', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  b.resize(30, 20, 2);
  const allocations = e.device.createTexture.mock.calls.length;
  b.resize(30, 20, 2);
  expect(e.device.createTexture.mock.calls.length).toBe(allocations);
  expect(() => b.resize(5000, 1, 1)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(e.canvas.width).toBe(60);
  b.resize(0.01, 1, 1);
  expect(e.canvas.width).toBe(60);
  b.dispose();
});
it('[RND-R031] removes readback padding and isolates capture from newer resize and uploads', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  b.upload(geometryBuffers());
  b.render(frame());
  e.hold();
  const capture = b.capturePixels(3, 2);
  b.resize(100, 80, 1);
  b.upload(geometryBuffers(0));
  e.finish();
  const pixels = await capture;
  expect([...pixels]).toEqual([...Array(12).fill(7), ...Array(12).fill(9)]);
  expect([e.canvas.width, e.canvas.height]).toEqual([100, 80]);
  b.dispose();
});
it('[RND-R032] rejects pending capture on disposal and makes submissions inert on device loss', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  e.hold();
  const capture = b.capturePixels(3, 2);
  b.dispose();
  e.finish();
  await expect(capture).rejects.toMatchObject({ code: 'RND-E005' });
  b.dispose();
  expect(e.device.destroy).toHaveBeenCalledTimes(1);
  expect(e.resources.every((r) => r.destroy.mock.calls.length > 0)).toBe(true);
  const f = environment();
  const c = await createWebGPUBackend(f.canvas);
  f.lose({ reason: 'unknown' });
  await Promise.resolve();
  expect(c.isAvailable()).toBe(false);
  expect(() => c.render(null as unknown as ReturnType<typeof frame>)).not.toThrow();
  c.dispose();
});

it.each([
  null,
  { mode: 3 },
  { features: 'shadows' },
  { features: Array(1) },
  { shaderLanguage: 3 },
  { shader: 2 },
])('[RND-R027] rejects malformed WebGPU options before acquisition: %j', async (options) => {
  const e = environment();
  await expect(createWebGPUBackend(e.canvas, options as never)).rejects.toMatchObject({
    code: 'RND-E008',
  });
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
});
it('[RND-R029] preserves WGSL diagnostics and releases a failed device', async () => {
  const e = environment();
  e.device.createShaderModule.mockReturnValueOnce({
    getCompilationInfo: async () => ({
      messages: [{ type: 'error', lineNum: 2, linePos: 3, message: 'invalid WGSL' }],
    }),
  } as never);
  await expect(createWebGPUBackend(e.canvas, { shader: 'bad' })).rejects.toMatchObject({
    code: 'RND-E002',
    log: '2:3 invalid WGSL',
  });
  expect(e.device.destroy).toHaveBeenCalledTimes(1);
});
it('[RND-R028] [RND-R019] detects reused geometry values and preserves deep frame snapshots', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  const geometry = geometryBuffers();
  b.upload(geometry);
  const writes = e.device.queue.writeBuffer.mock.calls.length;
  b.upload(geometry);
  expect(e.device.queue.writeBuffer.mock.calls.length).toBe(writes);
  geometry.positions[0] = 0.25;
  b.upload(geometry);
  expect(e.device.queue.writeBuffer.mock.calls.length).toBeGreaterThan(writes);
  const value = frame();
  value.viewProjection[12] = 0.25;
  b.render(value);
  value.viewProjection[12] = 99;
  await b.capturePixels(3, 2);
  const data = e.device.queue.writeBuffer.mock.calls.at(-1)?.[2] as Float32Array;
  expect(data[12]).toBe(0.25);
  expect(data.byteLength).toBe(224);
  const palette = e.device.queue.writeBuffer.mock.calls.at(-2)?.[2] as Float32Array;
  expect(palette[0]).toBe(1);
  expect(palette[12]).toBe(0);
  b.dispose();
});
it.each([2, 3])(
  '[RND-R030] [RND-R189] keeps old size/resources after partial target allocation failure at %i',
  async (failure) => {
    const e = environment();
    const b = await createWebGPUBackend(e.canvas);
    const create = e.device.createTexture.getMockImplementation();
    if (!create) throw new Error('Missing factory');
    const before = e.resources.length;
    let count = 0;
    e.device.createTexture.mockImplementation(() => {
      count++;
      if (count === failure) throw new Error('OOM');
      return create();
    });
    expect(() => b.resize(100, 80, 1)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
    expect([e.canvas.width, e.canvas.height]).toEqual([20, 10]);
    expect(b.isAvailable()).toBe(true);
    const partial = e.resources.slice(before);
    expect(partial).toHaveLength(failure - 1);
    expect(partial.every((r) => r.destroy.mock.calls.length === 1)).toBe(true);
    b.render(frame());
    b.dispose();
    expect(e.resources.every((r) => r.destroy.mock.calls.length === 1)).toBe(true);
  },
);
it('[RND-R032] uncaptured GPU errors make submissions unavailable and pending capture fail', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  e.hold();
  const capture = b.capturePixels(3, 2);
  const callback = e.device.addEventListener.mock.calls[0]?.[1] as () => void;
  callback();
  e.finish();
  await expect(capture).rejects.toMatchObject({ code: 'RND-E005' });
  expect(b.isAvailable()).toBe(false);
  expect(b.getCapabilities().technology).toBe('webgpu');
  b.dispose();
});
it('[RND-R027] [RND-R014] injects the awaited backend into synchronous createModeler', async () => {
  const { createModeler } = await import('../../../src/index.js');
  const e = environment();
  const backend = await createWebGPUBackend(e.canvas);
  const view = createModeler({ backend });
  expect(view.compile('startshape S\nrule S { LINETO { x 1 } }').ok).toBe(true);
  expect(view.exportSTL().length).toBeGreaterThan(84);
  view.dispose();
});

it('[RND-R123] bounds storage capacity, clears attempted slots and owns its matrix buffer', async () => {
  const e = environment();
  e.device.limits.maxStorageBufferBindingSize = 64 * 64;
  const b = await createWebGPUBackend(e.canvas);
  expect(b.getCapabilities().maxBones).toBe(64);
  const table = e.device.createBuffer.mock.results.find((_, i) => {
    const d = e.device.createBuffer.mock.calls[i]?.[0] as { size: number; usage?: number };
    return d.size === 4096 && ((d.usage ?? 0) & 128) !== 0;
  })?.value;
  expect(table).toBeDefined();
  const geometry = geometryBuffers();
  b.upload(geometry);
  geometry.bones.fill(64);
  expect(() => b.upload(geometry)).toThrowError(expect.objectContaining({ code: 'RND-E004' }));
  b.render(frame());
  e.device.queue.submit.mockImplementationOnce(() => {
    throw Error('submit');
  });
  expect(() => b.render(frame({ bones: Array.from({ length: 64 }, () => identity()) }))).toThrow();
  await b.capturePixels(1, 1);
  const writes = e.device.queue.writeBuffer.mock.calls.filter(([buffer]) => buffer === table);
  const last = writes.at(-1)?.[2] as Float32Array;
  expect(last.length).toBe(64 * 16);
  expect(last[0]).toBe(1);
  expect(last.slice(16).every((v) => v === 0)).toBe(true);
  expect(() =>
    b.render(frame({ bones: Array.from({ length: 65 }, () => identity()) })),
  ).toThrowError(expect.objectContaining({ code: 'RND-E004' }));
  b.dispose();
  expect(table.destroy).toHaveBeenCalledTimes(1);
});

it('[RND-R165] [RND-R167] [RND-R189] owns texture resources through failed upload, capture, loss and disposal', async () => {
  const env = environment();
  Object.assign(env.device, {
    createBindGroupLayout: vi.fn(() => ({})),
    createPipelineLayout: vi.fn(() => ({})),
    createSampler: vi.fn(() => ({})),
  });
  Object.assign(env.device.queue, { writeTexture: vi.fn() });
  const img = { width: 1, height: 1, data: new Uint8Array([255, 0, 0, 255]) };
  const backend = await createWebGPUBackend(env.canvas, { images: { A: img } });
  expect(
    env.device.createRenderPipelineAsync.mock.calls.map(([p]) => p.multisample?.count ?? 1),
  ).toEqual([4, 4, 1]);
  expect(backend.getCapabilities().supportedMaterialTextures).toBe(true);
  const material = {
    model: 'surface-v1',
    baseColor: [1, 1, 1],
    emission: [0, 0, 0],
    reflectivity: 0,
    metallicity: 0,
    glossiness: 0,
    transmission: 0,
    ior: 1.5,
    texture: 'A',
    uvScale: [1, 1],
    uvOffset: [0, 0],
    textureWrap: 'repeat',
    textureFilter: 'linear',
  } as const;
  const g = { ...geometryBuffers(), materials: [material], materialIds: new Uint32Array([0]) };
  backend.upload(g);
  const accepted = env.resources.filter((r) => !r.destroy.mock.calls.length);
  expect(() => backend.upload({ ...g, materials: [{ ...material, texture: 'missing' }] })).toThrow(
    'missing',
  );
  expect(accepted.every((r) => !r.destroy.mock.calls.length)).toBe(true);
  env.device.queue.writeBuffer
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {
      throw Error('allocation failure');
    });
  const moved = g.positions.slice();
  moved[0] = 0.1;
  expect(() => backend.upload({ ...g, positions: moved })).toThrow('allocation failure');
  expect(accepted.every((r) => !r.destroy.mock.calls.length)).toBe(true);
  backend.render(frame());
  await backend.capturePixels(3, 2);
  env.lose({});
  await Promise.resolve();
  backend.dispose();
  backend.dispose();
  expect(env.resources.every((r) => r.destroy.mock.calls.length === 1)).toBe(true);
});

it('[RND-R175] WebGPU keeps unchanged part buffers through reorder and rejected updates', async () => {
  const env = environment();
  const lossSubscriptions = vi.spyOn(env.device.lost, 'then');
  const backend = await createWebGPUBackend(env.canvas);
  const a = geometryBuffers();
  const b = geometryBuffers();
  const upload = backend.uploadParts?.bind(backend);
  expect(upload).toBeTypeOf('function');
  if (!upload) throw Error('missing partition support');
  upload([a, b]);
  const writes = env.device.queue.writeBuffer.mock.calls.length;
  upload([b, a, b]);
  expect(env.device.queue.writeBuffer.mock.calls.length).toBe(writes);
  const next = { ...b, positions: b.positions.slice() };
  next.positions[0] = 0.1;
  upload([a, next]);
  expect(env.device.queue.writeBuffer.mock.calls.length).toBe(writes + 5);
  const invalid = { ...next, positions: next.positions.slice() };
  invalid.positions[0] = Number.NaN;
  expect(() => upload([a, invalid])).toThrow(expect.objectContaining({ code: 'RND-E008' }));
  expect(env.device.destroy).not.toHaveBeenCalled();
  backend.render(frame());
  expect(lossSubscriptions).toHaveBeenCalledTimes(1);
  expect(env.device.addEventListener).toHaveBeenCalledTimes(1);
  backend.dispose();
  expect(env.device.destroy).toHaveBeenCalledTimes(1);
});

it('[RND-R183] preserves time in the final word of the raster state', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  b.upload(geometryBuffers());
  const state = () => e.device.queue.writeBuffer.mock.calls.at(-1)?.[2] as Float32Array;
  b.render(frame());
  expect(state()[55]).toBe(0);
  b.render(frame({ time: 1 / 3 }));
  expect(() => b.render(frame({ time: -1 }))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  await b.capturePixels(3, 2);
  expect(state().byteLength).toBe(224);
  expect(state()[55]).toBe(Math.fround(1 / 3));
  b.dispose();
});

it('[API-R045] selects WebGPU by default and respects explicit choices', async () => {
  const { createModelerAsync } = await import('../../../src/index.js');
  const e = environment();
  const element = Object.assign(e.canvas, {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  const view = await createModelerAsync({ element });
  expect(view.technology).toBe('webgpu');
  expect(
    view.compile('startshape S\nrule S { BALL { material GOLD } } material GOLD { metallicity 1 }')
      .ok,
  ).toBe(true);
  view.dispose();
  expect(e.device.destroy).toHaveBeenCalledTimes(1);
  const gl = await createModelerAsync({ element: fakeCanvas().asCanvas(), backend: 'webgl2' });
  expect(gl.technology).toBe('webgl2');
  gl.dispose();
  await expect(createModelerAsync({ element, backend: 'bad' as never })).rejects.toMatchObject({
    code: 'API-E004',
  });
  expect(e.gpu.requestAdapter).toHaveBeenCalledTimes(1);
  vi.stubGlobal('navigator', {});
  await expect(createModelerAsync({ element, backend: 'webgpu' })).rejects.toMatchObject({
    code: 'RND-E007',
  });
  const fallback = await createModelerAsync({ element: fakeCanvas().asCanvas() });
  expect(fallback.technology).toBe('webgl2');
  fallback.dispose();
});

it('[API-R045] retries a rejected context request but never retries a locked canvas', async () => {
  const { createModelerAsync } = await import('../../../src/index.js');
  const e = environment();
  const element = fakeCanvas().asCanvas();
  const request = element.getContext.bind(element);
  Object.defineProperty(element, 'getContext', {
    value: (type: string) => {
      if (type === 'webgpu') throw new Error('Unsupported');
      return request(type);
    },
  });
  const gl = await createModelerAsync({ element });
  expect(gl.technology).toBe('webgl2');
  expect(e.device.destroy).toHaveBeenCalledTimes(1);
  gl.dispose();
  const locked = environment();
  Object.assign(locked.canvas, { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  locked.context.configure.mockImplementationOnce(() => {
    locked.device.popErrorScope.mockRejectedValueOnce(new Error('Invalid configuration'));
  });
  await expect(createModelerAsync({ element: locked.canvas })).rejects.toMatchObject({
    code: 'RND-E007',
  });
  expect(locked.canvas.getContext).toHaveBeenCalledTimes(1);
  expect(locked.device.destroy).toHaveBeenCalledTimes(1);
});

it('[API-R045] abandons delayed WebGPU preparation without locking the canvas', async () => {
  const { createModelerAsync } = await import('../../../src/index.js');
  const e = environment();
  const gl = fakeCanvas();
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  e.device.createRenderPipelineAsync.mockImplementationOnce(async () => {
    await waiting;
    return { getBindGroupLayout: () => ({}) };
  });
  vi.useFakeTimers();
  try {
    const pending = createModelerAsync({ element: gl.asCanvas(), backend: 'auto' });
    await vi.advanceTimersByTimeAsync(10000);
    const view = await pending;
    expect(view.technology).toBe('webgl2');
    finish();
    await vi.advanceTimersByTimeAsync(1);
    expect(e.device.destroy).toHaveBeenCalledTimes(1);
    expect(gl.contextRequests).toEqual(['webgl2']);
    view.dispose();
  } finally {
    vi.useRealTimers();
  }
});

it('[RND-R190] binds material vertices only for assigned parts and preserves custom WGSL restrictions', async () => {
  const { geometry, source, TRI } = await import('../materials/helpers.js');
  const painted = geometry(source(`material {emission 1 0 0} ${TRI}`));
  const e = environment();
  const backend = await createWebGPUBackend(e.canvas);
  const before = e.device.createBuffer.mock.calls.length;
  backend.uploadParts?.([painted, geometryBuffers()]);
  expect(e.device.createBuffer.mock.calls.length - before).toBe(11);
  backend.render(frame());
  const pass = e.beginRenderPass.mock.results[0]?.value;
  expect(pass.setVertexBuffer).toHaveBeenCalledTimes(11);
  expect(pass.setPipeline.mock.calls[0]).not.toEqual(pass.setPipeline.mock.calls[1]);
  backend.dispose();
  const custom = await createWebGPUBackend(environment().canvas, { shader: 'custom' });
  expect(custom.getCapabilities().supportedMaterialModels).toEqual([]);
  expect(() => custom.upload(painted)).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
  custom.dispose();
});

it('[API-R046] snapshots images before automatic WebGL2 fallback and rejects malformed tables before acquisition', async () => {
  const { createModelerAsync } = await import('../../../src/index.js');
  const e = environment();
  const c = fakeCanvas();
  const data = new Uint8Array([200, 90, 10, 255, 70, 30, 10, 255]);
  const images = { Tile: { width: 2, height: 1, data } };
  const element = c.asCanvas();
  await expect(
    createModelerAsync({ element, images: { Tile: { ...images.Tile, width: 0 } } }),
  ).rejects.toMatchObject({ code: 'RND-E008' });
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
  e.gpu.requestAdapter.mockRejectedValueOnce(Error('No adapter'));
  const expected = data.slice();
  const pending = createModelerAsync({ element, images });
  data.fill(0);
  const view = await pending;
  expect(view.technology).toBe('webgl2');
  expect(
    view.compile(
      'startshape S\nmaterial M {texture "Tile" metallicity 1} rule S { BALL {material M} }',
    ).ok,
  ).toBe(true);
  expect(
    c.gl
      .callsNamed('texImage2D')
      .find((call) => call.args[2] === c.gl.SRGB8_ALPHA8 && call.args[3] === 2)?.args[8],
  ).toEqual(expected);
  view.dispose();
});

it('[RND-R194] uses studio textures without a panorama and rolls back invalid uploads', async () => {
  const { geometry, source, TRI } = await import('../materials/helpers.js');
  const e = environment();
  const images = { Tile: { width: 1, height: 1, data: new Uint8Array([255, 0, 0, 255]) } };
  await expect(
    createWebGPUBackend(e.canvas, { materialPreview: true, shader: 'custom', images }),
  ).rejects.toMatchObject({ code: 'RND-E006' });
  await expect(
    createWebGPUBackend(e.canvas, {
      materialPreview: true,
      environmentMap: { width: 1, height: 1, pixels: new Float32Array(3) },
    }),
  ).rejects.toMatchObject({ code: 'RND-E006' });
  await expect(
    createWebGPUBackend(e.canvas, { materialPreview: 1 as never }),
  ).rejects.toMatchObject({ code: 'RND-E008' });
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
  Object.assign(e.device, {
    createBindGroupLayout: vi.fn(() => ({})),
    createPipelineLayout: vi.fn(() => ({})),
    createSampler: vi.fn(() => ({})),
  });
  Object.assign(e.device.queue, { writeTexture: vi.fn() });
  const b = await createWebGPUBackend(e.canvas, { materialPreview: true, images });
  expect(b.getCapabilities()).toMatchObject({
    supportedMaterialModels: ['surface-v1'],
    supportedMaterialTextures: true,
  });
  expect(
    e.device.createTexture.mock.calls.some(([d]) => d?.label?.startsWith('webgpu-environment')),
  ).toBe(false);
  const g = geometry(source(`material {texture "Tile" metallicity 1} ${TRI} ${TRI}`));
  b.upload(g);
  const bad = g.weights.slice();
  bad[12] = 1e7;
  expect(() => b.upload({ ...g, weights: bad })).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(() => b.upload(geometry(source(`material {texture "missing"} ${TRI}`)))).toThrow(
    'missing',
  );
  b.render(frame());
  expect(e.beginRenderPass.mock.results[0]?.value.draw).toHaveBeenCalledWith(6, 1, 0, 0);
  b.uploadParts?.([g, geometryBuffers()]);
  b.uploadParts?.([g, geometryBuffers()]);
  expect(
    e.device.createTexture.mock.calls.filter(([d]) => d?.label === 'material-image:Tile'),
  ).toHaveLength(1);
  b.render(frame());
  await b.capturePixels(3, 2);
  b.dispose();
  for (const r of e.resources) expect(r.destroy).toHaveBeenCalledTimes(1);
});

it('[API-R047] automatic map snapshot survives caller mutation and adapter failure', async () => {
  const { createModelerAsync } = await import('../../../src/index.js');
  const e = environment();
  const c = fakeCanvas();
  const element = c.asCanvas();
  const environmentMap = { width: 1, height: 1, pixels: new Float32Array([2, 1, 0]) };
  await expect(
    createModelerAsync({ element, environmentMap: { ...environmentMap, intensity: -1 } }),
  ).rejects.toMatchObject({ code: 'RND-E008' });
  expect(e.gpu.requestAdapter).not.toHaveBeenCalled();
  e.gpu.requestAdapter.mockRejectedValueOnce(Error('No adapter'));
  const pending = createModelerAsync({
    element,
    environmentMap,
    images: { Tile: { width: 1, height: 1, data: new Uint8Array([255, 0, 0, 255]) } },
  });
  environmentMap.pixels.fill(0);
  const view = await pending;
  expect(view.technology).toBe('webgl2');
  expect(
    view.compile('startshape S\nrule S { BALL { material { texture "Tile" metallicity 1 } } }').ok,
  ).toBe(true);
  expect(
    c.gl.callsNamed('texImage2D').some((call) => (call.args[8] as Float32Array)?.[0] === 2),
  ).toBe(true);
  view.dispose();
});

it('[RND-R221] [RND-R222] WebGPU preview and capture select ordered visible blocks for the current pose', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  const n = 256 * 3;
  const g = geometryBuffers(2 * n);
  for (let i = 0; i < 2 * n; i++) g.positions[i * 4] = i < n ? 0 : 4;
  b.upload(g);
  b.render(frame());
  await b.capturePixels(3, 2);
  const m = identity();
  m[12] = -4;
  b.render(frame({ bones: [m] }));
  expect(e.beginRenderPass.mock.results[0]?.value.draw.mock.calls[0]?.[0]).toBe(n);
  expect(e.beginRenderPass.mock.results[2]?.value.draw.mock.calls[0]?.[0]).toBe(n);
  expect(e.beginRenderPass.mock.results[3]?.value.draw).toHaveBeenCalledWith(n, 1, n, 0);
  b.dispose();
});

it('[RND-R222] keeps all vertices with a raw WGSL override, including multipart draws', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas, { shader: 'custom' });
  const mesh = geometryBuffers(768);
  const projection = identity();
  projection[12] = 12;
  b.uploadParts?.([mesh, mesh]);
  b.render(frame({ viewProjection: projection }));
  expect(e.beginRenderPass.mock.results[0]?.value.draw).toHaveBeenCalledTimes(2);
  b.dispose();
});

it('[RND-R222] keeps full untextured WebGPU draws distinct from shadow caster ranges', async () => {
  const e = environment();
  const b = await createWebGPUBackend(e.canvas);
  b.upload(geometryBuffers(6));
  b.render(frame());
  expect(e.beginRenderPass.mock.results[0]?.value.draw).toHaveBeenCalledWith(6);
  b.dispose();
});

function lookupDevice() {
  const e = environment();
  Object.assign(e.device.limits, {
    maxStorageBuffersPerShaderStage: 3,
    maxBindGroups: 4,
    maxVertexBuffers: 8,
    maxBindGroupsPlusVertexBuffers: 24,
  });
  Object.assign(e.device, {
    createBindGroupLayout: vi.fn(() => ({})),
    createPipelineLayout: vi.fn(() => ({})),
    createSampler: vi.fn(() => ({})),
  });
  Object.assign(e.device.queue, { writeTexture: vi.fn() });
  return e;
}

const surface = {
  model: 'surface-v1',
  baseColor: [0.5, 0.25, 1],
  emission: [1.5, 0.75, 0.5],
  reflectivity: 0.25,
  metallicity: 0.5,
  glossiness: 0.75,
  transmission: 0.125,
  ior: 1.75,
} as const;
function paintedPart(ids = [0, 0xffffffff, 0], count = 1) {
  return {
    ...geometryBuffers(ids.length * 3),
    materialIds: Uint32Array.from(ids),
    materials: Array.from({ length: count }, () => surface),
  };
}

it('[RND-R250] selects the smaller valid representation independently per part', async () => {
  for (const [limits, expected] of [
    [{}, [5, 6, 5]],
    [{ maxStorageBuffersPerShaderStage: 2 }, [6, 6, 5]],
    [{ maxStorageBuffersInVertexStage: 2 }, [6, 6, 5]],
    [{ maxBindGroups: 1 }, [6, 6, 5]],
    [{ maxBindGroupsPlusVertexBuffers: 6 }, [6, 6, 5]],
    [{ maxStorageBufferBindingSize: 80 }, [6, 6, 5]],
  ] as const) {
    const e = lookupDevice();
    Object.assign(e.device.limits, limits);
    const b = await createWebGPUBackend(e.canvas);
    b.uploadParts?.([paintedPart([0]), paintedPart([0], 4), geometryBuffers()]);
    b.render(frame());
    const calls = e.beginRenderPass.mock.results[0]?.value.setVertexBuffer.mock.calls;
    expect(calls.map(([i]: [number]) => i)).toEqual(
      expected.flatMap((n) => Array.from({ length: n }, (_, i) => i)),
    );
    b.dispose();
  }
});

it('[RND-R250] retains the ordinary studio pipeline on optional pipeline failure', async () => {
  const e = lookupDevice();
  const build = e.device.createRenderPipelineAsync.getMockImplementation();
  e.device.createRenderPipelineAsync.mockImplementation(async (desc) => {
    if (desc.label === 'triangle-materials') throw Error('unavailable');
    if (!build) throw Error('missing mock');
    return build(desc);
  });
  const b = await createWebGPUBackend(e.canvas);
  expect(
    e.device.createRenderPipelineAsync.mock.calls.some(([d]) => d.label === 'triangle-materials'),
  ).toBe(true);
  b.upload(paintedPart());
  b.render(frame());
  expect(e.beginRenderPass.mock.results[0]?.value.setVertexBuffer).toHaveBeenCalledTimes(6);
  b.dispose();
});

it('[RND-R251] uploads the original uint32 IDs and exact legacy and explicit rows once', async () => {
  const e = lookupDevice();
  const b = await createWebGPUBackend(e.canvas);
  const g = paintedPart([1, 0xffffffff, 0], 2);
  const other = {
    ...surface,
    ior: 1.25,
    displacement: {
      image: 'Relief',
      amplitude: 1,
      midpoint: 0.5,
      subdivision: 1,
      interpolation: 'linear' as const,
    },
  };
  const data = { ...g, materials: [surface, other] };
  data.bones[0] = 65535;
  const before = e.device.createBuffer.mock.calls.length;
  b.upload(data);
  const buffers = e.device.createBuffer.mock.calls.slice(before);
  expect(buffers.map(([d]) => d.size)).toEqual([144, 108, 144, 144, 36, 144, 12]);
  const writes = e.device.queue.writeBuffer.mock.calls.slice(-7);
  const bytes = (idx: number) => writes[idx]?.[2] as ArrayBuffer;
  expect(new Uint32Array(bytes(4))[0]).toBe(65535);
  expect(new Uint32Array(bytes(6))).toEqual(data.materialIds);
  const table = new Float32Array(bytes(5));
  expect(table.slice(0, 12)).toEqual(Float32Array.of(0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.5, 0));
  expect(table.slice(12, 24)).toEqual(
    Float32Array.of(0.5, 0.25, 1, 0.25, 1.5, 0.75, 0.5, 0.5, 0.75, 0.125, 1.75, 1),
  );
  expect(table[34]).toBe(1.25);
  const { mappedMaterialVertices } = await import('../../../src/render/webgpu-environment.js');
  const expected = mappedMaterialVertices(data);
  for (const [i, id] of data.materialIds.entries()) {
    const k = ((id + 1) >>> 0) * 12;
    expect(table.slice(k, k + 12)).toEqual(expected.slice(i * 36, i * 36 + 12));
  }
  b.upload(data);
  expect(e.device.createBuffer.mock.calls.length - before).toBe(7);
  b.dispose();
});

it('[RND-R252] binds distinct lookup tables after textures in ordered multipart draws and capture', async () => {
  const e = lookupDevice();
  const b = await createWebGPUBackend(e.canvas, {
    materialPreview: true,
    images: { Tile: { width: 1, height: 1, data: Uint8Array.of(255, 0, 0, 255) } },
  });
  const tile = {
    ...surface,
    texture: 'Tile',
    textureFilter: 'linear',
    textureWrap: 'repeat',
    uvScale: [1, 1],
    uvOffset: [0, 0],
  } as const;
  const a = { ...paintedPart(), materials: [tile] };
  const c = paintedPart();
  b.uploadParts?.([a, c, a]);
  b.render(frame());
  await b.capturePixels(3, 3);
  for (const index of [0, 2]) {
    const pass = e.beginRenderPass.mock.results[index]?.value;
    const groups = pass.setBindGroup.mock.calls.filter(([i]: [number]) => i === 2);
    expect(groups).toHaveLength(3);
    expect(groups[0]?.[1]).toBe(groups[2]?.[1]);
    expect(groups[0]?.[1]).not.toBe(groups[1]?.[1]);
    expect(pass.draw.mock.calls.map((args: number[]) => args[2])).toEqual([0, 3, 6, 0, 0, 3, 6]);
    expect(pass.setVertexBuffer).toHaveBeenCalledTimes(15);
  }
  b.dispose();
});

it('[RND-R253] rolls back partial storage uploads, reuses parts and releases each buffer once', async () => {
  const e = lookupDevice();
  const b = await createWebGPUBackend(e.canvas);
  const a = paintedPart();
  b.upload(a);
  b.render(frame());
  const lookupBinding = (pass: number) =>
    e.beginRenderPass.mock.results[pass]?.value.setBindGroup.mock.calls.find(
      ([index]: [number]) => index === 1,
    )?.[1];
  const binding = lookupBinding(0);
  expect(binding).toBeDefined();
  const lastPair = () => e.device.createBuffer.mock.results.slice(-2).map((r) => r.value);
  const accepted = lastPair();
  const start = e.resources.length;
  e.device.createBindGroup.mockImplementationOnce(() => {
    throw Error('rejected group');
  });
  expect(() => b.upload(paintedPart([0]))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(e.resources.slice(start)).toHaveLength(7);
  for (const r of e.resources.slice(start)) expect(r.destroy).toHaveBeenCalledOnce();
  for (const r of accepted) expect(r.destroy).not.toHaveBeenCalled();
  await b.capturePixels(2, 2);
  expect(lookupBinding(2)).toBe(binding);
  b.uploadParts?.([a]);
  for (const r of accepted) expect(r.destroy).toHaveBeenCalledOnce();
  const retained = lastPair();
  const n = e.resources.length;
  b.uploadParts?.([a, a]);
  expect(e.resources).toHaveLength(n);
  b.upload(paintedPart([0]));
  for (const r of retained) expect(r.destroy).toHaveBeenCalledOnce();
  const active = lastPair();
  e.lose({});
  await Promise.resolve();
  for (const r of active) expect(r.destroy).toHaveBeenCalledOnce();
  b.dispose();
  for (const r of e.resources) expect(r.destroy).toHaveBeenCalledOnce();
});

it('[API-R093] stops renderer preparation before a late auxiliary upload', async () => {
  const { compileModel } = await import('../../../src/index.js');
  const result = compileModel('startshape S\nrule S {}');
  if (!result.ok) throw Error('failed to bind');
  const e = environment();
  const element = Object.assign(e.canvas, {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  const writeTexture = vi.fn();
  Object.assign(e.device.queue, { writeTexture });
  Object.assign(e.device, { createSampler: () => ({}) });
  const getCompilationInfo = vi.fn(async () => {
    result.model.dispose();
    return { messages: [] };
  });
  e.device.createShaderModule.mockReturnValueOnce({ getCompilationInfo });
  const pending = result.model.attachAsync({
    element,
    postShader: { webgl2: 'glsl', webgpu: 'wgsl' },
    auxiliaryImages: { mask: { width: 1, height: 1, data: new Uint8Array(4) } },
  });
  expect(await pending).toMatchObject({ ok: false, diagnostics: [{ code: 'API-E009' }] });
  expect(getCompilationInfo).toHaveBeenCalledOnce();
  expect(writeTexture).not.toHaveBeenCalled();
  expect(e.device.destroy).toHaveBeenCalledOnce();
  expect(element.getContext).not.toHaveBeenCalled();
});
