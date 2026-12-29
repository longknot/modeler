import { createModeler } from '../../src/index.ts';
import { pack, renderer } from './palette.mjs';

const cameras = [
  [0, -13.15, 0, 0],
  [1, -11.8, 12, -4],
  [-8, -7, 65, 6],
  [3, 4, -140, 12],
  [0, 11, 180, -6],
  [10, 1, -80, 2],
];
const bots = [
  [0, -3.3],
  [10, -1],
  [-10, -1],
  [5, 11],
  [-5, 11],
];
function pose(t) {
  const u = t * cameras.length;
  const i = Math.floor(u);
  const [x, z, Heading, Pitch] = cameras[i].map(
    (v, j) => v + (cameras[(i + 1) % cameras.length][j] - v) * (u - i),
  );
  const values = { X: x * 0.27, Z: z * 0.27, Heading, Pitch };
  for (const [k, [bx, bz]] of bots.entries()) {
    const angle = t * 2 * Math.PI + 2.7 * k;
    const dx = bx + 0.5 * Math.sin(angle);
    const dz = bz + 0.5 * Math.cos(angle);
    values[`DX${k}`] = dx * 0.27;
    values[`DZ${k}`] = dz * 0.27;
    values[`DY${k}`] = (1.57 + k * 0.1 + 0.2 * Math.sin(angle)) * 0.27;
    values[`Yaw${k}`] = (Math.atan2(dx - x, dz - z) * 180) / Math.PI;
    if (k < 4) values[`Lock${k}`] = t > (k + 1) / 5 ? -2 : 0;
  }
  return values;
}

function setup({ source, width, height, layouts }, reflective, capacity, layout) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const options = { materialPreview: true, ...(!capacity ? { images: {} } : {}) };
  if (reflective)
    options.planarReflection = { resolutionScale: 0.5, roughness: 0.27, strength: 0.46 };
  const { backend, limits, slots } = renderer(canvas, options, capacity, layout);
  const view = createModeler({ backend });
  view.resize(width, height);
  const result = view.compile(source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  view.setFov(62);
  if (layout === 'production' && capacity && !backend.packed)
    throw Error('Production palette inactive');
  if (capacity && layout !== 'production' && slots?.() !== 13)
    throw Error(`Expected 13 slots, got ${slots?.()} with ${JSON.stringify(limits)}`);
  if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height)
    throw Error('Wrong resolution');
  if (!reflective && !capacity) {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    console.log(
      JSON.stringify({
        width,
        height,
        limits,
        renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        aa: gl.getContextAttributes().antialias,
      }),
    );
  }
  const timer = layouts ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  return { gl, view, backend, capacity, layout, timer };
}

