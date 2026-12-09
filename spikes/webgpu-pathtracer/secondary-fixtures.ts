import prefix from './first-diffuse.wgsl?raw';
import pyramidShaders from './hemisphere-pyramid.wgsl?raw';
import { buildHemisphereSecondary } from './hemisphere-secondary.js';
import {
  hemisphereModules,
  hemispherePhotonSource,
  hemispherePyramidModules,
} from './hemisphere-source.js';
import shader from './hemisphere.wgsl?raw';
import cache from './photon-cache.wgsl?raw';
import trace from './trace.wgsl?raw';
export async function checkSecondaryFixtures(pyramid = false) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('No WebGPU');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const upload = (
    a: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage = GPUBufferUsage.STORAGE,
  ) => {
    const b = device.createBuffer({
      size: Math.max(16, a.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    owned.push(b);
    device.queue.writeBuffer(b, 0, a);
    return b;
  };
  const data = new ArrayBuffer(128);
  const f = new Float32Array(data);
  const u = new Uint32Array(data);
  const uniform = upload(u, GPUBufferUsage.UNIFORM);
  const out = upload(new Float32Array(4));
  const modules = hemisphereModules(
    `${trace}\n${prefix}\n${hemispherePhotonSource(cache)}\n`,
    shader,
  );
  const compute = pyramid
    ? hemispherePyramidModules(modules, pyramidShaders).compute
    : modules.compute;
  const direction = pyramid
    ? 'hemiPyramidBasis(h.normal.xyz)*vec3<f32>(0.9238795325,-0.3826834324,0)'
    : 'vec3<f32>(0,0,1)';
  const code = `${compute}\n@compute @workgroup_size(1) fn testSecondary(){var h:HemiReceiver;h.position=vec4<f32>(0,0,0,1);h.normal=vec4<f32>(0,1,0,f32(state.size.w));h.geometric=vec4<f32>(0,1,0,0);photonViews[0]=vec4<f32>(hemiSecondary(h,${direction}),1);}`;
  const pipeline = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module: device.createShaderModule({ code }), entryPoint: 'testSecondary' },
  });
  const base = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 3, resource: { buffer: uniform } },
      { binding: 7, resource: { buffer: out } },
    ],
  });
  const results = [];
  try {
    for (const scenario of [
      'diffuse',
      'escape',
      'emitter',
      'second-mirror',
      'outside',
      'emitter-behind',
    ] as const)
      for (const depth of [0, 2])
        for (const budget of [2, 3, 5, 8]) {
          const p = new Float32Array(scenario === 'escape' || scenario === 'outside' ? 60 : 120);
          p.set([
            -2,
            -2,
            -1,
            1,
            2,
            -2,
            3,
            0,
            0,
            3,
            1,
            0,
            -Math.SQRT1_2,
            0,
            Math.SQRT1_2,
            1,
            0.5,
            0.6,
            0.7,
            0,
          ]);
          if (scenario === 'outside') for (const v of [0, 4, 8]) p[v + 1] = (p[v + 1] ?? 0) + 20;
          if (p.length > 60) {
            p.set(
              [
                2,
                -5,
                -4,
                scenario === 'second-mirror' ? 1 : 0,
                2,
                5,
                -4,
                0,
                2,
                0,
                6,
                0,
                -1,
                0,
                0,
                0,
                1,
                1,
                1,
                0,
                2,
                3,
                4,
                0,
                2,
                3,
                4,
                0,
              ],
              60,
            );
            for (let side = 0; side < 2; side++)
              for (let k = 0; k < 4; k++) p.set([k + 1, 0, 0, 0], 60 + 28 + side * 16 + k * 4);
          }
          const tree = buildHemisphereSecondary(p, new Float32Array()).tree;
          const group = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(1),
            entries: [
              { binding: 0, resource: { buffer: upload(p) } },
              { binding: 4, resource: { buffer: upload(tree) } },
            ],
          });
          f.fill(0);
          u[28] = budget;
          u[27] = depth;
          if (scenario === 'emitter' || scenario === 'emitter-behind') {
            f.set([scenario === 'emitter' ? 1 : 3, 0, 1, 0.1], 16);
            f.set([10, 10, 10], 20);
          }
          device.queue.writeBuffer(uniform, 0, u);
          const e = device.createCommandEncoder();
          const pass = e.beginComputePass();
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, base);
          pass.setBindGroup(1, group);
          pass.dispatchWorkgroups(1);
          pass.end();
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
          if (budget >= depth + 3) {
            if (scenario === 'escape') expected = [0.5 * 0.025, 0.6 * 0.03, 0.7 * 0.04];
            if (scenario === 'diffuse' || scenario === 'emitter-behind') {
              let extra = 0;
              for (let k = 1; k <= Math.min(4, Math.max(0, budget - depth - 4)); k++) extra += k;
              expected = [0.5 * (2 + extra), 0.6 * 3, 0.7 * 4];
            }
          }
          if (expected.some((v, j) => Math.abs(v - (got[j] ?? 0)) > 1e-5))
            throw Error(`${scenario}/${budget}: ${got} vs ${expected}`);
          results.push({ scenario, budget });
        }
    if (errors.length) throw Error(errors.join('\n'));
    return { result: 'PASS', cases: results.length };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
