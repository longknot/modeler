import { layouts, pack, shader } from './layouts.mjs';
import { foundry, terrain } from './scenes.mjs';

const now = () => performance.now();

async function pipeline(device, mode, samples) {
  const module = device.createShaderModule({ code: shader(mode) });
  const pair = mode === 'vertex' || mode === 'fragment';
  const buffers = [16, 12, 16, 16, 4].map((arrayStride, shaderLocation) => ({
    arrayStride,
    attributes: [
      {
        shaderLocation,
        offset: 0,
        format:
          shaderLocation === 4
            ? pair
              ? 'uint16x2'
              : 'uint32'
            : arrayStride === 12
              ? 'float32x3'
              : 'float32x4',
      },
    ],
  }));
  if (mode === 'stock')
    buffers.push({
      arrayStride: 48,
      attributes: [0, 1, 2].map((i) => ({
        shaderLocation: 5 + i,
        offset: i * 16,
        format: 'float32x4',
      })),
    });
  return device.createRenderPipelineAsync({
    label: mode,
    layout: 'auto',
    multisample: { count: samples },
    vertex: { module, entryPoint: 'vs', buffers },
    fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
    primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'none' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less-equal' },
  });
}

function targets(device, { width, height, samples }) {
  const size = [width, height];
  const texture = (format) =>
    device.createTexture({
      size,
      format,
      sampleCount: samples,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  const color = texture('rgba8unorm');
  const depth = texture('depth24plus');
  const output = device.createTexture({
    size,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size: width * height * 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  return {
    pass: {
      colorAttachments: [
        {
          view: color.createView(),
          resolveTarget: output.createView(),
          clearValue: [0, 0, 0, 0],
          loadOp: 'clear',
          storeOp: 'discard',
        },
      ],
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: 'clear',
        depthClearValue: 1,
        depthStoreOp: 'discard',
      },
    },
    async pixels() {
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer(
        { texture: output },
        { buffer: read, bytesPerRow: width * 4 },
        size,
      );
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const data = new Uint8Array(read.getMappedRange().slice(0));
      read.unmap();
      return data;
    },
  };
}

function compare(pixels, reference) {
  let covered = 0;
  let changed = 0;
  let maxDelta = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]) covered++;
    let d = 0;
    for (let k = i; k < i + 4; k++) d = Math.max(d, Math.abs(pixels[k] - reference[k]));
    if (d) changed++;
    maxDelta = Math.max(d, maxDelta);
  }
  if (!covered) throw Error('Empty image');
  return { covered, changed, maxDelta };
}

async function upload(device, g, mode) {
  const begin = now();
  const packed = pack(g, mode);
  const start = now();
  const data = [g.positions, g.normals, g.colors, g.weights, packed.indices];
  if (packed.attributes) data.push(packed.attributes);
  const storage = [packed.table, packed.triangles].filter(Boolean);
  function write(array, usage) {
    const buffer = device.createBuffer({
      size: array.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, array);
    return buffer;
  }
  const vertices = data.map((a) => write(a, GPUBufferUsage.VERTEX));
  const tables = storage.map((a) => write(a, GPUBufferUsage.STORAGE));
  device.queue.submit([]);
  const submitted = now();
  await device.queue.onSubmittedWorkDone();
  const done = now();
  return {
    vertices,
    tables,
    bytes: [...vertices, ...tables].reduce((n, b) => n + b.size, 0),
    tableBytes: packed.table?.byteLength ?? 0,
    timing: { pack: start - begin, uploadSubmit: submitted - start, uploadDone: done - start },
  };
}

function drawFactory(device, target, program, buffers, poses) {
  const uniform = device.createBuffer({
    size: 224,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bones = device.createBuffer({
    size: Math.max(...poses.map((p) => p.bones.byteLength)),
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const all = [uniform, bones, ...buffers.tables];
  const group = device.createBindGroup({
    layout: program.getBindGroupLayout(0),
    entries: all.map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
  return {
    draw(pose) {
      device.queue.writeBuffer(uniform, 0, pose.state);
      device.queue.writeBuffer(bones, 0, pose.bones);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass(target.pass);
      pass.setPipeline(program);
      pass.setBindGroup(0, group);
      buffers.vertices.forEach((v, i) => pass.setVertexBuffer(i, v));
      for (const range of pose.ranges) pass.draw(range.count, 1, range.first, 0);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    dispose() {
      for (const buffer of [...all, ...buffers.vertices]) buffer.destroy();
    },
  };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}

async function measure(device, target, programs, { name, g, poses }, { cycles, rounds }) {
  const rows = {};
  const reference = [];
  console.log(`${name} ${g.bones.length / 3} triangles`);
  for (const mode of layouts) {
    const buffers = await upload(device, g, mode);
    const job = drawFactory(device, target, programs[mode], buffers, poses);
    const pixels = [];
    for (const [i, p] of poses.entries()) {
      job.draw(p);
      const bytes = await target.pixels();
      if (mode === 'stock') reference.push(bytes);
      pixels.push(compare(bytes, reference[i]));
    }
    rows[mode] = { bytes: buffers.bytes, tableBytes: buffers.tableBytes, pixels, rounds: {} };
    job.dispose();
  }
  // Rotate order to put every layout in each position once per four rounds.
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < layouts.length; i++) {
      const mode = layouts[(r + i) % layouts.length];
      const buffers = await upload(device, g, mode);
      const job = drawFactory(device, target, programs[mode], buffers, poses);
      for (const p of poses) job.draw(p);
      await device.queue.onSubmittedWorkDone();
      const start = now();
      for (let j = 0; j < cycles; j++) for (const p of poses) job.draw(p);
      const submitted = now();
      await device.queue.onSubmittedWorkDone();
      const done = now();
      const count = cycles * poses.length;
      const times = {
        ...buffers.timing,
        frameSubmit: (submitted - start) / count,
        frameDone: (done - start) / count,
      };
      for (const [k, v] of Object.entries(times)) {
        rows[mode].rounds[k] ??= [];
        rows[mode].rounds[k].push(v);
      }
      job.dispose();
    }
    console.log(`${name} round ${r + 1}`);
  }
  for (const row of Object.values(rows)) {
    row.median = Object.fromEntries(
      Object.entries(row.rounds).map(([k, values]) => [k, median(values)]),
    );
  }
  return {
    name,
    vertices: g.bones.length,
    materials: g.materials.length,
    poses: poses.length,
    nonzeroFirst: poses.some((p) => p.ranges.some((range) => range.first > 0)),
    draws: poses.map((p) => p.ranges.length),
    triangles: poses.map((p) => p.ranges.reduce((n, range) => n + range.count / 3, 0)),
    layouts: rows,
  };
}

export async function benchmark(config) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw Error('No WebGPU adapter');
  const { vendor, architecture, isFallbackAdapter } = adapter.info;
  const device = await adapter.requestDevice();
  const errors = [];
  device.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  device.lost.then((info) => {
    if (info.reason !== 'destroyed') errors.push(info.message);
  });
  device.pushErrorScope('validation');
  try {
    const target = targets(device, config);
    const programs = {};
    for (const mode of layouts) programs[mode] = await pipeline(device, mode, config.samples);
    const workloads = [];
    for (const scene of [foundry, terrain]) {
      workloads.push(await measure(device, target, programs, scene(config), config));
    }
    const error = await device.popErrorScope();
    if (error) errors.push(error.message);
    if (errors.length) throw Error(errors.join('\n'));
    return { adapter: { vendor, architecture, isFallbackAdapter }, workloads };
  } finally {
    device.destroy();
  }
}
