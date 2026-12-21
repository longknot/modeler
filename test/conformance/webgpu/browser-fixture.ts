import type { createWebGL2Backend, createWebGPUBackend } from '../../../src/render/index.js';

/** Runs against a browser WebGPU implementation, never the fake GL. */
export async function runWebGPUContract(
  create: typeof createWebGPUBackend,
  gl: typeof createWebGL2Backend,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 80;
  canvas.height = 60;
  document.body.append(canvas);
  if (!navigator.gpu) return { skip: 'WebGPU unavailable' };
  if (!(await navigator.gpu.requestAdapter())) return { skip: 'No WebGPU adapter available' };
  const check = (condition: boolean, message: string): void => {
    if (!condition) throw new Error(message);
  };
  const context = canvas.getContext('webgpu');
  if (!context) throw new Error('WebGPU canvas context unavailable');
  let observedDevice: GPUDevice | undefined;
  const configure = context.configure.bind(context);
  context.configure = (configuration) => {
    observedDevice = configuration.device;
    configure(configuration);
  };
  const backend = await create(canvas, { mode: 'raster', features: [] });
  check(backend.getCapabilities().technology === 'webgpu', 'Wrong technology');
  canvas.dataset.stage = 'initial capture';
  const initialBlack = await backend.capturePixels(2, 2);
  check(
    initialBlack.every((byte, index) => byte === (index % 4 === 3 ? 255 : 0)),
    'Capture without frame must be opaque black',
  );
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  // Near green first, far red second: incorrect depth testing would expose red.
  // A blue triangle in the bottom right distinguishes channel and row order.
  const positions = new Float32Array([
    -0.9, 0.1, -0.4, 1, -0.1, 0.1, -0.4, 1, -0.5, 0.9, -0.4, 1, -0.9, 0.1, 0.4, 1, -0.1, 0.1, 0.4,
    1, -0.5, 0.9, 0.4, 1, 0.1, -0.9, 0, 1, 0.9, -0.9, 0, 1, 0.5, -0.1, 0, 1,
  ]);
  const normals = new Float32Array(27);
  const colors = new Float32Array(36);
  const weights = new Float32Array(36);
  for (let vertex = 0; vertex < 9; vertex++) {
    normals[vertex * 3 + 2] = 1;
    colors[vertex * 4 + (vertex < 3 ? 1 : vertex < 6 ? 0 : 2)] = 1;
  }
  const geometry = { positions, normals, colors, weights, bones: new Uint16Array(9) };
  const bone = identity.slice();
  const frame = { viewProjection: identity.slice(), bones: [bone] };
  backend.upload(geometry);
  backend.render(frame);
  const capture = backend.capturePixels(32, 32);
  // Mutations are a new upload/render submission; capture must keep its inputs.
  backend.upload({
    positions: new Float32Array(),
    normals: new Float32Array(),
    colors: new Float32Array(),
    weights: new Float32Array(),
    bones: new Uint16Array(),
  });
  backend.render(frame);
  backend.resize(100, 70, 2);
  const image = await capture;
  backend.upload(geometry);
  backend.render(frame);
  const sample = (x: number, y: number) =>
    Array.from(image.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4));
  const top = sample(8, 8);
  const bottom = sample(24, 24);
  const empty = sample(0, 0);
  check(image.length === 32 * 32 * 4, 'Capture byte length');
  check(
    top[0] === 0 && (top[1] ?? 0) > 8 && top[2] === 0 && top[3] === 255,
    `Orientation/depth/green ${top}`,
  );
  check(
    bottom[0] === 0 && bottom[1] === 0 && (bottom[2] ?? 0) > 8 && bottom[3] === 255,
    `Orientation/blue/alpha ${bottom}`,
  );
  check(empty.join(',') === '0,0,0,255', `Opaque background ${empty}`);
  // The unlit green triangle has constant shading, so intermediate green
  // values measure subpixel coverage along its edges.
  const green = top[1] ?? 0;
  const edgeCount = (pixels: Uint8Array) =>
    pixels.filter((v, i) => i % 4 === 1 && v > 0 && v < green).length;
  const edges = edgeCount(image);
  check(edges > 0, 'Default WebGPU capture has no partial edge coverage');
  const single = await create(document.createElement('canvas'), { sampleCount: 1 });
  try {
    single.upload(geometry);
    single.render(frame);
    const aliased = await single.capturePixels(32, 32);
    check(aliased[(8 * 32 + 8) * 4 + 1] === green, 'MSAA changed interior shading');
    check(edgeCount(aliased) === 0, 'Single-sample edges should have binary coverage');
  } finally {
    single.dispose();
  }
  // Split the near and far triangles across draws. A clear between parts
  // would expose the far triangle or lose coverage from the near triangle.
  const part = (start: number, end: number) => ({
    positions: positions.slice(start * 4, end * 4),
    normals: normals.slice(start * 3, end * 3),
    colors: colors.slice(start * 4, end * 4),
    weights: weights.slice(start * 4, end * 4),
    bones: geometry.bones.slice(start, end),
  });
  if (!backend.uploadParts) throw new Error('Missing multipart support');
  backend.uploadParts([part(0, 3), part(3, 9)]);
  backend.render(frame);
  const partitioned = await backend.capturePixels(32, 32);
  check(
    partitioned.every((v, i) => v === image[i]),
    'Multipart depth or coverage changed',
  );
  backend.upload(geometry);
  check(canvas.width === 200 && canvas.height === 140, 'Capture changed newer visible dimensions');
  const preview = gl(document.createElement('canvas'), { materialPreview: true });
  for (const raster of [backend, preview]) {
    const metal = {
      model: 'surface-v1' as const,
      baseColor: [1, 0, 0] as const,
      metallicity: 1,
      glossiness: 0.8,
      reflectivity: 1,
      transmission: 0,
      ior: 1.5,
      emission: [0, 0, 0] as const,
    };
    const surface = {
      ...geometry,
      materials: [metal, { ...metal, baseColor: [0, 0, 0] as const, emission: [0, 1, 0] as const }],
      materialIds: new Uint32Array([0, 0, 1]),
    };
    raster.upload(surface);
    raster.render({ ...frame, cameraPosition: [0, 0, 5] });
    const result = await raster.capturePixels(32, 32);
    const red = (8 * 32 + 8) * 4;
    const glow = (24 * 32 + 24) * 4;
    check(
      (result[red] ?? 0) > 30 && (result[red] ?? 0) > (result[red + 1] ?? 0) + 20,
      `no red metal ${raster.getCapabilities().technology}`,
    );
    check((result[glow + 1] ?? 0) > 140 && (result[glow] ?? 0) < 10, 'no green emission');
    raster.upload({ ...surface, materialIds: new Uint32Array([0, 0, 0xffffffff]) });
    raster.render(frame);
    const mixed = await raster.capturePixels(32, 32);
    check(
      mixed[glow + 2] === bottom[2] && mixed[glow + 1] === 0,
      'Mixed geometry changed legacy shading',
    );
  }
  preview.dispose();
  for (const rotation of [0, Math.PI]) {
    const mapped = gl(document.createElement('canvas'), {
      environmentMap: {
        width: 2,
        height: 1,
        rotation,
        pixels: new Float32Array([0, 0, 3, 2, 0, 0]),
      },
    });
    const before = await mapped.capturePixels(3, 5);
    check(before[0] === 0 && before[2] === 0, 'Pre-frame HDR capture');
    mapped.render({ viewProjection: identity });
    const sky = await mapped.capturePixels(3, 5);
    const channel = rotation === 0 ? 0 : 2;
    check(
      (sky[channel] ?? 0) > 230 && sky[2 - channel] === 0,
      `Rotated HDR sky ${sky.slice(0, 4)}`,
    );
    mapped.dispose();
  }
  const options = {
    materialPreview: true,
    images: {
      Tile: {
        width: 2,
        height: 2,
        data: new Uint8Array([255, 0, 0, 0, 0, 0, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]),
      },
    },
  };
  for (const raster of [
    gl(document.createElement('canvas'), options),
    gl(document.createElement('canvas'), {
      images: options.images,
      environmentMap: { width: 1, height: 1, pixels: new Float32Array([0.6, 0.6, 0.6]) },
    }),
    await create(document.createElement('canvas'), options),
    await create(document.createElement('canvas'), {
      images: options.images,
      environmentMap: { width: 1, height: 1, pixels: new Float32Array([0.6, 0.6, 0.6]) },
    }),
  ]) {
    const white = {
      model: 'surface-v1',
      baseColor: [1, 1, 1],
      metallicity: 1,
      glossiness: 0.7,
      reflectivity: 1,
      transmission: 0,
      ior: 1.5,
      emission: [0, 0, 0],
    } as const;
    const painted = {
      ...white,
      texture: 'Tile',
      textureFilter: 'nearest',
      textureWrap: 'clamp',
      uvScale: [1, 1],
      uvOffset: [0, 0],
    } as const;
    const name = raster.getCapabilities().technology;
    const read = async (u: number, v: number, emission = 0, plain = false) => {
      const uv = weights.slice();
      for (let i = 0; i < 9; i++) {
        uv[i * 4] = u;
        uv[i * 4 + 1] = v;
      }
      raster.upload({
        ...geometry,
        weights: uv,
        materials: [{ ...painted, emission: [0, emission, 0] }, white],
        materialIds: new Uint32Array(plain ? [1, 1, 1] : [0, 0, 1]),
      });
      raster.render({ ...frame, cameraPosition: [0, 0, 5] });
      const result = await raster.capturePixels(32, 32);
      const offset = 4 * (32 * 8 + 8);
      return Array.from(result.slice(offset, offset + 4));
    };
    const red = await read(0.25, 0.75);
    check(
      (red[0] ?? Number.NaN) > 50 && (red[2] ?? Number.NaN) < 10 && red[3] === 255,
      `${name} studio red and alpha ${red}`,
    );
    const blue = await read(0.25, 0.25);
    check(
      (blue[2] ?? Number.NaN) > 50 && (blue[0] ?? Number.NaN) < 10,
      `${name} studio blue ${blue}`,
    );
    const glow = await read(0.75, 0.75, 1);
    check(
      (glow[1] ?? Number.NaN) > 180 && (glow[0] ?? Number.NaN) < 10,
      `${name} emission on black ${glow}`,
    );
    const lit = await read(0.75, 0.25);
    const plain = await read(0.75, 0.25, 0, true);
    check(
      lit.every((n, i) => Math.abs(n - (plain[i] ?? Number.NaN)) <= 2),
      `${name} white texture ${lit} vs ${plain}`,
    );
    raster.dispose();
  }
  backend.upload(geometry);
  // Explicit lights, normals, front winding and nonzero weights exercise shading
  // transport beyond the ambient-only orientation fixture.
  const litFrame = {
    ...frame,
    cameraPosition: [0, 0, -100] as const,
    lights: [{ position: [0, 0, 10] as const, color: [0.5, 0.5, 0.5] as const }],
  };
  backend.render(litFrame);
  const lit = await backend.capturePixels(32, 32);
  check((lit[(8 * 32 + 8) * 4 + 1] ?? 0) > 50, 'Front-face normal/light transport');
  for (let vertex = 0; vertex < 3; vertex++) normals[vertex * 3 + 2] = -1;
  backend.upload(geometry);
  backend.render(litFrame);
  const dark = await backend.capturePixels(32, 32);
  check(dark[(8 * 32 + 8) * 4 + 1] === green, 'Reversed normal should leave only ambient light');
  const first = positions.slice(0, 4);
  positions.copyWithin(0, 4, 8);
  positions.set(first, 4);
  backend.upload(geometry);
  backend.render(litFrame);
  const backface = await backend.capturePixels(32, 32);
  check((backface[(8 * 32 + 8) * 4 + 1] ?? 0) > 50, 'Back-face winding/normal convention');
  positions.copyWithin(4, 0, 4);
  positions.set(first, 0);
  for (let vertex = 0; vertex < 3; vertex++) normals[vertex * 3 + 2] = 1;
  // SPEC-0320 uses weight.w for lightness. Blue lightened by 2/3 gains
  // equal red and green while retaining its full blue component.
  for (let vertex = 6; vertex < 9; vertex++) weights[vertex * 4 + 3] = 2 / 3;
  backend.upload(geometry);
  backend.render(frame);
  const weighted = await backend.capturePixels(32, 32);
  const offset = (24 * 32 + 24) * 4;
  check(
    Math.abs((weighted[offset] ?? 0) - (2 * (bottom[2] ?? 0)) / 3) <= 1 &&
      weighted[offset + 1] === weighted[offset] &&
      weighted[offset + 2] === bottom[2],
    'Nonzero lightness weight transport',
  );
  for (let vertex = 6; vertex < 9; vertex++) colors[vertex * 4 + 3] = -0.5;
  backend.upload(geometry);
  backend.render(frame);
  const translucent = await backend.capturePixels(32, 32);
  check(
    Math.abs((translucent[(24 * 32 + 24) * 4 + 3] ?? 0) - 128) <= 1,
    'Fractional alpha transport',
  );
  check(
    Math.abs(
      (translucent[(24 * 32 + 24) * 4 + 2] ?? 0) - (weighted[(24 * 32 + 24) * 4 + 2] ?? 0),
    ) <= 1,
    'Capture premultiplied RGB',
  );
  backend.render(frame);
  if (!observedDevice) throw new Error('Presentation device not configured');
  check(backend.isAvailable(), 'Backend unavailable before presentation read');
  const observed = observedDevice.createBuffer({ size: 256, usage: 9 });
  const observe = observedDevice.createCommandEncoder();
  observe.copyTextureToBuffer(
    { texture: context.getCurrentTexture(), origin: { x: 150, y: 105 } },
    { buffer: observed, bytesPerRow: 256 },
    { width: 1, height: 1 },
  );
  observedDevice.queue.submit([observe.finish()]);
  await observed.mapAsync(1);
  const visiblePixel = new Uint8Array(observed.getMappedRange()).slice(0, 4);
  observed.unmap();
  observed.destroy();
  check(
    Math.abs((visiblePixel[3] ?? 0) - 128) <= 2,
    `Visible fractional alpha ${visiblePixel}, size ${canvas.width}x${canvas.height}, available ${backend.isAvailable()}`,
  );
  check(
    Math.abs((visiblePixel[2] ?? 0) - (weighted[(24 * 32 + 24) * 4 + 2] ?? 0) * 0.5) <= 2,
    'Visible premultiplied RGB',
  );
  for (let vertex = 6; vertex < 9; vertex++) colors[vertex * 4 + 3] = 0;
  weights.fill(0);
  backend.upload(geometry);
  backend.render(frame);
  // Bone translation verifies the canonical column-major frame convention.
  bone[12] = 1;
  backend.render(frame);
  const moved = await backend.capturePixels(32, 32);
  check(moved[(8 * 32 + 8) * 4 + 1] === 0, 'Bone translation ignored');
  bone[12] = 0;
  backend.render(frame);
  geometry.positions[0] = Number.NaN;
  try {
    backend.upload(geometry);
    throw new Error('Malformed geometry accepted');
  } catch (error) {
    check((error as { code?: string }).code === 'RND-E008', 'Wrong geometry validation error');
  }
  // Empty geometry must replace the previous surface, not retain it in capture.
  backend.upload({
    positions: new Float32Array(),
    normals: new Float32Array(),
    colors: new Float32Array(),
    weights: new Float32Array(),
    bones: new Uint16Array(),
  });
  const black = await backend.capturePixels(2, 2);
  check(
    black.every((byte, index) => byte === (index % 4 === 3 ? 255 : 0)),
    'Empty geometry retained a surface',
  );
  const adapter = await navigator.gpu.requestAdapter();
  const renderer = JSON.stringify({
    vendor: adapter?.info.vendor,
    architecture: adapter?.info.architecture,
    description: adapter?.info.description,
  });
  const badCanvas = document.createElement('canvas');
  try {
    await create(badCanvas, { shader: 'invalid WGSL' });
    throw new Error('Invalid WGSL accepted');
  } catch (error) {
    check((error as { code?: string }).code === 'RND-E002', 'WGSL diagnostics error code');
  }
  backend.dispose();
  check(!backend.isAvailable(), 'Disposal readiness');
  check(backend.getCapabilities().mode === 'raster', 'Disposed capability query');
  return {
    renderer,
    edges,
    top,
    bottom,
    checks:
      'orientation, depth, winding, normals, lights, weights, RGBA, alpha, matrix, studio and HDR texture sampling, capture isolation, empty geometry',
  };
}
