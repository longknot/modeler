// Small actual-WGSL probes. Counters and manually lit summaries are test-only.
import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import proxy from './diffuse-proxy.wgsl?raw';
import { diffuseSource } from './diffuse-source.js';
import { buildDiffuseSummaries } from './diffuse-summary.js';
import { type LoopMode, loopSource } from './loop-source.js';
import trace from './trace.wgsl?raw';
export async function checkDiffuseProxyFixtures(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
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
  const assert = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  try {
    const raw = diffuseSource(
      trace.replace('var hit = previous;', 'probeTriangles++; var hit = previous;'),
      proxy.replace('var result=DiffuseProxyHit', 'probeQueries++; var result=DiffuseProxyHit'),
    );
    const code = `var<private> probeTriangles:u32; var<private> probeQueries:u32;\n${raw}
@group(1) @binding(0) var<storage,read_write> output:array<vec4<f32>>;
@compute @workgroup_size(1) fn probe() {
 probeTriangles=0u; probeQueries=0u;
 let result=closestDiffuseProxy(state.inverseViewProjection[0].xyz,state.inverseViewProjection[1].xyz,1000.0,state.lightPosition.w);
 output[0]=vec4<f32>(result.hit.distance,f32(result.node!=0xffffffffu),result.coverage,f32(select(result.hit.triangle,999999u,result.hit.triangle>=state.size.z)));
 var color=vec3<f32>(-1);if(result.node!=0xffffffffu){color=diffuseProxyRadiance(result,state.inverseViewProjection[1].xyz);}
 let work=probeTriangles;probeQueries=0u;
 let radiance=trace(vec3<f32>(-0.75,-0.75,50),vec3<f32>(0,0,-1),1000.0,0u);
 output[1]=vec4<f32>(color,0); output[2]=vec4<f32>(f32(work),f32(probeQueries),radiance.x,0);
}`;
    const module = device.createShaderModule({ code: loopSource(code, loops) });
    const info = await module.getCompilationInfo();
    const bad = info.messages.filter((m) => m.type === 'error');
    assert(!bad.length, bad.map((m) => m.message).join('\n'));
    const base = tracingLayout(device);
    const resultLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const summaryLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({
        bindGroupLayouts: [base, resultLayout, summaryLayout],
      }),
      compute: { module, entryPoint: 'probe', constants: { USE_DIFFUSE_PROXIES: 1 } },
    });
    const cases = [
      { name: 'partial proxy', angle: 0.2, z: 50, dz: -1, kind: 'patch', budget: 1, approx: true },
      {
        name: 'angle zero refines',
        angle: 0,
        z: 50,
        dz: -1,
        kind: 'patch',
        budget: 1,
        approx: false,
      },
      {
        name: 'back-side radiance',
        angle: 0.2,
        z: -50,
        dz: 1,
        kind: 'patch',
        budget: 1,
        approx: true,
      },
      {
        name: 'near-field refines',
        angle: 0.2,
        z: 1,
        dz: -1,
        kind: 'patch',
        budget: 1,
        approx: false,
      },
      {
        name: 'nearer exact triangle',
        angle: 0.2,
        z: 50,
        dz: -1,
        kind: 'triangle',
        budget: 1,
        approx: false,
      },
      {
        name: 'equal-depth exact wins',
        angle: 0.2,
        z: 50,
        dz: -1,
        kind: 'tie',
        budget: 1,
        approx: false,
      },
      {
        name: 'mirror cannot collapse',
        angle: 0.2,
        z: 50,
        dz: -1,
        kind: 'mirror',
        budget: 3,
        approx: false,
      },
      {
        name: 'diffuse continuation uses query',
        angle: 0.2,
        z: 50,
        dz: -1,
        kind: 'patch',
        budget: 3,
        approx: true,
      },
    ];
    const witnesses = [];
    let preparedLighting: number[] | null = null;
    for (const item of cases) {
      const positions: number[] = [];
      const packed: number[] = [];
      const tri = (points: number[][], mirror = false) => {
        for (const p of points) {
          positions.push(...p, 1);
          packed.push(...p, 1, 0, 0, 1, Number(mirror), 0.5, 0.5, 0.5, 0);
        }
      };
      for (const x of [-1, 0.5])
        for (const y of [-1, 0.5]) {
          tri([
            [x, y, 0],
            [x + 0.5, y, 0],
            [x + 0.5, y + 0.5, 0],
          ]);
          tri([
            [x, y, 0],
            [x + 0.5, y + 0.5, 0],
            [x, y + 0.5, 0],
          ]);
        }
      if (item.kind !== 'patch')
        tri(
          [
            [-1, -1, item.kind === 'tie' ? 0 : 1],
            [0, 1, item.kind === 'tie' ? 0 : 1],
            [1, -1, item.kind === 'tie' ? 0 : 1],
          ],
          item.kind === 'mirror',
        );
      let bvh = buildBvh(new Float32Array(positions), 'sah');
      if (item.kind !== 'patch') {
        // Keep the eight-triangle patch intact under one child, so the fixture
        // actually tests a proxy against a separate nearer/equal exact child.
        const patch = buildBvh(new Float32Array(positions.slice(0, 8 * 12)), 'sah');
        const exact = buildBvh(new Float32Array(positions.slice(8 * 12)), 'sah');
        const data = new ArrayBuffer((patch.nodeCount + 2) * 32);
        const u = new Uint32Array(data);
        u.set(new Uint32Array(bvh.nodes, 0, 8), 0);
        u.set(new Uint32Array(patch.nodes), 8);
        for (let n = 0; n < patch.nodeCount; n++)
          u[(n + 1) * 8 + 3] = (u[(n + 1) * 8 + 3] as number) + 1;
        u.set(new Uint32Array(exact.nodes), (patch.nodeCount + 1) * 8);
        u[3] = patch.nodeCount + 2;
        u[7] = 0;
        u[(patch.nodeCount + 1) * 8 + 3] = patch.nodeCount + 2;
        u[(patch.nodeCount + 1) * 8 + 7] = (8 << 3) | 1;
        const indices = new Uint32Array(9);
        indices.set(patch.indices);
        indices[8] = 8;
        bvh = {
          nodes: data,
          indices,
          nodeCount: patch.nodeCount + 2,
          maxDepth: patch.maxDepth + 1,
        };
      }
      const summaries = buildDiffuseSummaries(new Float32Array(packed), bvh);
      for (let at = 0; at < summaries.data.length; at += 20) {
        summaries.data.set([0.2, 0.4, 0.6], at + 12);
        summaries.data.set([0.8, 0.4, 0.1], at + 16);
      }
      const data = new ArrayBuffer(128);
      const floats = new Float32Array(data);
      const ints = new Uint32Array(data);
      floats.set(
        item.name === 'angle zero refines' || item.name === 'near-field refines'
          ? [-0.75, -0.75, item.z]
          : [0, 0, item.z],
        0,
      );
      floats.set([0, 0, item.dz], 4);
      floats.set([0, 5, 5, item.angle], 16);
      floats.set([10, 10, 10], 20);
      ints.set([1, 1, positions.length / 12, 0], 24);
      ints.set([item.budget, 1, 17, 3], 28);
      const uniform = upload(new Uint32Array(data), GPUBufferUsage.UNIFORM);
      const geometry = upload(new Float32Array(packed), GPUBufferUsage.STORAGE);
      const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
      const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
      const sums = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const hits = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const maps = upload(new Float32Array(8), GPUBufferUsage.STORAGE);
      const group = traceGroups(
        device,
        base,
        { geometry, nodes, indices, uniform, sums, hits, maps },
        128,
        1,
      )[0] as GPUBindGroup;
      const summariesBuffer = upload(
        summaries.data,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      );
      const summaryGroup = device.createBindGroup({
        layout: summaryLayout,
        entries: [{ binding: 0, resource: { buffer: summariesBuffer } }],
      });
      const result = upload(new Float32Array(12), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const read = device.createBuffer({
        size: 48,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      owned.push(read);
      const output = device.createBindGroup({
        layout: resultLayout,
        entries: [{ binding: 0, resource: { buffer: result } }],
      });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, output);
      pass.setBindGroup(2, summaryGroup);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(result, 0, read, 0, 48);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const values = new Float32Array(read.getMappedRange()).slice();
      read.unmap();
      assert(values.every(Number.isFinite), `${item.name}: nonfinite`);
      assert(values[1] === Number(item.approx), `${item.name}: wrong approximation ${values[1]}`);
      if (item.approx) {
        assert(
          (values[2] as number) > 0.24 && (values[2] as number) < 0.26,
          `${item.name}: coverage`,
        );
        assert(values[8] === 0, `${item.name}: inspected triangles`);
        const lo = item.dz < 0 ? [0.2, 0.4, 0.6] : [0.8, 0.4, 0.1];
        lo.forEach((l, i) =>
          assert(
            Math.abs(
              (values[4 + i] as number) -
                ((values[2] as number) * l +
                  (1 - (values[2] as number)) * ([0.025, 0.03, 0.04][i] as number)),
            ) < 1e-5,
            `${item.name}: radiance`,
          ),
        );
      } else assert((values[8] as number) > 0, `${item.name}: no exact fallback`);
      if (['triangle', 'tie', 'mirror'].includes(item.kind))
        assert(values[3] === 8, `${item.name}: exact occluder lost`);
      assert(
        values[9] === (item.name === 'diffuse continuation uses query' ? 1 : 0),
        `${item.name}: primary/mirror query guard ${values[9]}`,
      );
      witnesses.push({
        name: item.name,
        proxy: values[1],
        coverage: values[2],
        triangleTests: values[8],
        continuationQueries: values[9],
      });
      if (item.name === 'partial proxy') {
        // A real lighting preparation pass, independent of the synthetic RGB
        // used above: light directly above the representative, unit irradiance.
        floats.set([summaries.data[0] as number, summaries.data[1] as number, 2, 0], 16);
        floats.set([4 * Math.PI, 4 * Math.PI, 4 * Math.PI], 20);
        ints[29] = 0;
        device.queue.writeBuffer(uniform, 0, data);
        const shade = await device.createComputePipelineAsync({
          layout: device.createPipelineLayout({
            bindGroupLayouts: [base, resultLayout, summaryLayout],
          }),
          compute: {
            module,
            entryPoint: 'shadeDiffuseSummaries',
            constants: { PROXY_LIGHT_SAMPLES: 1 },
          },
        });
        const command = device.createCommandEncoder();
        const shading = command.beginComputePass();
        shading.setPipeline(shade);
        shading.setBindGroup(0, group);
        shading.setBindGroup(1, output);
        shading.setBindGroup(2, summaryGroup);
        shading.dispatchWorkgroups(Math.ceil(bvh.nodeCount / 64));
        shading.end();
        command.copyBufferToBuffer(summariesBuffer, 48, read, 0, 32);
        device.queue.submit([command.finish()]);
        await read.mapAsync(GPUMapMode.READ, 0, 32);
        preparedLighting = Array.from(new Float32Array(read.getMappedRange(0, 32)));
        read.unmap();
        [0.5, 0.5, 0.5, 1, 0, 0, 0, 8].forEach((expected, i) =>
          assert(
            Math.abs((preparedLighting?.[i] as number) - expected) < 1e-5,
            `Prepared representative front/back radiance: ${JSON.stringify(preparedLighting)}`,
          ),
        );
      }
    }
    assert(!errors.length, errors.join('\n'));
    return { result: 'PASS', witnesses, preparedLighting };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
