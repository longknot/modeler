import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildNormalMapData } from './normal-map-data.js';
import { normalMapSource } from './normal-map-source.js';
import shader from './normal-map.wgsl?raw';
import { NormalMaps } from './normal-maps.js';
import { packNormalCache } from './normal-storage.js';
import trace from './trace.wgsl?raw';

export async function checkNormalMapFixtures(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const check = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  const near = (a: number, b: number, message: string) =>
    check(Math.abs(a - b) < 2e-5 * Math.max(1, Math.abs(b)), `${message}: ${a} vs ${b}`);
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    owned.push(buffer);
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const read = async (buffer: GPUBuffer, bytes: number) => {
    const copy = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    try {
      const encoder = device.createCommandEncoder();
      encoder.copyBufferToBuffer(buffer, 0, copy, 0, bytes);
      device.queue.submit([encoder.finish()]);
      await copy.mapAsync(GPUMapMode.READ);
      const result = new Float32Array(copy.getMappedRange().slice(0));
      copy.unmap();
      return result;
    } finally {
      copy.destroy();
    }
  };
  try {
    const forcedTrace = trace.replace(
      'let scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));',
      'let scatter=Scatter(vec3<f32>(0,0,-1),surface.albedo,1.0,state.size.w);',
    );
    check(forcedTrace !== trace, 'Fixture scatter hook changed');
    const code = `${normalMapSource(forcedTrace, shader)}
@group(1) @binding(0) var<storage,read_write> normalTest:array<vec4<f32>>;
@compute @workgroup_size(1) fn normalProbe() {
 normalTest[2]=normalMapRadiance(bitcast<u32>(normalTest[0].w),normalTest[0].xyz,normalTest[1].xyz);
}
@compute @workgroup_size(1) fn materialProbe() {
 let triangle=bitcast<u32>(normalTest[0].w);
 let surface=surfaceAt(Hit(0.0,triangle,vec2<f32>(.25,.25)),vec3<f32>(.05,.05,normalTest[1].w),normalTest[1].xyz);
 normalTest[2]=normalMapAtSurface(triangle,surface,normalTest[0].xyz,normalTest[1].xyz,0u,state.size.w,1u);
}
@compute @workgroup_size(1) fn transportProbe() {
 normalTest[2]=vec4<f32>(trace(vec3<f32>(.05,.05,.5),vec3<f32>(0,0,1),1000.0,0u),1);
}`;
    const module = device.createShaderModule({ code: loopSource(code, loops) });
    const messages = await module.getCompilationInfo();
    check(
      !messages.messages.some((m) => m.type === 'error'),
      messages.messages.map((m) => m.message).join('\n'),
    );
    const base = tracingLayout(device);
    const testLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const empty = device.createBindGroupLayout({ entries: [] });
    const owner = new NormalMaps(device, base, loops, empty);
    try {
      const layout = device.createPipelineLayout({
        bindGroupLayouts: [base, testLayout, owner.layout],
      });
      const pipeline = await device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint: 'normalProbe' },
      });
      const transport = await device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint: 'transportProbe' },
      });
      const materialPipeline = await device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint: 'materialProbe' },
      });
      const shade = await device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint: 'shadeNormalSources' },
      });
      const reduce = await device.createComputePipelineAsync({
        layout,
        compute: { module, entryPoint: 'reduceNormalCells' },
      });
      const positions = new Float32Array([
        0, 0, 0, 1, 0.2, 0, 0, 1, 0, 0.2, 0, 1, 0.2, 0, 0, 1, 0.2, 0.2, 0, 1, 0, 0.2, 0, 1,
      ]);
      const packed = new Float32Array(72);
      for (let i = 0; i < 6; i++)
        packed.set([...positions.slice(i * 4, i * 4 + 4), 0, 0, 1, 0, 0.8, 0.4, 0.2, 1], i * 12);
      const bvh = buildBvh(positions);
      const state = new Float32Array(32);
      const ints = new Uint32Array(state.buffer);
      state.set([0.1, 0.1, 2, 0], 16);
      state.set([1, 1, 1, 1], 20);
      ints[26] = 2;
      ints[28] = 3;
      ints[31] = 3;
      const fullGeometry = new Float32Array(144);
      fullGeometry.set(packed);
      const geometry = upload(fullGeometry, GPUBufferUsage.STORAGE);
      const uniform = upload(state, GPUBufferUsage.UNIFORM);
      const sums = upload(new Float32Array(4), GPUBufferUsage.STORAGE);
      const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
      const paddedIndices = new Uint32Array(4);
      paddedIndices.set(bvh.indices);
      const indices = upload(paddedIndices, GPUBufferUsage.STORAGE);
      const hits = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const maps = upload(new Float32Array(8), GPUBufferUsage.STORAGE);
      const resources = { geometry, uniform, sums, nodes, indices, hits, maps };
      const baseGroup = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
      const test = upload(new Float32Array(12), GPUBufferUsage.STORAGE);
      const testGroup = device.createBindGroup({
        layout: testLayout,
        entries: [{ binding: 0, resource: { buffer: test } }],
      });
      let cases = 0;
      for (const size of [4, 8]) {
        const g = buildNormalMapData(packed, bvh, size, 0.4);
        const config = upload(g.config, GPUBufferUsage.UNIFORM);
        const dispatchData = new Uint32Array([0, g.entries, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        const dispatch = upload(dispatchData, GPUBufferUsage.UNIFORM);
        const cache = upload(g.data, GPUBufferUsage.STORAGE);
        const group = device.createBindGroup({
          layout: owner.layout,
          entries: [
            { binding: 0, resource: { buffer: cache } },
            { binding: 1, resource: { buffer: config } },
            { binding: 2, resource: { buffer: dispatch } },
          ],
        });
        const run = async (compute: GPUComputePipeline, count = 1) => {
          const encoder = device.createCommandEncoder();
          const pass = encoder.beginComputePass();
          pass.setPipeline(compute);
          pass.setBindGroup(0, baseGroup);
          pass.setBindGroup(1, testGroup);
          pass.setBindGroup(2, group);
          pass.dispatchWorkgroups(count);
          pass.end();
          device.queue.submit([encoder.finish()]);
          await device.queue.onSubmittedWorkDone();
        };
        const cells = g.config[6] as number;
        const original = g.data.slice();
        const query = async (origin: number[], direction: number[], triangle = 0) => {
          const data = new Float32Array(12);
          data.set(origin);
          data.set(direction, 4);
          new Uint32Array(data.buffer)[3] = triangle;
          device.queue.writeBuffer(test, 0, data);
          await run(pipeline);
          return (await read(test, 48)).slice(8, 12);
        };
        const constant = [0.2, 0.4, 0.8];
        for (let i = 0; i < g.binCount; i++) {
          const at = (cells + i) * 4;
          const area = g.data[at + 3] ?? 0;
          g.data.set(
            constant.map((v) => v * area),
            at,
          );
        }
        device.queue.writeBuffer(cache, 0, g.data);
        for (const [origin, direction] of [
          [
            [0, 0, 3],
            [0, 0, -1],
          ],
          [
            [0, 0, -3],
            [0, 0, 1],
          ],
          [
            [2, 0, 3],
            [-0.5, 0, -Math.sqrt(0.75)],
          ],
        ]) {
          const result = await query(origin as number[], direction as number[]);
          check(result[3] === 1, 'Constant query eligibility');
          constant.forEach((c, j) => near(result[j] ?? 0, c, 'Constant radiance'));
          cases++;
        }
        const scaledMass = g.data.slice();
        for (let i = cells * 4; i < (cells + g.binCount) * 4; i++)
          scaledMass[i] = (scaledMass[i] ?? 0) * 7;
        device.queue.writeBuffer(cache, 0, scaledMass);
        const scaledResult = await query([0, 0, 3], [0, 0, -1]);
        constant.forEach((v, j) =>
          near(scaledResult[j] ?? 0, v, 'Uniform area scaling leaves radiance unchanged'),
        );
        cases++;
        device.queue.writeBuffer(cache, 0, g.data);
        check((await query([0.1, 0.1, 0], [0, 0, -1]))[3] === 0, 'Inside fallback');
        cases++;
        check((await query([0.1, 0.1, 0.05], [0, 0, -1]))[3] === 0, 'Near fallback');
        cases++;
        check((await query([0, 0, 3], [0, 0, -1], 2))[3] === 0, 'Out-of-range primitive');
        cases++;
        const missing = g.data.slice();
        new Uint32Array(missing.buffer)[(g.config[5] ?? 0) * 4] = 0xffffffff;
        device.queue.writeBuffer(cache, 0, missing);
        check(
          (await query([0, 0, 3], [0, 0, -1]))[3] === 0,
          'Unmapped sentinel retains integer bits',
        );
        cases++;
        const zero = original.slice();
        zero.fill(0, cells * 4, (cells + g.binCount) * 4);
        device.queue.writeBuffer(cache, 0, zero);
        check((await query([0, 0, 3], [0, 0, -1]))[3] === 0, 'Zero denominator fallback');
        cases++;
        // Unequal normal-bin areas and colours: verify the weighted RGB numerator and denominator.
        const weighted = original.slice();
        let expected = [0, 0, 0];
        let projected = 0;
        const directions = new Float32Array(g.config.buffer, 48);
        for (let bin = 0; bin < g.binCount; bin++) {
          const area = bin + 1;
          const at = (cells + bin) * 4;
          weighted[at + 3] = area;
          const color = [0.01 * bin, 0.1, 0.5];
          weighted.set(
            color.map((c) => c * area),
            at,
          );
          const w = Math.max(0, directions[bin * 4 + 2] ?? 0);
          projected += area * w;
          expected = expected.map((v, j) => v + (color[j] ?? 0) * area * w);
        }
        device.queue.writeBuffer(cache, 0, weighted);
        const result = await query([0, 0, 3], [0, 0, -1]);
        expected.forEach((v, j) => near(result[j] ?? 0, v / projected, 'Weighted mean'));
        cases++;
        const expectedWeighted = expected.map((v) => v / projected);
        // Both sparse formats use the actual query shader, preserving order and dark-bin area.
        for (const storage of ['float', 'rgb8'] as const) {
          for (const input of [g.data, weighted, original]) {
            const encoded = packNormalCache(
              input.subarray(0, g.persistentBytes / 4),
              g.config,
              storage,
            );
            device.queue.writeBuffer(cache, 0, encoded.data);
            device.queue.writeBuffer(config, 0, encoded.config);
            const sparse = await query([0, 0, 3], [0, 0, -1]);
            check(sparse[3] === 1, 'Sparse query eligibility');
            const expected =
              input === original ? [0, 0, 0] : input === weighted ? expectedWeighted : constant;
            const bound = storage === 'rgb8' ? 0.006 : 2e-5;
            expected.forEach((v, j) =>
              check(Math.abs((sparse[j] ?? 0) - v) < bound, 'Sparse RGB decoding and weights'),
            );
            cases++;
          }
        }
        device.queue.writeBuffer(config, 0, g.config);
        // Real source lighting and reduction, with analytic point-light expectation at all four positions.
        device.queue.writeBuffer(cache, 0, original);
        const one = g.config.slice();
        one[10] = 1;
        device.queue.writeBuffer(config, 0, one);
        await run(shade, Math.ceil(g.entries / 64));
        dispatchData[1] = g.binCount;
        device.queue.writeBuffer(dispatch, 0, dispatchData);
        await run(reduce, Math.ceil(g.binCount / 64));
        const baked = await read(cache, cache.size);
        const entryOffset = g.config[8] ?? 0;
        const rangeOffset = g.config[7] ?? 0;
        for (let bin = 0; bin < g.binCount; bin++) {
          const range = new Uint32Array(original.buffer);
          let expected = [0, 0, 0];
          const first = range[(rangeOffset + bin) * 4] ?? 0;
          const count = range[(rangeOffset + bin) * 4 + 1] ?? 0;
          for (let entry = first; entry < first + count; entry++) {
            const t = range[(entryOffset + entry) * 4] ?? 0;
            const side = range[(entryOffset + entry) * 4 + 1] ?? 0;
            const area = original[(entryOffset + entry) * 4 + 2] ?? 0;
            if (side) continue;
            for (const bary of [
              [1 / 3, 1 / 3, 1 / 3],
              [0.6, 0.2, 0.2],
              [0.2, 0.6, 0.2],
              [0.2, 0.2, 0.6],
            ]) {
              const position = [0, 1, 2].map((j) =>
                bary.reduce((sum, v, k) => sum + v * (packed[t * 36 + k * 12 + j] ?? 0), 0),
              );
              const distance = Math.hypot(0.1 - (position[0] ?? 0), 0.1 - (position[1] ?? 0), 2);
              expected = expected.map(
                (v, j) =>
                  v + (area * ([0.8, 0.4, 0.2][j] ?? 0) * 2) / (Math.PI * distance ** 3) / 4,
              );
            }
          }
          expected.forEach((v, j) =>
            near(baked[(cells + bin) * 4 + j] ?? 0, v, 'Point-light bake/reduction'),
          );
        }
        cases++;
        // Controlled ray directions exercise the actual terminal hook and existing throughput.
        const receiverColor = [0.5, 0.25, 0.75];
        const scenePositions = new Float32Array(48);
        scenePositions.set(positions);
        for (let vertex = 0; vertex < 3; vertex++) {
          const p = positions.slice(vertex * 4, vertex * 4 + 4);
          p[2] = 1;
          scenePositions.set(p, 24 + vertex * 4);
          fullGeometry.set([...p, 0, 0, 1, 0, ...receiverColor, 1], 72 + vertex * 12);
        }
        const setScene = (count: number) => {
          const tree = buildBvh(scenePositions.slice(0, count * 12));
          const indexData = new Uint32Array(4);
          indexData.set(tree.indices);
          device.queue.writeBuffer(geometry, 0, fullGeometry);
          device.queue.writeBuffer(nodes, 0, tree.nodes);
          device.queue.writeBuffer(indices, 0, indexData);
          ints[26] = count;
          device.queue.writeBuffer(uniform, 0, state);
        };
        device.queue.writeBuffer(config, 0, g.config);
        device.queue.writeBuffer(cache, 0, g.data); // Constant radiance in the physical source bins.
        setScene(3);
        await run(transport);
        const hit = await read(test, 48);
        receiverColor.forEach((color, j) =>
          near(hit[8 + j] ?? 0, color * (constant[j] ?? 0), 'Terminal throughput applied once'),
        );
        cases++;
        ints[27] = 1;
        device.queue.writeBuffer(uniform, 0, state);
        await run(transport);
        const delta = await read(test, 48);
        receiverColor.forEach((color, j) =>
          near(
            delta[8 + j] ?? 0,
            (color * ([0.8, 0.4, 0.2][j] ?? 0) * 2) / (Math.PI * Math.hypot(0.05, 0.05, 2) ** 3),
            'Delta event retains exact source lighting',
          ),
        );
        cases++;
        ints[27] = 0;
        device.queue.writeBuffer(uniform, 0, state);
        for (let vertex = 0; vertex < 3; vertex++) {
          const p = positions.slice(vertex * 4, vertex * 4 + 4);
          p[2] = 0.4;
          scenePositions.set(p, 36 + vertex * 4);
          fullGeometry.set([...p, 0, 0, 1, 0, 0, 0, 0, 1], 108 + vertex * 12);
        }
        setScene(4);
        await run(transport);
        const blocked = await read(test, 48);
        for (let j = 0; j < 3; j++) near(blocked[8 + j] ?? 0, 0, 'Nearest exact blocker retained');
        cases++;
        device.queue.writeBuffer(
          geometry,
          0,
          new Float32Array([...packed, ...new Float32Array(72)]),
        );
        device.queue.writeBuffer(nodes, 0, bvh.nodes);
        device.queue.writeBuffer(indices, 0, paddedIndices);
        ints[26] = 2;
        device.queue.writeBuffer(uniform, 0, state);
        const materialConfig = g.config.slice();
        materialConfig[11] = 256;
        const materialQuery = async (z = 0) => {
          const input = new Float32Array(12);
          input.set([0, 0, 3, 0, 0, 0, -1, z]);
          device.queue.writeBuffer(test, 0, input);
          await run(materialPipeline);
          return (await read(test, 48)).slice(8, 12);
        };
        for (const storage of ['dense', 'float', 'rgb8'] as const) {
          const encoded = packNormalCache(
            g.data.subarray(0, g.persistentBytes / 4),
            materialConfig,
            storage,
          );
          device.queue.writeBuffer(config, 0, encoded.config);
          device.queue.writeBuffer(cache, 0, encoded.data);
          for (const z of [0, 0.5]) {
            const distance = Math.hypot(0.05, 0.05, 2 - z);
            const l = [0.05 / distance, 0.05 / distance, (2 - z) / distance];
            const dirs = new Float32Array(g.config.buffer, 48);
            let denom = 0;
            const expected = [0, 0, 0];
            for (let bin = 0; bin < g.binCount; bin++) {
              const view = Math.max(0, dirs[bin * 4 + 2] ?? 0);
              const cosine = Math.max(
                0,
                l.reduce((sum, c, j) => sum + c * (dirs[bin * 4 + j] ?? 0), 0),
              );
              denom += (g.data[(cells + bin) * 4 + 3] ?? 0) * view;
              for (let j = 0; j < 3; j++)
                expected[j] =
                  (expected[j] ?? 0) + (g.data[(cells + bin) * 4 + j] ?? 0) * view * cosine;
            }
            const value = await materialQuery(z);
            check(value[3] === 1, 'Material lookup valid');
            expected.forEach((c, j) =>
              check(
                Math.abs((value[j] ?? 0) - c / denom / (Math.PI * distance * distance)) <
                  (storage === 'rgb8' ? 0.001 : 2e-5),
                'Runtime material colour, light cosine, hit position and single albedo',
              ),
            );
            cases++;
          }
        }
        // Light RGB remains a runtime factor, independent of stored material colour.
        const materialWhite = packNormalCache(
          g.data.subarray(0, g.persistentBytes / 4),
          materialConfig,
          'dense',
        );
        device.queue.writeBuffer(cache, 0, materialWhite.data);
        device.queue.writeBuffer(config, 0, materialWhite.config);
        const whiteLight = await materialQuery();
        state.set([2, 0.5, 3, 1], 20);
        device.queue.writeBuffer(uniform, 0, state);
        const colouredLight = await materialQuery();
        [2, 0.5, 3].forEach((c, j) =>
          near(colouredLight[j] ?? 0, (whiteLight[j] ?? 0) * c, 'Runtime RGB light factor'),
        );
        cases++;
        state.set([1, 1, 1, 1], 20);
        device.queue.writeBuffer(uniform, 0, state);
        // Actual full-BVH occlusion at y, shared across the filtered normal distribution.
        const materialDense = packNormalCache(
          g.data.subarray(0, g.persistentBytes / 4),
          materialConfig,
          'dense',
        );
        device.queue.writeBuffer(cache, 0, materialDense.data);
        device.queue.writeBuffer(config, 0, materialDense.config);
        for (let v = 0; v < 3; v++) {
          const p = positions.slice(v * 4, v * 4 + 4);
          p[2] = 1;
          scenePositions.set(p, 24 + v * 4);
          fullGeometry.set([...p, 0, 0, 1, 0, 0, 0, 0, 1], 72 + v * 12);
        }
        setScene(3);
        ints[29] = 1;
        device.queue.writeBuffer(uniform, 0, state);
        const shadowed = await materialQuery();
        check(
          shadowed[3] === 1 && shadowed.slice(0, 3).every((v) => v === 0),
          'Runtime source shadow',
        );
        cases++;
        ints[29] = 0;
        device.queue.writeBuffer(uniform, 0, state);
        const unshadowed = await materialQuery();
        check((unshadowed[0] ?? 0) > 0, 'Runtime shadows off');
        cases++;
        // Runtime image sample changes area-light sampling; no precomputed light directions.
        state[19] = 0.5;
        device.queue.writeBuffer(uniform, 0, state);
        const sample0 = await materialQuery();
        ints[27] = 1;
        device.queue.writeBuffer(uniform, 0, state);
        const sample1 = await materialQuery();
        check(
          sample1.slice(0, 3).some((v, j) => Math.abs(v - (sample0[j] ?? 0)) > 1e-7),
          'Runtime image sample affects light',
        );
        cases++;
        state[19] = 3;
        device.queue.writeBuffer(uniform, 0, state);
        check(
          (await materialQuery()).slice(0, 3).every((v) => v === 0),
          'Inside emitter returns black',
        );
        cases++;
        const noArea = original.slice();
        noArea.fill(0, cells * 4, (cells + g.binCount) * 4);
        device.queue.writeBuffer(cache, 0, noArea);
        check((await materialQuery())[3] === 0, 'Invalid denominator precedes black early return');
        cases++;
        state[19] = 0;
        ints[27] = 0;
        ints[26] = 2;
        ints[29] = 0;
        device.queue.writeBuffer(uniform, 0, state);
        device.queue.writeBuffer(
          geometry,
          0,
          new Float32Array([...packed, ...new Float32Array(72)]),
        );
        device.queue.writeBuffer(nodes, 0, bvh.nodes);
        device.queue.writeBuffer(indices, 0, paddedIndices);
      }
      owner.setGeometry(packed, bvh);
      const committed = await owner.prepare(
        4,
        0.4,
        0.8,
        1,
        false,
        resources,
        new Uint8Array(state.buffer),
        false,
        () => true,
      );
      check(!!committed, 'Host cache commit');
      const create = device.createBuffer;
      const destroy = GPUBuffer.prototype.destroy;
      const allocated = new Set<GPUBuffer>();
      const destroyed = new Set<GPUBuffer>();
      let calls = 0;
      device.createBuffer = (descriptor) => {
        if (++calls === 2) throw Error('Injected normal allocation failure');
        const buffer = create.call(device, descriptor);
        allocated.add(buffer);
        return buffer;
      };
      GPUBuffer.prototype.destroy = function () {
        if (allocated.has(this)) destroyed.add(this);
        destroy.call(this);
      };
      let rejected = false;
      try {
        const changed = state.slice();
        new Uint32Array(changed.buffer)[30] = 22;
        await owner.prepare(
          4,
          0.4,
          0.8,
          1,
          false,
          resources,
          new Uint8Array(changed.buffer),
          false,
          () => true,
        );
      } catch (error) {
        rejected = String(error).includes('Injected normal');
      } finally {
        device.createBuffer = create;
        GPUBuffer.prototype.destroy = destroy;
      }
      check(
        rejected &&
          allocated.size === 1 &&
          destroyed.size === 1 &&
          owner.stats().scratchBytes === 0,
        'Allocation failure cleanup',
      );
      const restored = await owner.prepare(
        4,
        0.4,
        0.8,
        1,
        false,
        resources,
        new Uint8Array(state.buffer),
        false,
        () => true,
      );
      check(
        !!restored && restored.group === committed?.group && restored.preparation.reused,
        'Failed bake replaced the last complete cache',
      );
      // Format-only failures and cancellation must preserve the completed CPU/GPU cache.
      for (const failure of ['allocation', 'cancel']) {
        let valid = true;
        let allocationCalls = 0;
        const created = new Set<GPUBuffer>();
        const released = new Set<GPUBuffer>();
        const savedCreate = device.createBuffer;
        const savedDestroy = GPUBuffer.prototype.destroy;
        const savedWrite = device.queue.writeBuffer;
        device.createBuffer = (descriptor) => {
          if (failure === 'allocation' && ++allocationCalls === 2)
            throw Error('Injected warm storage allocation');
          const buffer = savedCreate.call(device, descriptor);
          created.add(buffer);
          return buffer;
        };
        GPUBuffer.prototype.destroy = function () {
          if (created.has(this)) released.add(this);
          savedDestroy.call(this);
        };
        device.queue.writeBuffer = (...args: Parameters<GPUQueue['writeBuffer']>) => {
          savedWrite.apply(device.queue, args);
          if (failure === 'cancel') valid = false;
        };
        let failed = false;
        let converted: unknown;
        try {
          converted = await owner.prepare(
            4,
            0.4,
            0.8,
            1,
            false,
            resources,
            new Uint8Array(state.buffer),
            false,
            () => valid,
            false,
            true,
            'float',
          );
        } catch (error) {
          failed = String(error).includes('Injected warm');
        } finally {
          device.createBuffer = savedCreate;
          GPUBuffer.prototype.destroy = savedDestroy;
          device.queue.writeBuffer = savedWrite;
        }
        check(
          failure === 'allocation' ? failed : converted === null,
          'Warm conversion failure/cancel not exercised',
        );
        check(
          created.size > 0 &&
            created.size === released.size &&
            owner.stats().scratchBytes === 0 &&
            owner.stats().phase === 'ready',
          'Warm conversion leaked buffers or stale phase',
        );
        const unchanged = await owner.prepare(
          4,
          0.4,
          0.8,
          1,
          false,
          resources,
          new Uint8Array(state.buffer),
          false,
          () => true,
        );
        check(
          unchanged?.group === committed?.group && unchanged?.preparation.reused === true,
          'Warm conversion replaced previous cache',
        );
        cases++;
      }
      check(!errors.length, errors.join('\n'));
      return {
        result: 'PASS',
        loops,
        cases,
        allocationCleanup: true,
        committedCachePreserved: true,
        warmConversionCleanup: true,
      };
    } finally {
      owner.dispose();
    }
  } finally {
    for (const buffer of owned) buffer.destroy();
    device.destroy();
  }
}