// Expand the actual draw commands into triangle addresses per pass. Compare
// those and the final framebuffer before removing instrumentation for timing.
function verify({ gl, view, backend, capacity, layout }, refs, reflective) {
  const { drawArrays, bufferData, uniform4fv } = gl;
  const visible = backend.visible;
  let passes;
  let draws;
  gl.drawArrays = (mode, first, count) => {
    if (mode !== gl.TRIANGLES || first % 3 || count % 3) throw Error('Unexpected primitive');
    draws++;
    const pass = passes.at(-1);
    for (let i = first; i < first + count; i += 3) pass.push(i);
    drawArrays.call(gl, mode, first, count);
  };
  backend.visible = (...args) => {
    passes.push([]);
    return visible(...args);
  };
  gl.bufferData = () => {
    throw Error('Unexpected buffer upload during pose update');
  };
  gl.uniform4fv = (location, data, ...rest) => {
    if (capacity && data.length >= capacity * 12) throw Error('Unexpected palette upload');
    uniform4fv.call(gl, location, data, ...rest);
  };
  const counts = [];
  const triangles = [];
  for (let i = 0; i < cameras.length; i++) {
    passes = [];
    draws = 0;
    view.setLiveParams(pose(i / cameras.length));
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(
      0,
      0,
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    if (!draws || passes.length !== (reflective ? 2 : 1) || gl.getError() !== gl.NO_ERROR)
      throw Error('Unexpected draw or WebGL error');
    if (!capacity) {
      if (new Set(pixels).size < 32) throw Error('Blank reference');
      refs.push({ passes, pixels, draws });
    } else {
      const ref = refs[i];
      if (draws >= ref.draws) throw Error('No draw reduction');
      for (const [k, pass] of passes.entries()) {
        const expected = ref.passes[k];
        if (pass.length !== expected.length || pass.some((v, j) => v !== expected[j]))
          throw Error('Triangle sequence changed');
      }
      const mismatch = pixels.findIndex((v, j) => v !== ref.pixels[j]);
      if (mismatch >= 0) throw Error(`RGBA mismatch at pose ${i}, byte ${mismatch}`);
    }
    counts.push(draws);
    triangles.push(passes.reduce((n, p) => n + p.length, 0));
  }
  Object.assign(gl, { drawArrays, bufferData, uniform4fv });
  backend.visible = visible;
  console.log(JSON.stringify({ reflective, capacity, layout, draws: counts, triangles }));
}

const frame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
async function measure({ gl, view, timer }, poses) {
  const queries = [];
  const gpu = [];
  if (timer) gl.getParameter(timer.GPU_DISJOINT_EXT);
  const queue = [];
  const cpu = [];
  const starts = [];
  let stalls = 0;
  async function wait() {
    const sync = queue.shift();
    const start = performance.now();
    for (;;) {
      const status = gl.clientWaitSync(sync, 0, 0);
      if (status === gl.WAIT_FAILED || performance.now() - start > 15000)
        throw Error('GPU wait failed');
      if (status !== gl.TIMEOUT_EXPIRED) break;
      stalls++;
      await frame();
    }
    gl.deleteSync(sync);
  }
  for (const patch of poses) {
    await frame();
    if (queue.length >= 2) await wait();
    if (timer) {
      const query = gl.createQuery();
      queries.push(query);
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    }
    const start = performance.now();
    view.setLiveParams(patch);
    cpu.push(performance.now() - start);
    if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT);
    starts.push(start);
    queue.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
  }
  await frame();
  while (queue.length) await wait();
  const elapsed = performance.now() - starts[0];
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('GL error during timing');
  if (timer) {
    const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
    for (const q of queries) {
      if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
        gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
    }
  }
  return { gpu, cpu, elapsed, stalls, interval: starts.slice(1).map((s, i) => s - starts[i]) };
}
function summary(rounds) {
  const stats = (key) => {
    const values = rounds.flatMap((r) => r[key]).sort((a, b) => a - b);
    return [0.5, 0.95].map((q) => Number(values[Math.ceil(values.length * q) - 1].toFixed(2)));
  };
  const fps = (r) => Number(((1000 * r.cpu.length) / r.elapsed).toFixed(1));
  return {
    gpuSamples: rounds.flatMap((r) => r.gpu).length,
    gpu: rounds.some((r) => r.gpu.length) ? stats('gpu') : null,
    cpu: stats('cpu'),
    interval: stats('interval'),
    fps: rounds.map(fps),
    stalls: rounds.map((r) => r.stalls),
  };
}
export async function benchmark(config) {
  const { software } = config;
  const sizes = config.production
    ? [0, 16]
    : config.layouts
      ? [0, 16, 16, 16]
      : software
        ? [0, 16]
        : [0, 16, 64];
  const patches = Array.from({ length: software ? 18 : 120 }, (_, i) =>
    pose(i / (software ? 18 : 120)),
  );
  const warm = patches.slice(-(software ? 3 : 15));
  for (const reflective of [false, true]) {
    const refs = [];
    const variants = sizes.map((capacity, i) => {
      const v = setup(
        config,
        reflective,
        capacity,
        config.production
          ? 'production'
          : config.layouts
            ? ['control', 'byte', 'pair', 'interleaved'][i]
            : 'byte',
      );
      verify(v, refs, reflective);
      return { ...v, rounds: [] };
    });
    refs.length = 0;
    if (config.layouts && !config.production) {
      const control = variants.shift();
      if (!reflective) packing(control.backend.lastBuffers, variants);
      control.view.dispose();
      control.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    // Rotate the starting variant so that each gets every position once.
    for (let r = 0; r < variants.length && !config.verifyOnly; r++) {
      for (const v of variants) {
        document.body.replaceChildren(v.gl.canvas);
        await measure(v, warm);
        v.rounds.push(await measure(v, patches));
        console.log(
          JSON.stringify({
            reflective,
            capacity: v.capacity,
            layout: v.layout,
            round: r + 1,
            ...summary(v.rounds),
          }),
        );
      }
      variants.push(variants.shift());
    }
    for (const { gl, view } of variants) {
      view.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
}

// Isolate allocation and packing from validation, upload and rendering.
function packing(g, variants) {
  const times = new Map(variants.map((v) => [v.layout, []]));
  for (let i = 0; i < 36; i++) {
    for (let j = 0; j < 3; j++) {
      const { layout } = variants[(i + j) % 3];
      const start = performance.now();
      const p = pack(g, 16, layout);
      const ms = performance.now() - start;
      if (p.size !== 13) throw Error('Bad material count');
      if (i >= 6) times.get(layout).push(ms);
    }
  }
  for (const [layout, t] of times) {
    t.sort((a, b) => a - b);
    console.log(JSON.stringify({ layout, packMs: [t[14], t[28]] }));
  }
}
