// Directed packet tests. Instrumentation is injected only into this test module.
import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import mapSource from './occlusion-map.wgsl?raw';
import { rasterGrid } from './raster-grid.js';
import rasterSource from './raster-map.wgsl?raw';
import { RasterPipelines } from './raster-pipelines.js';
import type { RasterTeam } from './raster-team.js';
import traceSource from './trace.wgsl?raw';

export async function checkPacketFixtures(loops: LoopMode = 'original', team: RasterTeam = 8) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('Packet fixtures require WebGPU');
  const device = await adapter.requestDevice();
  const failures: string[] = [];
  device.addEventListener('uncapturederror', (event) => failures.push(event.error.message));
  const owned: GPUBuffer[] = [];
  const buffer = (size: number, usage: GPUBufferUsageFlags) => {
    const result = device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST });
    owned.push(result);
    return result;
  };
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage = GPUBufferUsage.STORAGE,
  ) => {
    const result = buffer(data.byteLength, usage);
    device.queue.writeBuffer(result, 0, data);
    return result;
  };
  try {
    const layout = tracingLayout(device);
    const rangeLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } }],
    });
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout, rangeLayout] });
    const marker = 'storeRaster(pixel,frame,mask,candidates);';
    if (rasterSource.split(marker).length !== 3)
      throw Error('Packet instrumentation marker changed');
    // Single-hit and packet kernels both use this marker; scalar fixture retains raw source.
    const instrumented = rasterSource.replaceAll(
      marker,
      `${marker}
      mapResults[pixel].radiance.w=f32(packetCount | (fixtureNonleaf<<8u) | (fixturePartial<<16u));
      mapResults[pixel].bits.z=packetMode;`,
    );
    const measured = instrumented.replace(
      'packetRoots[packetCount]=vec2<u32>(item.x,membership);',
      `packetRoots[packetCount]=vec2<u32>(item.x,membership);
       fixtureNonleaf+=u32((node.leaf & 7u)==0u); fixturePartial+=u32(membership!=members);`,
    );
    if (measured === instrumented) throw Error('Frontier witness marker changed');
    const source = `var<workgroup> fixtureNonleaf:u32; var<workgroup> fixturePartial:u32;\n${traceSource}\n${mapSource}\n${measured}`;
    const pipelines = new RasterPipelines(device, pipelineLayout, loopSource(source, loops));
    const forced = new RasterPipelines(
      device,
      pipelineLayout,
      loopSource(source.replace('PACKET_CAPACITY: u32 = 64u', 'PACKET_CAPACITY: u32 = 1u'), loops),
    );
    const rows: {
      name: string;
      size: number;
      modes: number[];
      roots: number[];
      nonleaf: number[];
      partial: number[];
    }[] = [];
    const fixtures = [
      { name: 'same triangle', width: 2, height: 2, mode: 1 },
      { name: 'same integer ID threshold', width: 2, height: 2, mode: 1, threshold: true },
      {
        name: 'distinct integer ID threshold',
        width: 2,
        height: 2,
        mode: 3,
        threshold: true,
        distinct: true,
      },
      { name: 'deep member subtrees', width: 2, height: 2, mode: 1, deep: true },
      { name: 'distinct neighboring triangles', width: 2, height: 2, mode: 1, distinct: true },
      { name: 'mixed misses', width: 2, height: 2, mode: 1, misses: [1, 3] },
      { name: 'single hit', width: 2, height: 2, mode: 2, misses: [1, 2, 3] },
      { name: 'all misses', width: 2, height: 2, mode: 0, misses: [0, 1, 2, 3] },
      { name: 'large same-triangle floor', width: 2, height: 2, mode: 3, wide: true },
      { name: 'depth discontinuity', width: 2, height: 2, mode: 3, depth: true },
      { name: 'brute fallback', width: 2, height: 2, mode: 5, brute: true },
      { name: 'forced overflow', width: 2, height: 2, mode: 4, forced: true },
      { name: 'natural overflow', width: 2, height: 2, mode: 4, many: true },
      { name: 'odd edges and chunk tail', width: 37, height: 31, mode: 1 },
    ];
    for (const size of [4, 6, 8] as const) {
      await Promise.all([
        pipelines.ensure(size, false),
        pipelines.ensure(size, true, true, team),
        forced.ensure(size, true, true, team),
      ]);
      for (const fixture of fixtures) {
        const start = owned.length;
        const pixels = fixture.width * fixture.height;
        const count = fixture.deep ? 2048 : fixture.many ? 1024 : 32;
        const positions = new Float32Array(count * 12);
        const packed = new Float32Array(count * 36);
        // Small partial blocker repeated: bounds overlap all four light cones.
        for (let i = 0; i < count; i++) {
          const left = -4 + i * 0.004;
          const vertices = fixture.deep
            ? [left, -0.02, 0.2, left + 0.003, -0.02, 0.2, left, 0.02, 0.2]
            : [-0.3, -0.3, 2, 0.12, -0.3, 2, 0.12, 0.3, 2];
          for (let v = 0; v < 3; v++) {
            const p = [...vertices.slice(v * 3, v * 3 + 3), 1];
            positions.set(p, i * 12 + v * 4);
            packed.set(p, i * 36 + v * 12);
          }
        }
        const bvh = buildBvh(positions);
        const geometry = upload(packed);
        const nodes = upload(new Uint32Array(bvh.nodes));
        const indices = upload(bvh.indices);
        const hitData = new Float32Array(pixels * 16);
        const hitIds = new Uint32Array(hitData.buffer);
        for (let pixel = 0; pixel < pixels; pixel++) {
          const x = (pixel % fixture.width) * (fixture.threshold ? 1.2 : fixture.deep ? 0.1 : 0.01);
          const y = Math.floor(pixel / fixture.width) * (fixture.threshold ? 1.2 : 0.01);
          const position = fixture.wide
            ? [x * 200, y * 200, 0]
            : [x, y, fixture.depth && pixel > 1 ? -4 : 0];
          hitData.set(
            [
              ...position,
              fixture.misses?.includes(pixel) ? 0 : 1,
              0,
              0,
              1,
              1,
              0,
              0,
              1,
              0,
              1,
              1,
              1,
              0,
            ],
            pixel * 16,
          );
          // Integer metadata survives beyond f32 exact-integer range.
          hitIds[pixel * 16 + 11] = fixture.distinct
            ? 0x1000000 + (fixture.threshold ? pixel % 2 : pixel)
            : 0x1000001;
        }
        const hits = upload(hitData);
        const results = buffer(pixels * 32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
        const sums = buffer(pixels * 16, GPUBufferUsage.STORAGE);
        const data = new ArrayBuffer(128);
        const floats = new Float32Array(data);
        const integers = new Uint32Array(data);
        floats.set([0, 0, 5, 1], 16);
        floats.set([5, 5, 5, 0], 20);
        integers.set(
          [fixture.width, fixture.height, count, 0, 1, 1, 17, fixture.brute ? 2 : 3],
          24,
        );
        const uniform = upload(integers, GPUBufferUsage.UNIFORM);
        const group = traceGroups(
          device,
          layout,
          { geometry, nodes, indices, hits, maps: results, sums, uniform },
          128,
          1,
        )[0];
        if (!group) throw Error('Missing fixture bindings');
        const range = buffer(16, GPUBufferUsage.UNIFORM);
        const rangeGroup = device.createBindGroup({
          layout: rangeLayout,
          entries: [{ binding: 0, resource: { buffer: range } }],
        });
        const readback = buffer(pixels * 32, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
        const run = async (packets: boolean) => {
          const units = packets
            ? Math.ceil(fixture.width / 2) * Math.ceil(fixture.height / 2)
            : pixels;
          const active = fixture.forced ? forced : pipelines;
          for (let first = 0; first < units; first += 256) {
            const amount = Math.min(256, units - first);
            device.queue.writeBuffer(range, 0, new Uint32Array([first, amount, 0, 0]));
            const encoder = device.createCommandEncoder();
            const pass = encoder.beginComputePass();
            pass.setPipeline(
              packets ? active.get(size, true, true, team) : pipelines.get(size, false),
            );
            pass.setBindGroup(0, group);
            pass.setBindGroup(1, rangeGroup);
            pass.dispatchWorkgroups(packets ? amount : Math.ceil(amount / 64));
            pass.end();
            device.queue.submit([encoder.finish()]);
          }
          const encoder = device.createCommandEncoder();
          encoder.copyBufferToBuffer(results, 0, readback, 0, pixels * 32);
          device.queue.submit([encoder.finish()]);
          await readback.mapAsync(GPUMapMode.READ);
          try {
            return readback.getMappedRange().slice(0);
          } finally {
            readback.unmap();
          }
        };
        const reference = await run(false);
        const actual = await run(true);
        const refFloats = new Float32Array(reference);
        const resultFloats = new Float32Array(actual);
        const refBits = new Uint32Array(reference);
        const bits = new Uint32Array(actual);
        const modes = new Set<number>();
        const roots = new Set<number>();
        const nonleaf = new Set<number>();
        const partial = new Set<number>();
        for (let pixel = 0; pixel < pixels; pixel++) {
          for (const lane of [0, 1, 2, 4, 5]) {
            if (refBits[pixel * 8 + lane] !== bits[pixel * 8 + lane])
              throw Error(`${fixture.name}/${size}/${pixel}/${lane}: packet differs`);
          }
          if (hitData[pixel * 16 + 3] === 0) continue;
          modes.add(bits[pixel * 8 + 6] as number);
          const witness = resultFloats[pixel * 8 + 3] as number;
          roots.add(witness & 255);
          nonleaf.add((witness >>> 8) & 255);
          partial.add(witness >>> 16);
          if (!Number.isFinite(refFloats[pixel * 8] as number)) throw Error('Nonfinite reference');
        }
        if (fixture.name === 'odd edges and chunk tail') {
          if (!modes.has(1) || !modes.has(2)) throw Error('Missing odd-edge/single-hit witness');
        } else if (fixture.name === 'all misses') {
          if (modes.size !== 0) throw Error('Miss metadata retained');
        } else if (modes.size !== 1 || !modes.has(fixture.mode)) {
          throw Error(`${fixture.name}/${size}: expected mode ${fixture.mode}, got ${[...modes]}`);
        }
        if (fixture.mode === 1 && ![...roots].some((value) => value > 1))
          throw Error('No actual shared frontier');
        if (fixture.deep && (![...nonleaf].some((n) => n > 0) || ![...partial].some((n) => n > 0)))
          throw Error('Missing non-leaf frontier or different member masks witness');
        rows.push({
          name: fixture.name,
          size,
          modes: [...modes],
          roots: [...roots],
          nonleaf: [...nonleaf],
          partial: [...partial],
        });
        for (const resource of owned.splice(start)) resource.destroy();
      }
    }
    if (rasterGrid(8).count !== 52) throw Error('Changed disk');
    if (failures.length) throw Error(failures.join('\n'));
    return rows;
  } finally {
    for (const resource of owned) resource.destroy();
    device.destroy();
  }
}
