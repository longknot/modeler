// Directed probes execute the actual transport functions, rather than a second shader implementation.
import type { GeometryBuffers } from '../../src/geometry/types.js';
import { packRayScene } from './ball-geometry.js';
import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { appendMirrorPanels, packTriangles } from './mirror-geometry.js';
import { prepareStudio } from './scenes.js';
import source from './trace.wgsl?raw';

export async function checkBallFixtures(loops: LoopMode = 'original') {
  const input: GeometryBuffers = {
    positions: new Float32Array([
      0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, -10, -10, -2, 1, 10, -10, -2, 1, 0, 10, -2, 1,
    ]),
    normals: new Float32Array(18),
    colors: new Float32Array(24).fill(0.8),
    weights: new Float32Array(24),
    bones: new Uint16Array(6),
    primitives: [
      {
        kind: 'ball',
        center: [0, 0, 0],
        radius: 1,
        color: [0.9, 0.8, 0.7, 0],
        weight: [0, 0, 0, 0],
        bone: 0,
        firstTriangle: 0,
        triangleCount: 1,
      },
    ],
  };
  const check = (condition: boolean, message: string) => {
    if (!condition) throw Error(message);
  };
  const scene = packRayScene(input, Number.POSITIVE_INFINITY, true);
  check(
    scene.packed.length === 72 && scene.balls === 1 && scene.meshTriangles === 1,
    'Fallback duplicated or mesh omitted',
  );
  check(scene.positions[0] === -1 && scene.positions[4] === 1, 'Analytic bounds missing');
  const { primitives: _primitives, ...plain } = input;
  check(
    packRayScene(plain).packed.every((v, i) => Object.is(v, packTriangles(plain)[i])),
    'Old packing changed',
  );
  check(appendMirrorPanels(input).buffers.primitives === input.primitives, 'Panels lost BALL');
  const studio = prepareStudio(input, true);
  check(
    studio.buffers.primitives?.[0]?.radius === studio.scale &&
      studio.buffers.primitives[0].center.every((v, i) => v === studio.offset[i]),
    'Studio lost BALL transform',
  );
  let rejected = false;
  try {
    packRayScene({
      ...input,
      primitives: (input.primitives ?? []).map((p) => ({ ...p, bone: 1 })),
    });
  } catch {
    rejected = true;
  }
  check(rejected, 'Nonstatic primitive accepted');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('BALL fixtures require WebGPU');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(buffer);
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  try {
    const module = device.createShaderModule({
      code: loopSource(
        `${source}
@group(1) @binding(0) var<storage,read_write> probe:array<vec4<f32>>;
@compute @workgroup_size(1) fn checkBall() {
 let origin=state.inverseViewProjection[0].xyz; let direction=state.inverseViewProjection[1].xyz;
 let limit=state.inverseViewProjection[0].w;
 let hit=closest(origin,direction,limit);
 probe[0]=vec4<f32>(hit.distance,f32(hit.triangle),f32(occluded(origin,direction,limit)),0);
 if (hit.triangle==0xffffffffu) { return; }
 let surface=surfaceAt(hit,origin,direction);
 let scatter=sampleSurface(surface,normalize(direction),0.2,0.6);
 probe[0].w=f32(surface.material);
 probe[1]=vec4<f32>(surface.normal, f32(surface.frontFacing));
 probe[2]=vec4<f32>(surface.geometricNormal,0);
 probe[3]=vec4<f32>(scatter.direction,f32(scatter.event));
}`,
        loops,
      ),
    });
    const bad = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
    check(!bad.length, bad.map((m) => m.message).join('\n'));
    const base = tracingLayout(device);
    const outputs = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [base, outputs] }),
      compute: { module, entryPoint: 'checkBall' },
    });
    const bvh = buildBvh(scene.positions, 'sah');
    const data = new ArrayBuffer(128);
    const floats = new Float32Array(data);
    const ints = new Uint32Array(data);
    ints.set([1, 1, 2, 0], 24);
    ints.set([3, 1, 0, 3], 28);
    const uniform = upload(ints, GPUBufferUsage.UNIFORM);
    const dummy = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
    const result = upload(new Float32Array(16), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const read = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    owned.push(read);
    const geometry = upload(scene.packed, GPUBufferUsage.STORAGE);
    const groups = traceGroups(
      device,
      base,
      {
        geometry,
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        uniform,
        sums: dummy,
        hits: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
        maps: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
      },
      128,
      1,
    );
    const output = device.createBindGroup({
      layout: outputs,
      entries: [{ binding: 0, resource: { buffer: result } }],
    });
    const cases = [
      {
        name: 'outside',
        origin: [0, 0, 3],
        direction: [0, 0, -1],
        distance: 2,
        slot: 0,
        normal: [0, 0, 1],
      },
      {
        name: 'inside',
        origin: [0, 0, 0],
        direction: [0, 0, 1],
        distance: 1,
        slot: 0,
        normal: [0, 0, -1],
      },
      {
        name: 'tangent',
        origin: [1, 0, 3],
        direction: [0, 0, -1],
        distance: 3,
        slot: 0,
        normal: [-1, 0, 0],
      },
      {
        name: 'nonunit',
        origin: [0, 0, 3],
        direction: [0, 0, -2],
        distance: 1,
        slot: 0,
        normal: [0, 0, 1],
      },
      {
        name: 'far',
        origin: [0, 0, 10000],
        direction: [0, 0, -1],
        distance: 9999,
        slot: 0,
        normal: [0, 0, 1],
      },
      {
        name: 'surface inward',
        origin: [0, 0, 1],
        direction: [0, 0, -1],
        distance: 2,
        slot: 0,
        normal: [0, 0, 1],
      },
      {
        name: 'surface outward',
        origin: [0, 0, 1],
        direction: [0, 0, 1],
        distance: 100000,
        slot: -1,
      },
      {
        name: 'strict upper bound',
        origin: [0, 0, 3],
        direction: [0, 0, -1],
        distance: 2,
        limit: 2,
        slot: -1,
      },
      {
        name: 'triangle before ball',
        origin: [0, 0, -3],
        direction: [0, 0, 1],
        distance: 1,
        slot: 1,
        normal: [0, 0, -1],
      },
      {
        name: 'ball before triangle',
        origin: [0, 0, 3],
        direction: [0, 0, -1],
        distance: 2,
        slot: 0,
        normal: [0, 0, 1],
      },
      { name: 'triangle shadows', origin: [2, 0, 3], direction: [0, 0, -1], distance: 5, slot: 1 },
      {
        name: 'triangle beyond light',
        origin: [2, 0, 3],
        direction: [0, 0, -1],
        distance: 4,
        limit: 4,
        slot: -1,
      },
      {
        name: 'ball shadows',
        origin: [0, 0, 3],
        direction: [0, 0, -1],
        distance: 2,
        limit: 3,
        slot: 0,
      },
      {
        name: 'equal-distance tie',
        origin: [0, 0, -3],
        direction: [0, 0, 1],
        distance: 2,
        slot: 0,
        tie: true,
      },
      {
        name: 'smooth reflection',
        origin: [0.6, 0, 3],
        direction: [0, 0, -1],
        distance: 2.2,
        slot: 0,
        normal: [0.6, 0, 0.8],
        reflection: [0.96, 0, 0.28],
      },
    ];
    const witnesses = [];
    for (const traversal of [3, 2])
      for (const item of cases) {
        const plane = scene.packed.slice(36);
        if (item.tie) for (const offset of [2, 14, 26]) plane[offset] = -1;
        device.queue.writeBuffer(geometry, 144, plane);
        floats.set([...item.origin, item.limit ?? 100000], 0);
        floats.set(item.direction, 4);
        ints[31] = traversal;
        device.queue.writeBuffer(uniform, 0, data);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, groups[0] as GPUBindGroup);
        pass.setBindGroup(1, output);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(result, 0, read, 0, 64);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const actual = new Float32Array(read.getMappedRange()).slice();
        read.unmap();
        const near = (v: number | undefined, expected: number, message: string) =>
          check(
            v !== undefined && Number.isFinite(v) && Math.abs(v - expected) < 0.003,
            `${item.name}: ${message}: ${v} vs ${expected}`,
          );
        check(!errors.length, errors.join('\n'));
        near(actual[0], item.distance, 'distance');
        check(
          item.slot === -1 ? actual[1] === Math.fround(0xffffffff) : actual[1] === item.slot,
          `${item.name}: primitive`,
        );
        near(actual[2], Number(item.slot !== -1), 'occlusion');
        if (item.slot === 0) {
          near(actual[3], 1, 'mirror material');
          near(actual[15], 1, 'delta event');
        }
        item.normal?.forEach((v, i) => near(actual[4 + i], v, 'normal'));
        item.reflection?.forEach((v, i) => near(actual[12 + i], v, 'reflection'));
        witnesses.push({ name: item.name, traversal, distance: actual[0] });
      }
    await device.queue.onSubmittedWorkDone();
    check(!errors.length, errors.join('\n'));
    return { result: 'PASS', witnesses };
  } finally {
    for (const buffer of owned) buffer.destroy();
    device.destroy();
  }
}
