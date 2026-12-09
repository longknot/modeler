import { buildBvh } from './bvh.js';
import { traceGroups, tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { checkMirrorDiagnosticDisplay } from './mirror-diagnostic-display.js';
import { normalMapSource } from './normal-map-source.js';
import normalShader from './normal-map.wgsl?raw';
import { NormalMaps } from './normal-maps.js';
import trace from './trace.wgsl?raw';

export async function checkMirrorDiagnosticFixtures(
  loops: LoopMode = 'original',
  variant:
    | 'baseline'
    | 'replacement'
    | 'failed'
    | 'unsupported'
    | 'suppressed'
    | 'untargeted'
    | 'untargeted-zero' = 'baseline',
) {
  const replacing = variant !== 'baseline';
  const views = replacing ? [0, 3] : [0, 1, 2, 3];
  const sources = replacing ? [1, 2] : [0, 1, 2];
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const check = (ok: boolean, message: string) => {
    if (!ok) throw Error(message);
  };
  const near = (a: number, b: number, label: string) =>
    check(Math.abs(a - b) < 2e-5 * Math.max(1, Math.abs(b)), `${label}: ${a} vs ${b}`);
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  const base = tracingLayout(device);
  const testLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
  });
  const owner = new NormalMaps(device, base, loops, testLayout);
  try {
    const forced = trace
      .replace(
        'radiance+=directLighting(surface,pixel,state.size.w,bounce,throughput);',
        'radiance+=vec3<f32>(0);',
      )
      .replace(
        'let scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));',
        'var scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u)); if(surface.material==0u) { scatter=Scatter(normalize(testValues[3].xyz),surface.albedo,1,0u); }',
      );
    check(forced !== trace, 'Diagnostic scatter fixture hook');
    const module = device.createShaderModule({
      code: loopSource(
        `${normalMapSource(forced, normalShader).replace('let count=replacementPlaneCount();', variant === 'failed' ? 'if(true) { return result; } let count=replacementPlaneCount();' : 'let count=replacementPlaneCount();')}
@group(1) @binding(0) var<storage,read_write> testValues:array<vec4<f32>>;
@compute @workgroup_size(1) fn diagnosticTrace() {
 testValues[2]=vec4<f32>(trace(testValues[0].xyz,testValues[1].xyz,100.0,0u),1);
}
@compute @workgroup_size(1) fn diagnosticOutput() {
 testValues[2]=vec4<f32>(mirrorDiagnosticOutput(vec3<f32>(4,8,12),vec3<f32>(1,2,3),vec3<f32>(.5,1,1.5),testValues[0].w>0.0,testValues[1].w>0.0),1);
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
    const pipelines = new Map<string, GPUComputePipeline>();
    for (const entry of replacing ? ['diagnosticTrace'] : ['diagnosticOutput', 'diagnosticTrace'])
      for (const view of views)
        for (const source of sources) {
          pipelines.set(
            `${entry}/${view}/${source}`,
            await device.createComputePipelineAsync({
              layout,
              compute: {
                module,
                entryPoint: entry,
                constants: {
                  MIRROR_VIEW: view,
                  MIRROR_SOURCE: source,
                  GUIDED_BUDGET: replacing && variant !== 'untargeted-zero' ? 1 : 0,
                  GUIDED_REPLACE: +replacing,
                  SUPPRESS_MIRROR_CHAINS: +(variant === 'suppressed'),
                  SUPPRESS_UNTARGETED_MIRRORS: +variant.startsWith('untargeted'),
                },
              },
            }),
          );
        }
    const output = upload(new Float32Array(16), GPUBufferUsage.STORAGE);
    const testGroup = device.createBindGroup({
      layout: testLayout,
      entries: [{ binding: 0, resource: { buffer: output } }],
    });
    const configData = new Uint32Array(524);
    configData[11] = 768;
    if (replacing && variant !== 'unsupported' && !variant.startsWith('untargeted')) {
      const floats = new Float32Array(configData.buffer);
      [0, 0, 0, 0, 0, 0, 1, 1].forEach((v, i) => {
        floats[12 + i * 4 + 3] = v;
      });
      floats[523] = 1;
    }
    const config = upload(configData, GPUBufferUsage.UNIFORM);
    const cache = upload(new Uint32Array(4), GPUBufferUsage.STORAGE);
    const normalGroup = device.createBindGroup({
      layout: owner.layout,
      entries: [
        { binding: 0, resource: { buffer: cache } },
        { binding: 1, resource: { buffer: config } },
        { binding: 2, resource: { buffer: config, size: 48 } },
      ],
    });
    let cases = 0;
    for (const scenario of ['camera-mirror', 'one-mirror', 'two-mirrors'] as const) {
      const vertices: number[][] = [];
      const tags: number[] = [];
      const quad = (x: number, z: number, half: number, material: number) => {
        const points = [
          [x - half, -half, z],
          [x + half, -half, z],
          [x + half, half, z],
          [x - half, -half, z],
          [x + half, half, z],
          [x - half, half, z],
        ];
        for (const p of points) {
          vertices.push(p);
          tags.push(material);
        }
      };
      quad(0, 0, 2, 1);
      if (scenario !== 'camera-mirror') quad(-1, 1, 0.2, 0);
      if (scenario === 'two-mirrors') quad(0.6, 0.6, 0.1, 1);
      const positions = new Float32Array(vertices.length * 4);
      const packed = new Float32Array(vertices.length * 12);
      vertices.forEach((p, v) => {
        positions.set([...p, 1], v * 4);
        packed.set([...p, 1, 0, 0, 1, tags[v] ?? 0, 0.8, 0.8, 0.8, 1], v * 12);
      });
      const bvh = buildBvh(positions);
      const state = new Float32Array(32);
      const ints = new Uint32Array(state.buffer);
      const light =
        scenario === 'two-mirrors'
          ? [0.9, 0, 0.3]
          : scenario === 'one-mirror'
            ? [0.5, 0, 0.5]
            : [0, 0, 2];
      state.set([...light, 0.1], 16);
      state.set([1, 1, 1, 1], 20);
      ints[26] = vertices.length / 3;
      ints[28] = 8;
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
      const group = traceGroups(device, base, resources, 128, 1)[0] as GPUBindGroup;
      const run = async (
        entry: string,
        view: number,
        source: number,
        ordinary = 1,
        targeted = 8,
      ) => {
        const receiver = scenario === 'camera-mirror' ? [0, 0, 0.8] : [-1, 0, 0.8];
        device.queue.writeBuffer(
          output,
          0,
          new Float32Array([
            ...receiver,
            ordinary,
            0,
            0,
            scenario === 'camera-mirror' ? -1 : 1,
            targeted,
            0,
            0,
            0,
            0,
            1,
            0,
            -1,
            0,
          ]),
        );
        const read = device.createBuffer({
          size: 16,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        try {
          const enc = device.createCommandEncoder();
          const pass = enc.beginComputePass();
          pass.setPipeline(pipelines.get(`${entry}/${view}/${source}`) as GPUComputePipeline);
          pass.setBindGroup(0, group);
          pass.setBindGroup(1, testGroup);
          pass.setBindGroup(2, normalGroup);
          pass.dispatchWorkgroups(1);
          pass.end();
          enc.copyBufferToBuffer(output, 32, read, 0, 16);
          device.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          const result = new Float32Array(read.getMappedRange().slice(0));
          read.unmap();
          return result;
        } finally {
          read.destroy();
        }
      };
      const partitionValues: Record<string, Float32Array> = {};
      for (const view of views)
        for (const source of sources) {
          const result = await run('diagnosticTrace', view, source);
          check(result.every(Number.isFinite), 'Nonfinite diagnostic trace');
          if (replacing) {
            partitionValues[`${view}/${source}`] = result;
            if (view === 0) {
              cases++;
              continue;
            }
            if (source === 1) {
              const expected =
                scenario === 'one-mirror' && variant === 'unsupported'
                  ? 0.8 ** 2 / (Math.PI * 0.01)
                  : 0;
              for (let c = 0; c < 3; c++)
                near(result[c] ?? 0, expected, 'Retained/suppressed ordinary partition');
            } else if (
              scenario === 'camera-mirror' ||
              variant === 'failed' ||
              variant === 'unsupported' ||
              variant.startsWith('untargeted')
            ) {
              for (let c = 0; c < 3; c++) near(result[c] ?? 0, 0, 'No replacement contribution');
            } else if (scenario === 'one-mirror')
              check(
                (result[0] ?? 0) > 0.025 && (result[0] ?? 0) < 0.04,
                'Receiver-targeted virtual light weight',
              );
            cases++;
            continue;
          }
          if (view === 0) {
            const depth = scenario === 'camera-mirror' ? 1 : scenario === 'one-mirror' ? 2 : 3;
            for (let c = 0; c < 3; c++)
              near(result[c] ?? 0, 0.8 ** depth / (Math.PI * 0.01), 'Exact reflected emitter path');
          }
          if (view === 1) {
            near(
              result[0] ?? 0,
              scenario === 'one-mirror' && source !== 2 ? 1 : 0,
              'Ordinary family frequency',
            );
            near(result[1] ?? 0, 0, 'No targeted rays at budget zero');
          }
          if (view === 3) {
            const expected =
              scenario === 'one-mirror' && source !== 2 ? (0.8 * 0.8) / (Math.PI * 0.01) : 0;
            for (let c = 0; c < 3; c++) near(result[c] ?? 0, expected, 'Isolated family energy');
          }
          cases++;
          if (scenario === 'camera-mirror')
            for (const [ordinary, targeted] of [
              [0, 0],
              [1, 0],
              [0, 8],
              [1, 8],
            ] as const) {
              const value = await run('diagnosticOutput', view, source, ordinary, targeted);
              const o = source !== 2;
              const t = source !== 1;
              const freq = [ordinary > 0 && o ? 1 : 0, targeted > 0 && t ? 1 : 0, 0];
              const expected =
                view === 0
                  ? [4, 8, 12]
                  : view === 1
                    ? freq
                    : view === 2
                      ? [4, 8, 12].map((v, c) => 0.25 * v + 0.75 * (freq[c] ?? 0))
                      : [1, 2, 3].map((v) => (o ? v : 0) + (t ? v * 0.5 : 0));
              expected.forEach((v, c) =>
                near(value[c] ?? 0, v, 'Diagnostic selection/frequency cap/overlay'),
              );
              cases++;
            }
        }
      if (replacing) {
        const expected =
          scenario === 'camera-mirror'
            ? 0.8 / (Math.PI * 0.01)
            : scenario === 'two-mirrors' && variant !== 'suppressed'
              ? 0.8 ** 3 / (Math.PI * 0.01)
              : variant === 'unsupported'
                ? 0.8 ** 2 / (Math.PI * 0.01)
                : 0;
        for (let c = 0; c < 3; c++)
          near(
            (partitionValues['0/1']?.[c] ?? 0) - (partitionValues['3/2']?.[c] ?? 0),
            expected,
            'Full retained camera/unsupported/longer paths independent of target success',
          );
      }
    }
    const display = await checkMirrorDiagnosticDisplay(device);
    check(errors.length === 0, errors.join('\n'));
    return { loops, variant, cases, display };
  } finally {
    owner.dispose();
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
