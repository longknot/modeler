import type { createWebGL2Backend } from '../../../src/render/index.js';

/** Runs against a browser WebGL2 implementation, never the fake GL. */
export async function runBrowserContract(create: typeof createWebGL2Backend) {
  const canvas = document.createElement('canvas');
  canvas.width = 80;
  canvas.height = 60;
  document.body.append(canvas);
  const gl = canvas.getContext('webgl2');
  if (gl === null) return { skip: 'WebGL2 unavailable' };
  const check = (condition: boolean, message: string): void => {
    if (!condition) throw new Error(message);
  };
  const backend = create(canvas, { mode: 'raster', features: [] });
  check(backend.getCapabilities().technology === 'webgl2', 'Wrong technology');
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
  backend.resize(100, 70, 2);
  const image = await capture;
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
  check(canvas.width === 200 && canvas.height === 140, 'Capture changed newer visible dimensions');
  check(
    Array.from(gl.getParameter(gl.VIEWPORT) as Int32Array).join(',') === '0,0,200,140',
    'Capture changed viewport',
  );
  check(gl.getParameter(gl.FRAMEBUFFER_BINDING) === null, 'Capture left framebuffer bound');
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
  check((dark[(8 * 32 + 8) * 4 + 1] ?? 0) < 20, 'Normal sign ignored');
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
  for (let vertex = 6; vertex < 9; vertex++) weights[vertex * 4] = 2 / 3;
  backend.upload(geometry);
  backend.render(frame);
  const weighted = await backend.capturePixels(32, 32);
  check(
    (weighted[(24 * 32 + 24) * 4 + 2] ?? 0) > (bottom[2] ?? 0) + 15,
    'Nonzero weight transport',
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
  canvas.dataset.stage = 'loss event';
  const extension = gl.getExtension('WEBGL_lose_context');
  let recovery = 'extension unavailable';
  if (extension !== null) {
    const lost = new Promise<void>((resolve) =>
      canvas.addEventListener('webglcontextlost', () => resolve(), { once: true }),
    );
    extension.loseContext();
    await lost;
    check(!backend.isAvailable(), 'Context loss readiness');
    // Restore in a new task, after the browser finishes dispatching loss.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    canvas.dataset.stage = 'restore event';
    const restored = new Promise<void>((resolve) =>
      canvas.addEventListener('webglcontextrestored', () => resolve(), { once: true }),
    );
    extension.restoreContext();
    await restored;
    canvas.dataset.stage = 'recovered';
    check(backend.isAvailable(), 'Context recovery readiness');
    const recovered = await backend.capturePixels(32, 32);
    check(
      recovered.every((byte, index) => byte === image[index]),
      'Recovery changed accepted pixels',
    );
    recovery = 'passed';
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
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  backend.dispose();
  check(!backend.isAvailable(), 'Disposal readiness');
  check(backend.getCapabilities().mode === 'raster', 'Disposed capability query');
  return {
    renderer,
    recovery,
    top,
    bottom,
    checks:
      'orientation, depth, winding, normals, lights, weights, RGBA, alpha, matrix, capture isolation, empty geometry, loss/recovery',
  };
}
