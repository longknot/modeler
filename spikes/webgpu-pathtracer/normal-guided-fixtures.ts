import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildSpecularNormalMaps } from './normal-guided-data.js';
import { normalDirections } from './normal-map-data.js';
import { normalMapSource } from './normal-map-source.js';
import shader from './normal-map.wgsl?raw';
import { NormalMaps } from './normal-maps.js';
import { packNormalCache } from './normal-storage.js';
import trace from './trace.wgsl?raw';

export async function checkGuidedFixtures(
  loops: LoopMode = 'original',
  budgets: readonly number[] = [0, 1, 2, 4, 8],
) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const owned: GPUBuffer[] = [];
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    owned.push(b);
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const check = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  const base = tracingLayout(device);
  const testLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
  });
  const owner = new NormalMaps(device, base, loops, testLayout);
  try {
    const module = device.createShaderModule({
      code: loopSource(
        `${normalMapSource(trace, shader)}
@group(1) @binding(0) var<storage,read_write> guidedTest:array<vec4<f32>>;
@compute @workgroup_size(1) fn guidedProbe() {
 let n=guidedTest[0].xyz;
 let seed=Surface(vec3<f32>(0),n,n,vec3<f32>(.8),true,1u);
 let receiver=Surface(n,-n,-n,vec3<f32>(.4,.6,.8),true,0u);
 let r=normalGuidedAtHit(0u,seed,receiver,vec3<f32>(.5),0u,state.size.w,1u);
 guidedTest[1]=vec4<f32>(r.radiance,f32(r.attempts));
 let empty=GuidedCandidate(vec3<f32>(0),vec3<f32>(0),0,-1);
 let near=GuidedCandidate(vec3<f32>(1,0,0),vec3<f32>(0),0,guidedScore(1,0,4,bitcast<f32>(normalConfig.more.z)));
 let far=GuidedCandidate(vec3<f32>(2,0,0),vec3<f32>(0),0,guidedScore(4,1,4,bitcast<f32>(normalConfig.more.z)));
 let proximity=guidedKeep(guidedKeep(array<GuidedCandidate,8>(empty,empty,empty,empty,empty,empty,empty,empty),near),far);
 let areaNear=GuidedCandidate(vec3<f32>(1,0,0),vec3<f32>(0),0,guidedScore(1,0,4,1));
 let areaFar=GuidedCandidate(vec3<f32>(2,0,0),vec3<f32>(0),0,guidedScore(4,1,4,1));
 let tie=GuidedCandidate(vec3<f32>(3,0,0),vec3<f32>(0),0,areaFar.score);
 let area=guidedKeep(guidedKeep(guidedKeep(array<GuidedCandidate,8>(empty,empty,empty,empty,empty,empty,empty,empty),areaNear),areaFar),tie);
 var ranked=array<GuidedCandidate,8>(empty,empty,empty,empty,empty,empty,empty,empty);
 for(var i=1u;i<=9u;i++) { ranked=guidedKeep(ranked,GuidedCandidate(vec3<f32>(f32(i),0,0),vec3<f32>(0),0,f32(i))); }
 guidedTest[0].w=ranked[7].direction.x;
let shifted=guidedKeep(area,GuidedCandidate(vec3<f32>(4,0,0),vec3<f32>(0),0,2));
 let stable=shifted[1].direction.x==2.0 && (GUIDED_BUDGET<=2u || shifted[2].direction.x==3.0);
 guidedTest[2]=vec4<f32>(f32(r.visible),proximity[0].direction.x,area[0].direction.x,select(-1.0,area[1].direction.x,stable));
}`,
        loops,
      ),
    });
    const info = await module.getCompilationInfo();
    check(
      !info.messages.some((m) => m.type === 'error'),
      info.messages.map((m) => m.message).join('\n'),
    );
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [base, testLayout, owner.layout],
    });
    const pipelines = await Promise.all(
      budgets.map((k) =>
        device.createComputePipelineAsync({
          layout,
          compute: { module, entryPoint: 'guidedProbe', constants: { GUIDED_BUDGET: k } },
        }),
      ),
    );
    // Actual plane matches a pyramid representative. Quantized mismatch is tested separately.
    const dirs = normalDirections(8);
    const bin = 36;
    let cases = 0;
    for (const format of ['dense', 'float', 'rgb8'] as const) {
      for (const scenario of [
        'clear',
        'axis',
        'blocked-first',
        'blocked-second',
        'wrong-normal',
        'zero-radius',
        'no-bounce',
        'unmapped',
        'failed-budget',
      ] as const) {
        const n = scenario === 'axis' ? [0, 0, 1] : Array.from(dirs.slice(bin * 4, bin * 4 + 3));
        const tangent = [n[2] ?? 0, 0, -(n[0] ?? 0)];
        const point = (u: number, v: number, h = 0) =>
          n.map((a, j) => a * h + (tangent[j] ?? 0) * u + (j === 1 ? v : 0));
        const packed = new Float32Array(144);
        const positions = new Float32Array(48);
        const quad = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ];
        for (let v = 0; v < 12; v++) {
          const uv = quad[v % 6] ?? [0, 0];
          let p = point(uv[0] ?? 0, uv[1] ?? 0);
          if (v >= 6) {
            const h =
              scenario === 'blocked-first' || scenario === 'failed-budget'
                ? 0.5
                : scenario === 'blocked-second'
                  ? 1.5
                  : 20;
            p = point((uv[0] ?? 0) * 4, (uv[1] ?? 0) * 4, h);
          }
          positions.set([...p, 1], v * 4);
          packed.set([...p, 1, ...n, v < 6 ? 1 : 0, 0.8, 0.8, 0.8, 1], v * 12);
        }
        if (scenario === 'wrong-normal') {
          // Move actual mirror vertices to a plane incompatible with the guide.
          // A tilted geometric normal is used even though stored vertex normals stay n.
          for (let v = 0; v < 6; v++) {
            packed[v * 12 + 2] = (packed[v * 12 + 2] ?? 0) + 0.9 * (packed[v * 12] ?? 0);
            positions[v * 4 + 2] = packed[v * 12 + 2] ?? 0;
          }
        }
        const bvh = buildBvh(positions);
        const g = buildSpecularNormalMaps(packed, bvh, 8, 0.4);
        if (scenario === 'unmapped')
          new Uint32Array(g.data.buffer)[(g.config[5] ?? 0) * 4] = 0xffffffff;
        if (scenario === 'wrong-normal' || scenario === 'failed-budget') {
          // Corrupt moments, not bin-centre directions: proposals must be validated
          // against actual geometry even when the guide is deliberately wrong.
          const base = g.config[6] ?? 0;
          for (let cell = 0; cell < g.clusters * g.binCount; cell++) {
            const at = (base + cell) * 4;
            const A = g.data[at + 3] ?? 0;
            if (A > 0) for (let j = 0; j < 3; j++) g.data[at + j] = ((n[j] ?? 0) + 1) * 0.5 * A;
          }
        }
        if (scenario === 'failed-budget') {
          const base = g.config[6] ?? 0;
          for (let cell = 0; cell < g.clusters * g.binCount; cell++) {
            const at = (base + cell) * 4;
            const A = cell < 8 ? 4 : 0;
            g.data.set([...n.map((v) => (v + 1) * 0.5 * A), A], at);
          }
        }
        const encoded = packNormalCache(g.data, g.config, format);
        const state = new Float32Array(32);
        const ints = new Uint32Array(state.buffer);
        state.set([...n.map((v) => v * 2), scenario === 'zero-radius' ? 0 : 0.5], 16);
        state.set([1, 1, 1, 1], 20);
        ints[26] = 4;
        ints[28] = scenario === 'no-bounce' ? 2 : 3;
        ints[31] = 3;
        const resources = {
          geometry: upload(packed, GPUBufferUsage.STORAGE),
          uniform: upload(state, GPUBufferUsage.UNIFORM),
          sums: upload(new Float32Array(4), GPUBufferUsage.STORAGE),
          nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
          indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
          hits: upload(new Float32Array(16), GPUBufferUsage.STORAGE),
          maps: upload(new Float32Array(8), GPUBufferUsage.STORAGE),
        };
        const baseGroup = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
        const output = upload(
          new Float32Array([...n, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
          GPUBufferUsage.STORAGE,
        );
        const testGroup = device.createBindGroup({
          layout: testLayout,
          entries: [{ binding: 0, resource: { buffer: output } }],
        });
        const cache = upload(encoded.data, GPUBufferUsage.STORAGE);
        const config = upload(encoded.config, GPUBufferUsage.UNIFORM);
        const normalGroup = device.createBindGroup({
          layout: owner.layout,
          entries: [
            { binding: 0, resource: { buffer: cache } },
            { binding: 1, resource: { buffer: config } },
            { binding: 2, resource: { buffer: config, size: 48 } },
          ],
        });
        let one = 0;
        for (const k of budgets) {
          const read = device.createBuffer({
            size: 48,
            usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
          });
          try {
            device.queue.writeBuffer(config, 40, new Float32Array([Math.min(1, k / 2)]));
            const enc = device.createCommandEncoder();
            const pass = enc.beginComputePass();
            pass.setPipeline(pipelines[budgets.indexOf(k)] as GPUComputePipeline);
            pass.setBindGroup(0, baseGroup);
            pass.setBindGroup(1, testGroup);
            pass.setBindGroup(2, normalGroup);
            pass.dispatchWorkgroups(1);
            pass.end();
            enc.copyBufferToBuffer(output, 0, read, 0, 48);
            device.queue.submit([enc.finish()]);
            await read.mapAsync(GPUMapMode.READ);
            const value = new Float32Array(read.getMappedRange().slice(0));
            read.unmap();
            check(
              value[9] === (k === 0 ? 1 : 2) && value[10] === 2 && value[11] === 3,
              'Ranking balance extremes and stable top two',
            );
            if (k === 8) check(value[3] === 2, 'Ranked buffer retains the highest eight of nine');
            check(value.every(Number.isFinite), `${scenario} ${format} nonfinite`);
            check((value[7] ?? 0) <= k, `${scenario} exceeded budget`);
            if (k === 0 || ['zero-radius', 'no-bounce', 'unmapped'].includes(scenario)) {
              check(value[4] === 0 && value[7] === 0, `${scenario} should skip`);
            } else if (scenario === 'clear' || scenario === 'axis') {
              check(
                (value[4] ?? 0) > 0 && value[7] === 1 && value[8] === 1,
                `${format} clear failed: ${value}`,
              );
              if (k === 1) {
                one = value[4] ?? 0;
                const cosineMax = Math.sqrt(1 - 0.25 / 9);
                const maximum = (((0.5 * 0.4) / Math.PI) * 0.8 * 2) / (9 * (1 + cosineMax));
                check(
                  one >= maximum * cosineMax - 1e-6 && one <= maximum + 1e-6,
                  'Receiver BSDF, tint and light solid angle',
                );
                check(Math.abs((value[5] ?? 0) / one - 1.5) < 1e-5, 'Receiver RGB applied once');
              }
              if (k === 2)
                check(
                  Math.abs((value[4] ?? 0) - one) < 1e-6,
                  'Unused budget must not dim a one-candidate cluster',
                );
            } else {
              check(value[4] === 0 && value[8] === 0, `${scenario} leaked light: ${value}`);
              if (scenario === 'failed-budget')
                check(value[7] === k, 'Failed attempts must consume budget');
            }
            cases++;
          } finally {
            read.destroy();
          }
        }
        for (const b of owned.splice(0)) b.destroy();
      }
    }
    check(errors.length === 0, errors.join('\n'));
    return { loops, cases };
  } finally {
    owner.dispose();
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
