import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { hemisphereSource } from './hemisphere-source.js';
import trace from './trace.wgsl?raw';
export async function checkHemisphereIsolate() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('No WebGPU');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage = GPUBufferUsage.STORAGE,
  ) => {
    const b = device.createBuffer({
      size: Math.max(16, data.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  const base = tracingLayout(device);
  const module = device.createShaderModule({
    code: `${hemisphereSource(trace)}\n@compute @workgroup_size(1) fn shade(){accumulation[0]=vec4<f32>(trace(vec3<f32>(0,0,-1),vec3<f32>(0,0,1),100.0,0u),1);}`,
  });
  const pipelines = await Promise.all(
    [false, true].map((isolate) =>
      device.createComputePipelineAsync({
        layout: device.createPipelineLayout({ bindGroupLayouts: [base] }),
        compute: {
          module,
          entryPoint: 'shade',
          constants: { HEMISPHERE_ISOLATE: Number(isolate) },
        },
      }),
    ),
  );
  const out = upload(new Float32Array(4));
  const raw = new Uint32Array(32);
  const uniform = upload(raw, GPUBufferUsage.UNIFORM);
  const maps = upload(new Float32Array(8));
  const dummy = upload(new Float32Array(16));
  const result = [];
  try {
    for (const scenario of [
      'diffuse',
      'prefix',
      'miss',
      'mirror-env',
      'invalid',
      'budget',
      'mismatch',
      'mirror-emitter',
    ]) {
      const prefix =
        scenario === 'prefix' || scenario === 'mirror-env' || scenario === 'mirror-emitter';
      const positions: number[] = [];
      const packed: number[] = [];
      const triangle = (p: number[][], normal: number[], color: number[], tag: number) => {
        for (const v of p) {
          positions.push(...v, 1);
          packed.push(...v, 1, ...normal, tag, ...color, 0);
        }
      };
      if (prefix)
        triangle(
          [
            [-2, -2, -2],
            [2, -2, 2],
            [0, 3, 0],
          ],
          [-Math.SQRT1_2, 0, Math.SQRT1_2],
          [0.2, 0.3, 0.4],
          1,
        );
      if (scenario !== 'miss' && scenario !== 'mirror-env' && scenario !== 'mirror-emitter')
        triangle(
          prefix
            ? [
                [2, -5, -4],
                [2, 5, -4],
                [2, 0, 6],
              ]
            : [
                [-2, -2, 0],
                [2, -2, 0],
                [0, 2, 0],
              ],
          prefix ? [1, 0, 0] : [0, 0, 1],
          [0.5, 0.6, 0.7],
          0,
        );
      if (!packed.length)
        triangle(
          [
            [10, -1, 0],
            [12, -1, 0],
            [11, 1, 0],
          ],
          [0, 0, 1],
          [1, 1, 1],
          0,
        );
      const bvh = buildBvh(new Float32Array(positions));
      const marker = scenario === 'invalid' ? 0 : scenario === 'mismatch' ? 3 : prefix ? 2 : 1;
      device.queue.writeBuffer(maps, 0, new Float32Array([4, 5, 6, marker, 1, 2, 3, 0]));
      raw.fill(0);
      raw.set([1, 1, packed.length / 36, 0], 24);
      raw[28] = scenario === 'budget' ? 1 : 4;
      if (scenario === 'mirror-emitter') {
        const floats = new Float32Array(raw.buffer);
        floats.set([1, 0, 0, 0.1], 16);
        floats.set([2, 3, 4], 20);
      }
      device.queue.writeBuffer(uniform, 0, raw);
      const group = traceGroups(
        device,
        base,
        {
          geometry: upload(new Float32Array(packed)),
          sums: out,
          uniform,
          nodes: upload(new Uint32Array(bvh.nodes)),
          indices: upload(bvh.indices),
          hits: dummy,
          maps,
        },
        128,
        1,
      )[0] as GPUBindGroup;
      for (let isolated = 0; isolated < 2; isolated++) {
        const e = device.createCommandEncoder();
        const p = e.beginComputePass();
        p.setPipeline(pipelines[isolated] as GPUComputePipeline);
        p.setBindGroup(0, group);
        p.dispatchWorkgroups(1);
        p.end();
        const read = device.createBuffer({
          size: 16,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        e.copyBufferToBuffer(out, 0, read, 0, 16);
        device.queue.submit([e.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const got = Array.from(new Float32Array(read.getMappedRange()));
        read.destroy();
        let expected = [0, 0, 0];
        if (scenario === 'diffuse' || scenario === 'prefix')
          expected = [0, 1, 2].map(
            (j) =>
              ((([0.5, 0.6, 0.7][j] ?? 0) *
                (isolated ? ([1, 2, 3][j] ?? 0) : ([4, 5, 6][j] ?? 0))) /
                Math.PI) *
              (prefix ? ([0.2, 0.3, 0.4][j] ?? 0) : 1),
          );
        if (!isolated && (scenario === 'miss' || scenario === 'mirror-env'))
          expected = [0.025, 0.03, 0.04].map(
            (v, j) => v * (prefix ? ([0.2, 0.3, 0.4][j] ?? 0) : 1),
          );
        if (!isolated && scenario === 'mirror-emitter')
          expected = [0.2 * 2, 0.3 * 3, 0.4 * 4].map((v) => v / (Math.PI * 0.1 * 0.1));
        if (expected.some((v, j) => Math.abs(v - (got[j] ?? 0)) > 1e-5))
          throw Error(`${scenario}/${isolated}: ${got} vs ${expected}`);
        result.push({ scenario, isolated });
      }
    }
    return { result: 'PASS', cases: result.length };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
