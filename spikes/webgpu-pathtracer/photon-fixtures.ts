import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import cache from './photon-cache.wgsl?raw';
import { buildPhotonCache, indexPhotonCells } from './photon-data.js';
import { PhotonCaustics } from './photons.js';
import trace from './trace.wgsl?raw';

export async function checkPhotonFixtures(loops: LoopMode = 'original', indexed = false) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const base = tracingLayout(device);
  const empty = device.createBindGroupLayout({ entries: [] });
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  const check = (v: boolean, m: string) => {
    if (!v) throw Error(m);
  };
  const photons = new PhotonCaustics(device, base, empty, loops);
  try {
    const energy = [];
    for (const scenario of [
      'single',
      'area-emitter',
      'tiny-emitter',
      'blocked',
      'overlapping',
    ] as const) {
      const packed: number[] = [];
      const positions: number[] = [];
      for (let i = 0; i < (scenario === 'overlapping' ? 2 : 1); i++) {
        packed.push(0, 0, 0, 1, 0, 0, 0, 3, 0.5, 0.6, 0.7, 0, ...new Array<number>(24).fill(0));
        positions.push(-1, -1, -1, 1, 1, 1, 1, 1, 0, 0, 0, 1);
      }
      const quad = (a: number[], b: number[], c: number[], d: number[]) => {
        for (const point of [a, b, c, a, c, d]) {
          positions.push(...point, 1);
          packed.push(...point, 1, 0, 0, 0, 0, 1, 1, 1, 0);
        }
      };
      for (let axis = 0; axis < 3; axis++)
        for (const side of [-10, 10]) {
          const vertex = (u: number, v: number) => {
            const p = [0, 0, 0];
            p[axis] = side;
            p[(axis + 1) % 3] = u;
            p[(axis + 2) % 3] = v;
            return p;
          };
          quad(vertex(-10, -10), vertex(10, -10), vertex(10, 10), vertex(-10, 10));
        }
      if (scenario === 'blocked') quad([-4, -4, 2], [4, -4, 2], [4, 4, 2], [-4, 4, 2]);
      const geometry = new Float32Array(packed);
      const bvh = buildBvh(new Float32Array(positions));
      const uniforms = new ArrayBuffer(128);
      const f = new Float32Array(uniforms);
      const u = new Uint32Array(uniforms);
      f.set(
        [0, 0, 4, scenario === 'area-emitter' ? 0.5 : scenario === 'tiny-emitter' ? 1e-8 : 0],
        16,
      );
      f.set([2, 3, 4], 20);
      u.set([1, 1, positions.length / 12, 0], 24);
      u.set([3, 1, 17, 3], 28);
      const resources = {
        geometry: upload(geometry, GPUBufferUsage.STORAGE),
        uniform: upload(u, GPUBufferUsage.UNIFORM),
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        sums: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
        hits: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
        maps: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
      };
      photons.setGeometry(geometry);
      await photons.prepare(
        'photons',
        4096,
        0.2,
        false,
        false,
        resources,
        new Uint8Array(uniforms),
        false,
        () => true,
      );
      const result = await photons.readCache();
      const offset = (result[4] ?? 0) * 4;
      const flux = [0, 0, 0];
      for (let i = offset; i < result.length; i += 12)
        for (let channel = 0; channel < 3; channel++)
          flux[channel] = (flux[channel] ?? 0) + (result[i + 8 + channel] ?? 0);
      const omega = 2 * Math.PI * (1 - Math.sqrt(1 - 1 / 16));
      const expected =
        scenario === 'blocked' ? [0, 0, 0] : [2 * 0.5 * omega, 3 * 0.6 * omega, 4 * 0.7 * omega];
      expected.forEach((v, i) =>
        check(
          Math.abs((flux[i] ?? 0) - v) < (scenario === 'area-emitter' ? 0.03 : 0.004),
          `${scenario} flux ${i}: ${flux[i]} vs ${v}`,
        ),
      );
      check(!errors.length, errors.join('\n'));
      energy.push({ scenario, flux, deposits: result[3] });
    }
    // Single-bucket cache forces all27 queries to collide. Only matching cells contribute.
    const deposits = [
      [0, 0, 0, 0, 0, 1, 0, 1, 1, 2, 3, 0],
      [0.1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, -1, 0, 1, 100, 100, 100, 0],
      [0, 0.05, 0, 0, 0, 1, 0, 1, 100, 100, 100, 0],
      [0.3, 0, 0, 0, 0, 1, 0, 1, 100, 100, 100, 0],
    ];
    const data = new Float32Array((3 + deposits.length * 3) * 4);
    data.set([0.2, 0.2, 1, deposits.length, 3, 100, 5, 0, 0, deposits.length, 0, 0]);
    deposits.forEach((d, i) => {
      d[3] = Math.floor(Math.fround((d[0] ?? 0) * 5));
      d[7] = Math.floor(Math.fround((d[1] ?? 0) * 5));
      d[11] = Math.floor(Math.fround((d[2] ?? 0) * 5));
      data.set(d, 12 + i * 12);
    });
    const module = device.createShaderModule({
      code: loopSource(
        `${trace}\n${prefix}\n${cache}
@group(1) @binding(0) var<storage,read_write> witness:array<vec4<f32>>;
@compute @workgroup_size(1) fn gatherFixture(){
 let surface=Surface(state.inverseViewProjection[0].xyz,vec3<f32>(0,1,0),vec3<f32>(0,1,0),vec3<f32>(1),true,0u);
 witness[0]=vec4<f32>(photonIrradiance(surface),1);
}`,
        loops,
      ),
    });
    const outputs = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const caches = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [base, outputs, caches] }),
      compute: {
        module,
        entryPoint: 'gatherFixture',
        constants: { INDEXED_GATHER: Number(indexed) },
      },
    });
    const dummy = () => upload(new Float32Array(36), GPUBufferUsage.STORAGE);
    const resources = {
      geometry: dummy(),
      uniform: upload(new Uint32Array(32), GPUBufferUsage.UNIFORM),
      nodes: dummy(),
      indices: dummy(),
      sums: dummy(),
      hits: dummy(),
      maps: dummy(),
    };
    const group = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
    const output = upload(new Float32Array(4), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const destination = device.createBindGroup({
      layout: outputs,
      entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const cached = device.createBindGroup({
      layout: caches,
      entries: [
        {
          binding: 0,
          resource: {
            buffer: upload(indexed ? indexPhotonCells(data) : data, GPUBufferUsage.STORAGE),
          },
        },
      ],
    });
    const read = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    owned.push(read);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, destination);
    pass.setBindGroup(2, cached);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, 16);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const actual = new Float32Array(read.getMappedRange()).slice();
    read.unmap();
    [1.5, 2.5, 3.5].forEach((v, i) =>
      check(
        Math.abs((actual[i] ?? 0) - (v * 3) / (Math.PI * 0.04)) < 0.001,
        `gather ${i}: ${actual[i]}`,
      ),
    );
    const boundaries = [];
    for (const x of [1.4, -1.4]) {
      const records = new Float32Array([x, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0]);
      const built = buildPhotonCache(records, 0.2, 1);
      const boundary = device.createBindGroup({
        layout: caches,
        entries: [
          {
            binding: 0,
            resource: {
              buffer: upload(
                indexed ? indexPhotonCells(built.data) : built.data,
                GPUBufferUsage.STORAGE,
              ),
            },
          },
        ],
      });
      device.queue.writeBuffer(resources.uniform, 0, new Float32Array([x, 0, 0, 0]));
      const command = device.createCommandEncoder();
      const compute = command.beginComputePass();
      compute.setPipeline(pipeline);
      compute.setBindGroup(0, group);
      compute.setBindGroup(1, destination);
      compute.setBindGroup(2, boundary);
      compute.dispatchWorkgroups(1);
      compute.end();
      command.copyBufferToBuffer(output, 0, read, 0, 16);
      device.queue.submit([command.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const value = new Float32Array(read.getMappedRange()).slice();
      read.unmap();
      check(
        Math.abs((value[0] ?? 0) - 3 / (Math.PI * 0.04)) < 0.001,
        `Boundary photon lost at ${x}: ${value[0]}`,
      );
      boundaries.push({ x, value: value[0] });
    }
    check(!errors.length, errors.join('\n'));
    return { result: 'PASS', energy, gather: Array.from(actual), boundaries };
  } finally {
    photons.dispose();
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
