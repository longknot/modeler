import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildDepthPhotonCache } from './mesh-photon-data.js';
import bake from './photon-bake.wgsl?raw';
import cache from './photon-cache.wgsl?raw';
import { photonSource } from './photon-source.js';
import { checkTendrilsBallFixtures } from './tendrils-ball-fixtures.js';
import trace from './trace.wgsl?raw';
/** A staircase of finite45-degree mirrors gives exact, directed1..5-reflection paths. */
export async function checkMeshPhotonFixtures(loops: LoopMode = 'original') {
  const preserved = await checkTendrilsBallFixtures(loops, {
    unified: true,
    mesh: true,
    scenarios: ['second-diffuse', 'prefix-emitter', 'budget', 'zero'],
  });
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const check = (v: boolean, m: string) => {
    if (!v) throw Error(m);
  };
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(b);
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const base = tracingLayout(device);
  const empty = device.createBindGroupLayout({ entries: [] });
  const emptyGroup = device.createBindGroup({ layout: empty, entries: [] });
  const write = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
  });
  const readLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });
  const data = new ArrayBuffer(128);
  const f = new Float32Array(data);
  const u = new Uint32Array(data);
  const uniform = upload(u, GPUBufferUsage.UNIFORM);
  const output = upload(new Float32Array(16), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
  const read = device.createBuffer({
    size: 80,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  owned.push(read);
  const points = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
    [2, 2],
    [2, 3],
  ];
  const geometry = (mirrors: number, cameraPrefix = false, receiver = true) => {
    const packed: number[] = [];
    const positions: number[] = [];
    const triangle = (p: readonly number[], tag: number, color: readonly number[]) => {
      const t = 0.1 / Math.sqrt(2);
      for (const [dt, z] of [
        [-t, -0.1],
        [t, -0.1],
        [0, 0.2],
      ]) {
        const point = [(p[0] ?? 0) + (dt ?? 0), (p[1] ?? 0) + (dt ?? 0), z ?? 0];
        positions.push(...point, 1);
        packed.push(...point, 1, 0, 0, 0, tag, ...color, 0);
      }
    };
    for (let i = 0; i < mirrors; i++) triangle(points[i] ?? [], 1, [0.5, 0.6, 0.7]);
    if (receiver) triangle(points[mirrors] ?? [], 0, [1, 1, 1]);
    else triangle([-1, 0], 0, [0.4, 0.6, 0.8]);
    if (cameraPrefix) triangle([-1, -1], 1, [0.5, 0.6, 0.7]);
    return { packed: new Float32Array(packed), positions: new Float32Array(positions) };
  };
  const bind = (scene: ReturnType<typeof geometry>, maps?: GPUBuffer) => {
    const bvh = buildBvh(scene.positions);
    const dummy = () => upload(new Float32Array(16), GPUBufferUsage.STORAGE);
    return traceGroups(
      device,
      base,
      {
        geometry: upload(scene.packed, GPUBufferUsage.STORAGE),
        uniform,
        sums: output,
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        hits: dummy(),
        maps: maps ?? dummy(),
      },
      128,
      1,
    )[0] as GPUBindGroup;
  };
  const run = async (
    pipeline: GPUComputePipeline,
    group: GPUBindGroup,
    extra: GPUBindGroup,
    source = output,
    bytes = 16,
    offset = 0,
  ) => {
    device.queue.writeBuffer(uniform, 0, u);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, emptyGroup);
    pass.setBindGroup(2, extra);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(source, offset, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange()).slice(0, bytes / 4);
    read.unmap();
    check(!errors.length, errors.join('\n'));
    return values;
  };
  try {
    const bakeCode = bake
      .replace('sqrt(random(index,0u,11u,3u))', 'sqrt(4.0/9.0)')
      .replace('let v=random(index,0u,11u,4u);', 'let v=0.5;');
    const module = device.createShaderModule({
      code: loopSource(
        `${trace}\n${bakeCode}
@compute @workgroup_size(1) fn selection(){accumulation[0]=vec4<f32>(f32(choosePhotonTarget(state.inverseViewProjection[0].x,u32(photonBake[0].y))),0,0,1);}`,
        loops,
      ),
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [base, empty, write] });
    const baking = await device.createComputePipelineAsync({
      layout,
      compute: { module, entryPoint: 'bakePhotons', constants: { MESH_PHOTONS: 1 } },
    });
    const selecting = await device.createComputePipelineAsync({
      layout,
      compute: { module, entryPoint: 'selection', constants: { MESH_PHOTONS: 1 } },
    });
    const energy = [];
    for (let n = 1; n <= 5; n++) {
      const scene = geometry(n);
      f.fill(0);
      f.set([-1, 0, 0, 0], 16);
      f.set([2, 3, 4], 20);
      u.set([1, 1, scene.packed.length / 36, 0], 24);
      u.set([1, 1, 17, 3], 28);
      const table = new Float32Array(20);
      table.set([1, 1, 0, 1, 0, 1, 1, 0]);
      const buffer = upload(table, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const extra = device.createBindGroup({
        layout: write,
        entries: [{ binding: 0, resource: { buffer } }],
      });
      const values = await run(baking, bind(scene), extra, buffer, 48, 32);
      if (n === 5) check(values[7] === 0, 'Fifth mirror deposited despite depth limit');
      else {
        check(
          values[3] === n && values[7] === 1,
          `Wrong deposit depth${n}: ${values[3]}/${values[7]}`,
        );
        for (let c = 0; c < 3; c++) {
          const expected =
            ((([2, 3, 4][c] ?? 0) * 0.03) / Math.sqrt(2)) * ([0.5, 0.6, 0.7][c] ?? 0) ** n;
          check(
            Math.abs((values[8 + c] ?? 0) - expected) < 0.00001,
            `Depth${n} flux${c}: ${values[8 + c]} vs ${expected}`,
          );
        }
      }
      energy.push({ depth: n, valid: values[7], flux: Array.from(values.slice(8, 11)) });
    }
    const selection = [];
    const count = 1024;
    const table = new Float32Array((1 + count) * 4);
    table[1] = count;
    for (let i = 0; i < count; i++) table.set([i, 1 / count, (i + 1) / count, 0], 4 + i * 4);
    const extra = device.createBindGroup({
      layout: write,
      entries: [{ binding: 0, resource: { buffer: upload(table, GPUBufferUsage.STORAGE) } }],
    });
    const group = bind(geometry(1));
    for (const x of [0, 1 / 2048, 1 / 1024, 0.5, 1023 / 1024, 1]) {
      f[0] = x;
      const result = await run(selecting, group, extra);
      const expected = Math.min(count - 1, Math.floor(x * count));
      check(result[0] === expected, `Binary selection ${x}: ${result[0]} vs ${expected}`);
      selection.push({ x, index: result[0] });
    }
    const transport = photonSource(trace).replace(
      'let scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));',
      'let scatter=directedScatter(surface,direction);',
    );
    const shading = device.createShaderModule({
      code: loopSource(
        `${transport}\n${prefix}\n${cache}
fn directedScatter(s:Surface,d:vec3<f32>)->Scatter{if(s.material==1u){return sampleSurface(s,d,0.5,0.5);}return Scatter(normalize(-s.position),s.albedo,1.0,0u);}
@compute @workgroup_size(1) fn shade(){let ray=CameraRay(state.inverseViewProjection[2].xyz,state.inverseViewProjection[3].xyz,10000.0);let receiver=firstDiffuse(ray);accumulation[0]=vec4<f32>(trace(ray.origin,ray.direction,ray.limit,0u),1);accumulation[1]=vec4<f32>(receiver.surface.position,f32(receiver.found));}
`,
        loops,
      ),
    });
    const pipelines = await Promise.all(
      [false, true].flatMap((photons) =>
        [false, true].map(async (isolated) =>
          device.createComputePipelineAsync({
            layout: device.createPipelineLayout({ bindGroupLayouts: [base, empty, readLayout] }),
            compute: {
              module: shading,
              entryPoint: 'shade',
              constants: {
                MESH_PHOTONS: 1,
                UNIFIED_MIRRORS: 1,
                USE_PHOTONS: Number(photons),
                CAUSTICS_ONLY: Number(isolated),
                INDEXED_GATHER: 1,
              },
            },
          }),
        ),
      ),
    );
    const slots = new Float32Array(48);
    for (let d = 1; d <= 4; d++)
      slots.set([-1, 0, 0, d, Math.SQRT1_2, -Math.SQRT1_2, 0, 1, d, d * 2, d * 3, 0], (d - 1) * 12);
    const bank = buildDepthPhotonCache(slots, 0.2, 4, true);
    const bankGroup = device.createBindGroup({
      layout: readLayout,
      entries: [{ binding: 0, resource: { buffer: upload(bank.data, GPUBufferUsage.STORAGE) } }],
    });
    const classes = [];
    for (const hasPrefix of [false, true])
      for (const budget of [3, 8])
        for (const n of [1, 2, 3, 4, 5]) {
          const scene = geometry(n, hasPrefix, false);
          const group = bind(scene);
          f.fill(0);
          f.set(hasPrefix ? [-1.5, -1, 0] : [-1, -0.5, 0], 8);
          f.set(hasPrefix ? [1, 0, 0] : [0, 1, 0], 12);
          f.set([...(points[n] ?? []), 0, 0.05], 16);
          f.set([2, 3, 4], 20);
          u.set([1, 1, scene.packed.length / 36, 0], 24);
          u.set([budget, 1, 17, 3], 28);
          const values = [];
          for (const pipeline of pipelines)
            values.push(await run(pipeline, group, bankGroup, output, 32));
          const maximum = Math.max(0, Math.min(4, budget - Number(hasPrefix) - 2));
          const point = values[3];
          const kernel =
            1 - Math.hypot((point?.[4] ?? 0) + 1, point?.[5] ?? 0, point?.[6] ?? 0) / 0.2;
          const sum = ((maximum * (maximum + 1)) / 2) * kernel;
          for (let c = 0; c < 3; c++) {
            const expected =
              (3 / (Math.PI ** 2 * 0.04)) *
              sum *
              (c + 1) *
              ([0.4, 0.6, 0.8][c] ?? 0) *
              (hasPrefix ? ([0.5, 0.6, 0.7][c] ?? 0) : 1);
            check(
              Math.abs((values[3]?.[c] ?? 0) - expected) < 0.005,
              `Budget/prefix gather ${hasPrefix}/${budget}/${n}: ${values[3]?.[c]} vs ${expected}`,
            );
            check(
              Math.abs(
                (values[2]?.[c] ?? 0) -
                  (values[3]?.[c] ?? 0) -
                  ((values[0]?.[c] ?? 0) - (values[1]?.[c] ?? 0)),
              ) < 0.005,
              'Class decomposition changed another path',
            );
          }
          const eligible = n <= 4 && n <= maximum;
          check(
            eligible ? (values[1]?.[0] ?? 0) > 0 : values[1]?.[0] === 0,
            'Wrong stochastic mirror-chain classification',
          );
          classes.push({
            hasPrefix,
            budget,
            depth: n,
            isolated: values[1]?.[0],
            cached: values[3]?.[0],
          });
        }
    return { result: 'PASS', energy, selection, classes, preserved };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
