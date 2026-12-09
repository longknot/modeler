import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import lighting from './planar-light.wgsl?raw';
import { planarMirrors } from './planar-mirrors.js';
import sample from './planar-sample.wgsl?raw';
import { planarSource } from './planar-source.js';
import trace from './trace.wgsl?raw';
export async function checkPlanarFixtures(loops: LoopMode = 'original') {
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
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, data);
    owned.push(buffer);
    return buffer;
  };
  const check = (v: boolean, message: string) => {
    if (!v) throw Error(message);
  };
  try {
    const module = device.createShaderModule({
      code: loopSource(
        `${planarSource(trace)}\n${sample}\n${prefix}\n${lighting}
@group(1) @binding(0) var<storage,read_write> witness:array<vec4<f32>>;
@compute @workgroup_size(1) fn fixture(){
 var connection:PlanarLightSample;
 if(planarData[0].x>0.0){connection=planarLightSample(state.inverseViewProjection[0].xyz,state.inverseViewProjection[1].xyz,planarData[1],planarData[2],vec2<f32>(0.5),true);}
 witness[0]=vec4<f32>(connection.contribution,f32(connection.valid));
 let ray=CameraRay(state.inverseViewProjection[2].xyz,state.inverseViewProjection[3].xyz,10000.0);
 let receiver=firstDiffuse(ray);witness[1]=vec4<f32>(receiver.surface.position,f32(receiver.found));
 witness[2]=vec4<f32>(trace(ray.origin,ray.direction,ray.limit,0u),1);
}`,
        loops,
      ),
    });
    const info = await module.getCompilationInfo();
    check(
      !info.messages.some((m) => m.type === 'error'),
      info.messages.map((m) => m.message).join('\n'),
    );
    const base = tracingLayout(device);
    const outputLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const lightLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [base, outputLayout, lightLayout] }),
      compute: {
        module,
        entryPoint: 'fixture',
        constants: { USE_PLANAR: 1, PLANAR_ONLY: 1, PLANAR_LIGHT_SAMPLES: 4 },
      },
    });
    const rows = [];
    let direct: number[] = [];
    for (const scenario of [
      'point',
      'first-blocker',
      'second-blocker',
      'footprint',
      'backface',
      'grazing',
      'direct-diffuse',
      'camera-prefix',
      'prefix-budget',
      'budget1',
      'prefix-emitter',
      'ball-prefix',
    ] as const) {
      const vertices: number[] = [];
      const packed: number[] = [];
      const quad = (
        axis: number,
        position: number,
        tag: number,
        color: number[],
        low = -10,
        high = 10,
      ) => {
        const point = (u: number, v: number) => {
          const p = [0, 0, 0];
          p[axis] = position;
          p[(axis + 1) % 3] = u;
          p[(axis + 2) % 3] = v;
          return p;
        };
        for (const p of [
          point(low, low),
          point(high, low),
          point(high, high),
          point(low, low),
          point(high, high),
          point(low, high),
        ]) {
          vertices.push(...p, 1);
          packed.push(...p, 1, 0, 0, 0, tag, ...color, 0);
        }
      };
      const cameraCase = [
        'direct-diffuse',
        'camera-prefix',
        'prefix-budget',
        'budget1',
        'prefix-emitter',
      ].includes(scenario);
      if (scenario === 'ball-prefix') {
        packed.push(0, 0, 0, 1, 0, 0, 0, 3, 0.5, 0.6, 0.7, 0, ...new Array<number>(24).fill(0));
        vertices.push(-1, -1, -1, 1, 1, 1, 1, 1, 0, 0, 0, 1);
        quad(2, 4, 0, [1, 1, 1]);
      } else if (cameraCase) {
        quad(2, 0, 1, [0.5, 0.6, 0.7]);
        quad(2, 3, 0, [0.8, 0.4, 0.2]);
      } else {
        quad(
          1,
          0,
          1,
          [0.5, 0.6, 0.7],
          scenario === 'footprint' ? 2 : -10,
          scenario === 'footprint' ? 4 : 10,
        );
        if (scenario === 'first-blocker') quad(1, 0.5, 0, [1, 1, 1]);
        if (scenario === 'second-blocker') quad(1, 2, 0, [1, 1, 1]);
      }
      const geometry = new Float32Array(packed);
      const mirrors = planarMirrors(geometry);
      const table = new Float32Array((1 + mirrors.length * 3) * 4);
      table[0] = mirrors.length;
      mirrors.forEach((m, i) =>
        table.set([...m.p, m.first, ...m.n, m.last, ...m.color, 0], 4 + i * 12),
      );
      const bvh = buildBvh(new Float32Array(vertices));
      const data = new ArrayBuffer(128);
      const f = new Float32Array(data);
      const u = new Uint32Array(data);
      f.set([0, 1, 0], 0);
      f.set([0, scenario === 'backface' ? 1 : -1, 0], 4);
      f.set(
        scenario === 'direct-diffuse' || scenario === 'budget1'
          ? [0, 1, 2.5]
          : scenario === 'ball-prefix'
            ? [0, 0, 3]
            : [0, 1, 0.5],
        8,
      );
      f.set(scenario === 'direct-diffuse' || scenario === 'budget1' ? [0, 0, 1] : [0, 0, -1], 12);
      f.set(cameraCase ? [0, 3, 1, 0] : [scenario === 'grazing' ? 4 : 0, 3, 0, 0], 16);
      f.set([16, 32, 48], 20);
      if (scenario === 'prefix-emitter') f.set([0, 1, 1, 0.25], 16);
      u.set([1, 1, vertices.length / 12, 0], 24);
      u.set([scenario === 'prefix-budget' ? 3 : scenario === 'budget1' ? 1 : 8, 1, 17, 3], 28);
      const dummy = () => upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const resources = {
        geometry: upload(geometry, GPUBufferUsage.STORAGE),
        uniform: upload(u, GPUBufferUsage.UNIFORM),
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        sums: dummy(),
        hits: dummy(),
        maps: dummy(),
      };
      const group = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
      const output = upload(new Float32Array(12), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const destination = device.createBindGroup({
        layout: outputLayout,
        entries: [{ binding: 0, resource: { buffer: output } }],
      });
      const lights = device.createBindGroup({
        layout: lightLayout,
        entries: [{ binding: 0, resource: { buffer: upload(table, GPUBufferUsage.STORAGE) } }],
      });
      const read = device.createBuffer({
        size: 48,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      owned.push(read);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, destination);
      pass.setBindGroup(2, lights);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(output, 0, read, 0, 48);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const actual = new Float32Array(read.getMappedRange()).slice();
      read.unmap();
      const near = (v: number, expected: number, label: string) =>
        check(
          Number.isFinite(v) && Math.abs(v - expected) < 0.001,
          `${scenario} ${label}: ${v} vs ${expected}`,
        );
      if (scenario === 'point')
        [0.5, 1.2, 2.1].forEach((v, i) => near(actual[i] ?? 0, v, 'point flux'));
      if (['first-blocker', 'second-blocker', 'footprint', 'backface'].includes(scenario))
        near(actual[3] ?? 0, 0, 'blocked connection');
      if (scenario === 'grazing')
        [0.5, 1.2, 2.1].forEach((v, i) =>
          near(actual[i] ?? 0, v / (2 * Math.sqrt(2)), 'grazing flux'),
        );
      if (scenario === 'direct-diffuse') {
        direct = Array.from(actual.subarray(8, 11));
        check(
          direct.some((v) => v > 0),
          'Missing direct virtual light',
        );
      }
      if (scenario === 'camera-prefix')
        direct.forEach((v, i) =>
          near(actual[8 + i] ?? 0, v * ([0.5, 0.6, 0.7][i] ?? 0), 'prefix tint'),
        );
      if (['prefix-budget', 'budget1', 'prefix-emitter'].includes(scenario))
        for (let i = 8; i < 11; i++) near(actual[i] ?? 0, 0, 'ineligible class');
      if (scenario === 'prefix-emitter') near(actual[7] ?? 0, 0, 'emitter terminates prefix');
      if (scenario === 'ball-prefix') {
        near(actual[7] ?? 0, 1, 'curved prefix found diffuse');
        near(actual[6] ?? 0, 4, 'curved prefix receiver');
      }
      check(!errors.length, errors.join('\n'));
      rows.push({
        scenario,
        connection: Array.from(actual.subarray(0, 4)),
        receiver: Array.from(actual.subarray(4, 8)),
        radiance: Array.from(actual.subarray(8, 11)),
      });
    }
    return { result: 'PASS', rows };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
