import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import { type LoopMode, loopSource } from './loop-source.js';
import cache from './photon-cache.wgsl?raw';
import { buildPhotonCache, indexPhotonCells } from './photon-data.js';
import { photonSource } from './photon-source.js';
import trace from './trace.wgsl?raw';

/** Directed diffuse samples make otherwise rare emitter paths deterministic.
 * Actual BVH, analytic reflection, receiver lookup and path-class code are retained. */
export async function checkTendrilsBallFixtures(
  loops: LoopMode = 'original',
  options: {
    unified?: boolean;
    planar?: boolean;
    mesh?: boolean;
    scenarios?: readonly string[];
  } = {},
) {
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
    const result = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(result);
    device.queue.writeBuffer(result, 0, data);
    return result;
  };
  try {
    const original = photonSource(trace).replace(
      'let scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));',
      'let scatter=fixtureScatter(surface,direction);',
    );
    const module = device.createShaderModule({
      code: loopSource(
        `${original}\n${prefix}\n${cache}
fn fixtureScatter(s:Surface,d:vec3<f32>)->Scatter {
 if(s.material==1u){return sampleSurface(s,d,0.5,0.5);}
 var aim=vec3<f32>(0,0,1);
 if(state.inverseViewProjection[1].w>0.0 && s.position.y<1.0){aim=vec3<f32>(-2,2,3);}
 return Scatter(normalize(aim-s.position),s.albedo,1.0,0u);
}
@group(1) @binding(0) var<storage,read_write> witness:array<vec4<f32>>;
@compute @workgroup_size(1) fn fixture(){
 let ray=CameraRay(state.inverseViewProjection[2].xyz,state.inverseViewProjection[3].xyz,10000.0);
 let receiver=firstDiffuse(ray);witness[0]=vec4<f32>(receiver.surface.position,f32(receiver.found));
 witness[1]=vec4<f32>(trace(ray.origin,ray.direction,ray.limit,0u),1);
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
    const photonLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      ],
    });
    const pipelines = await Promise.all(
      [false, true].flatMap((photons) =>
        [false, true].map(async (isolated) => ({
          photons,
          isolated,
          pipeline: await device.createComputePipelineAsync({
            layout: device.createPipelineLayout({
              bindGroupLayouts: [base, outputLayout, photonLayout],
            }),
            compute: {
              module,
              entryPoint: 'fixture',
              constants: {
                USE_PHOTONS: Number(photons),
                UNIFIED_MIRRORS: Number(options.unified ?? false),
                MESH_PHOTONS: Number(options.mesh ?? false),
                CAUSTICS_ONLY: Number(isolated),
                INDEXED_GATHER: 1,
              },
            },
          }),
        })),
      ),
    );
    const rows = [];
    for (const scenario of (
      [
        'direct',
        'planar-prefix',
        'ball-prefix',
        'budget',
        'zero',
        'prefix-emitter',
        'second-diffuse',
        'longer-mirrors',
      ] as const
    ).filter((s) => !options.scenarios || options.scenarios.includes(s))) {
      const packed: number[] = [];
      const positions: number[] = [];
      const quad = (points: readonly number[][], tag: number, color: number[]) => {
        for (const i of [0, 1, 2, 0, 2, 3]) {
          const p = points[i] as number[];
          positions.push(...p, 1);
          packed.push(...p, 1, 0, 0, 0, tag, ...color, 0);
        }
      };
      // Lighting-side analytic mirror and finite diffuse receiver.
      if (options.planar) {
        quad(
          [
            [-0.6, -0.6, 1],
            [0.6, -0.6, 1],
            [0.6, 0.6, 1],
            [-0.6, 0.6, 1],
          ],
          1,
          [0.9, 0.8, 0.7],
        );
      } else {
        packed.push(0, 0, 0, 1, 0, 0, 0, 3, 0.9, 0.8, 0.7, 0, ...new Array<number>(24).fill(0));
        positions.push(-1, -1, -1, 1, 1, 1, 1, 1, 0, 0, 0, 1);
      }

      quad(
        [
          [-3, -1, 3],
          [-1, -1, 3],
          [-1, 1, 3],
          [-3, 1, 3],
        ],
        0,
        [0.4, 0.6, 0.8],
      );
      const hasPrefix = ['planar-prefix', 'budget', 'zero', 'prefix-emitter'].includes(scenario);
      if (hasPrefix)
        quad(
          [
            [-2.6, -0.6, 2],
            [-1.4, -0.6, 2],
            [-1.4, 0.6, 2],
            [-2.6, 0.6, 2],
          ],
          1,
          [0.5, 0.6, 0.7],
        );
      if (scenario === 'ball-prefix') {
        // Near pole z=2 reflects toward the same receiver, with known tint.
        packed.push(-2, 0, 1, 1, 0, 0, 0, 3, 0.5, 0.6, 0.7, 0, ...new Array<number>(24).fill(0));
        positions.push(-3, -1, 0, 1, -1, 1, 2, 1, -2, 0, 1, 1);
      }
      if (scenario === 'longer-mirrors')
        quad(
          [
            [1.4, -0.6, 3],
            [2.6, -0.6, 3],
            [2.6, 0.6, 3],
            [1.4, 0.6, 3],
          ],
          1,
          [0.5, 0.6, 0.7],
        );
      if (scenario === 'second-diffuse')
        quad(
          [
            [-3, 2, 2],
            [-1, 2, 2],
            [-1, 2, 4],
            [-3, 2, 4],
          ],
          0,
          [0.8, 0.7, 0.6],
        );
      const bvh = buildBvh(new Float32Array(positions));
      const data = new ArrayBuffer(128);
      const f = new Float32Array(data);
      const u = new Uint32Array(data);
      f.set([-2, 0, 2.5], 8);
      f.set([0, 0, hasPrefix || scenario === 'ball-prefix' ? -1 : 1], 12);
      f.set(
        scenario === 'prefix-emitter'
          ? [-2, 0, 2.7, 0.1]
          : scenario === 'second-diffuse'
            ? [2, -2, 3, 0.25]
            : scenario === 'longer-mirrors'
              ? [4, 0, 1, 0.25]
              : [2, 0, 3, 0.25],
        16,
      );
      f.set([8, 12, 16], 20);
      f[7] = Number(scenario === 'second-diffuse');
      u.set([1, 1, positions.length / 12, 0], 24);
      u.set([scenario === 'budget' ? 3 : 8, 1, 17, 3], 28);
      const dummy = () => upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const resources = {
        geometry: upload(new Float32Array(packed), GPUBufferUsage.STORAGE),
        uniform: upload(u, GPUBufferUsage.UNIFORM),
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        sums: dummy(),
        hits: dummy(),
        maps: dummy(),
      };
      const group = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
      const result = upload(new Float32Array(8), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
      const output = device.createBindGroup({
        layout: outputLayout,
        entries: [{ binding: 0, resource: { buffer: result } }],
      });
      const records = new Float32Array(
        ['zero', 'longer-mirrors', 'second-diffuse'].includes(scenario)
          ? []
          : [-2, 0, 3, 0, 0, 0, -1, 1, 1, 2, 3, 0],
      );
      const photons = device.createBindGroup({
        layout: photonLayout,
        entries: [
          {
            binding: 0,
            resource: {
              buffer: upload(
                indexPhotonCells(buildPhotonCache(records, 0.2, 1).data),
                GPUBufferUsage.STORAGE,
              ),
            },
          },
        ],
      });
      const read = device.createBuffer({
        size: 32,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      owned.push(read);
      const values = [];
      for (const item of pipelines) {
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(item.pipeline);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, output);
        pass.setBindGroup(2, photons);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(result, 0, read, 0, 32);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const actual = new Float32Array(read.getMappedRange()).slice();
        read.unmap();
        values.push(Array.from(actual));
      }
      const near = (a: number, b: number, label: string) =>
        check(Number.isFinite(a) && Math.abs(a - b) < 0.002, `${scenario} ${label}: ${a} vs ${b}`);
      for (let c = 0; c < 3; c++)
        near(
          (values[2]?.[4 + c] ?? 0) - (values[3]?.[4 + c] ?? 0),
          (values[0]?.[4 + c] ?? 0) - (values[1]?.[4 + c] ?? 0),
          'class decomposition',
        );
      const isolated = values[3]?.slice(4, 7) ?? [];
      if (['direct', 'planar-prefix', 'ball-prefix'].includes(scenario)) {
        const tint = scenario === 'direct' ? [1, 1, 1] : [0.5, 0.6, 0.7];
        isolated.forEach((v, c) =>
          near(
            v,
            (3 / (Math.PI ** 2 * 0.04)) * ([0.4, 0.6, 0.8][c] ?? 0) * (c + 1) * (tint[c] ?? 0),
            'receiver/pi/prefix tint',
          ),
        );
        check((values[1]?.[4] ?? 0) > 0, `${scenario} directed stochastic light path missed`);
      } else for (const v of isolated) near(v, 0, 'ineligible or zero estimate');
      if (['second-diffuse', 'longer-mirrors'].includes(scenario)) {
        check((values[0]?.[4] ?? 0) > 0, 'Later diffuse light missing');
        near(values[1]?.[4] ?? 0, 0, 'Later diffuse misclassified');
      }
      if (scenario === 'prefix-emitter')
        near(values[0]?.[3] ?? 0, 0, 'Emitter did not terminate prefix');
      check(!errors.length, errors.join('\n'));
      rows.push({
        scenario,
        receiver: values[0]?.slice(0, 4),
        isolated,
        pathOnly: values[1]?.slice(4, 7),
      });
    }
    return { result: 'PASS', rows };
  } finally {
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
