import prefix from './first-diffuse.wgsl?raw';
import { buildPyramidGrid } from './hemisphere-projection.js';
import pyramid from './hemisphere-pyramid.wgsl?raw';
import rays from './hemisphere-rays.wgsl?raw';
import { buildHemisphereSecondary } from './hemisphere-secondary.js';
import {
  hemisphereModules,
  hemispherePhotonSource,
  hemisphereRayModule,
} from './hemisphere-source.js';
import shaders from './hemisphere.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildDepthPhotonCache } from './mesh-photon-data.js';
import photons from './photon-cache.wgsl?raw';
import trace from './trace.wgsl?raw';
/** Real nearest-hit workgroups; deliberately no clip-distances or texture bindings. */
export async function checkHemisphereRays(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const owned: GPUBuffer[] = [];
  const buffer = (
    array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage = GPUBufferUsage.STORAGE,
  ) => {
    const b = device.createBuffer({
      size: Math.max(16, array.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(b, 0, array);
    owned.push(b);
    return b;
  };
  const check = (v: boolean, m: string) => {
    if (!v) throw Error(m);
  };
  const modules = hemisphereModules(
    `${trace}\n${prefix}\n${hemispherePhotonSource(photons)}\n`,
    shaders,
  );
  const code = hemisphereRayModule(modules, pyramid, shaders, rays);
  const module = device.createShaderModule({ code: loopSource(code, loops) });
  const pipelines = await Promise.all(
    [false, true].map((use) =>
      device.createComputePipelineAsync({
        layout: 'auto',
        compute: {
          module,
          entryPoint: 'traceHemiRays',
          constants: { HEMI_PHOTONS: +use, MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
        },
      }),
    ),
  );
  const slots = new Float32Array(48);
  for (let d = 1; d <= 4; d++)
    slots.set([0, 0, 0, d, 0, 0, 1, 1, d, d * 2, d * 3, 0], (d - 1) * 12);
  const world = buffer(buildDepthPhotonCache(slots, 1, 4, true).data);
  const output = buffer(new Float32Array(8));
  let cases = 0;
  const run = async (
    kind: string,
    size: number,
    use = false,
    depth = 0,
    budget = 8,
    secondary = false,
  ) => {
    const from = owned.length;
    const records: number[] = [];
    const plane = (
      z: number,
      normal: number,
      front: number[],
      back = front,
      material = 0,
      mirror = 0,
      floor = false,
      left = false,
    ) => {
      const q = floor
        ? [
            [-1000, -0.001, -1000],
            [1000, -0.001, -1000],
            [1000, -0.001, 1000],
            [-1000, -0.001, 1000],
          ]
        : [
            [-100, -100, z],
            [100, -100, z],
            [100, 100, z],
            [-100, 100, z],
          ];
      if (kind === 'edge') {
        const x0 = left ? -100 : 0;
        const x1 = left ? 0 : 100;
        q.splice(
          0,
          q.length,
          ...[
            [x0, -100, z],
            [x1, -100, z],
            [x1, 100, z],
            [x0, 100, z],
          ].map((p) => [
            0.9238795325 * (p[0] ?? 0) - 0.3826834324 * (p[1] ?? 0),
            0.3826834324 * (p[0] ?? 0) + 0.9238795325 * (p[1] ?? 0),
            z,
          ]),
        );
      }
      for (const tri of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const p = new Float32Array(60);
        tri.forEach((v, i) => p.set(q[v] ?? [], i * 4));
        p[3] = material;
        p.set([0, 0, normal, mirror, 0.5, 0.75, 1, 0, ...front, 0, ...back, 0], 12);
        if (kind === 'constant')
          for (let side = 0; side < 2; side++)
            for (let k = 0; k < 4; k++)
              p.set([0.1 * (k + 1), 0.2 * (k + 1), 0.3 * (k + 1), 0], 28 + (side * 4 + k) * 4);
        records.push(...p);
      }
    };
    if (kind === 'constant') plane(1, -1, [0.3, 0.5, 2], [0.7, 0.8, 0.9]);
    if (kind === 'back') plane(1, 1, [0.3, 0.5, 2], [0.7, 0.8, 0.9]);
    if (kind === 'edge') {
      plane(1, -1, [0, 5, 0]);
      plane(1, -1, [0, 5, 0], undefined, 0, 0, false, true);
    }
    if (kind === 'nearest') {
      plane(2, -1, [4, 0, 0]);
      plane(1, -1, [0, 5, 0]);
    }
    if (kind === 'floor') plane(0, -1, [2, 3, 4], undefined, 0, 0, true);
    if (kind === 'near') plane(0.0004001, -1, [2, 3, 4]);
    if (kind === 'mirror' || kind === 'secondary')
      plane(1, -1, [0, 0, 0], undefined, 1, kind === 'secondary' ? 1 : 0);
    const data = new Float32Array(records);
    const tree = buildHemisphereSecondary(data, new Float32Array()).tree;
    const patches = buffer(data.length ? data : new Float32Array(60));
    const treeBuffer = buffer(tree);
    const raw = new ArrayBuffer(128);
    const u = new Uint32Array(raw);
    const f = new Float32Array(raw);
    u[24] = 1;
    u[25] = 1;
    u[28] = budget;
    f.set([100, 100, 100, 0.5], 16);
    const uniform = buffer(u, GPUBufferUsage.UNIFORM);
    const receiver = buffer(
      new Float32Array([0, 0, 0, depth < 0 ? 0 : 1, 0, 0, 1, Math.max(0, depth), 0, 0, 1, 0]),
    );
    const params = buffer(
      new Uint32Array([
        0,
        1,
        size,
        data.length / 60,
        8,
        8,
        8 * size,
        8 * size,
        0,
        0,
        +secondary,
        0,
      ]),
      GPUBufferUsage.UNIFORM,
    );
    const grid = buffer(buildPyramidGrid(size), GPUBufferUsage.UNIFORM);
    const p = pipelines[+use];
    if (!p) throw Error('Missing pipeline');
    const groups = [
      device.createBindGroup({
        layout: p.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: { buffer: uniform } },
          { binding: 7, resource: { buffer: output } },
        ],
      }),
      device.createBindGroup({
        layout: p.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patches } },
          { binding: 1, resource: { buffer: receiver } },
          { binding: 3, resource: { buffer: params } },
          { binding: 4, resource: { buffer: treeBuffer } },
          { binding: 5, resource: { buffer: grid } },
        ],
      }),
      device.createBindGroup({
        layout: p.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: world } }],
      }),
    ];
    const read = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const e = device.createCommandEncoder();
      const pass = e.beginComputePass();
      pass.setPipeline(p);
      groups.forEach((g, i) => pass.setBindGroup(i, g));
      pass.dispatchWorkgroups(kind === 'edge' ? 2 : 1);
      pass.end();
      e.copyBufferToBuffer(output, 0, read, 0, 32);
      device.queue.submit([e.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const got = Array.from(new Float32Array(read.getMappedRange()));
      let expected = [0.025, 0.03, 0.04].map((v) => v * Math.PI);
      if (kind === 'constant') {
        let s = 0;
        for (let k = 1; k <= Math.min(4, Math.max(0, budget - depth - 3)); k++) s += k * 0.1;
        expected = [0.3 + s, 0.5 + 2 * s, 2 + 3 * s].map((v) => v * Math.PI);
      }
      if (kind === 'back') expected = [0.7, 0.8, 0.9].map((v) => v * Math.PI);
      if (kind === 'nearest' || kind === 'edge') expected = [0, 5 * Math.PI, 0];
      if (kind === 'floor') expected = [2.025, 3.03, 4.04].map((v) => (v * Math.PI) / 2);
      if (kind === 'mirror' || kind === 'secondary')
        expected =
          kind === 'secondary' && secondary
            ? [0.025 * 0.5, 0.03 * 0.75, 0.04].map((v) => v * Math.PI)
            : [0, 0, 0];
      const eligible = depth >= 0 && budget > depth + 1;
      if (!eligible) expected = [0, 0, 0];
      let scalar = 0;
      if (eligible && use && budget > depth + 2)
        for (let k = 1; k <= Math.min(4, budget - depth - 2); k++) scalar += (k * 3) / Math.PI;
      for (let c = 0; c < 3; c++) {
        check(
          Math.abs((got[4 + c] ?? 0) - (expected[c] ?? 0)) < 2e-4,
          `Ray map ${kind}/${size}/${use}/${depth}/${budget}: ${got} vs ${expected}`,
        );
        check(
          Math.abs((got[c] ?? 0) - ((expected[c] ?? 0) + scalar * (c + 1))) < 2e-4,
          'Ray combined bank',
        );
      }
      check(got[3] === (depth < 0 ? 0 : depth + 1), 'Ray receiver marker');
      cases++;
    } finally {
      read.destroy();
      for (const b of owned.splice(from)) b.destroy();
    }
  };
  try {
    for (const size of [8, 16]) {
      for (const kind of [
        'miss',
        'back',
        'nearest',
        'edge',
        'floor',
        'near',
        'mirror',
        'secondary',
      ])
        await run(kind, size, false, 0, 8, true);
      for (const use of [false, true])
        for (const depth of [-1, 0, 2])
          for (const budget of [1, 3, 5, 8]) await run('constant', size, use, depth, budget);
    }
    check(!errors.length, errors.join('\n'));
    return { result: 'PASS', cases };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
