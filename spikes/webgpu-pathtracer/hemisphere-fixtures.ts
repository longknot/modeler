import { buildBvh } from './bvh.js';
import { tracingLayout } from './compute-layout.js';
import prefix from './first-diffuse.wgsl?raw';
import { buildPyramidGrid } from './hemisphere-projection.js';
import pyramidShaders from './hemisphere-pyramid.wgsl?raw';
import {
  hemisphereCamera,
  hemisphereModules,
  hemispherePhotonSource,
  hemispherePyramidModules,
} from './hemisphere-source.js';
import shaders from './hemisphere.wgsl?raw';
import { Hemispheres } from './hemispheres.js';
import { type LoopMode, loopSource } from './loop-source.js';
import { buildDepthPhotonCache } from './mesh-photon-data.js';
import photons from './photon-cache.wgsl?raw';
import trace from './trace.wgsl?raw';
/** Directed radiometric tests use the real reducer, bank filter and raster entry points. */
export async function checkHemisphereFixtures(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  if (!adapter.features.has('clip-distances'))
    return { result: 'UNSUPPORTED', reason: 'clip-distances' };
  const device = await adapter.requestDevice({ requiredFeatures: ['clip-distances'] });
  const buffers: GPUBuffer[] = [];
  const textures: GPUTexture[] = [];
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const check = (ok: boolean, m: string) => {
    if (!ok) throw Error(m);
  };
  const buffer = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage = GPUBufferUsage.STORAGE,
  ) => {
    const b = device.createBuffer({
      size: Math.max(16, data.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    buffers.push(b);
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const data = new ArrayBuffer(128);
  const f = new Float32Array(data);
  const u = new Uint32Array(data);
  u.set([1, 1, 0, 0], 24);
  u[28] = 8;
  const uniform = buffer(u, GPUBufferUsage.UNIFORM);
  const output = buffer(new Float32Array(8));
  const receiverValues = new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0]);
  const receivers = buffer(receiverValues);
  const parameters = buffer(
    new Uint32Array([0, 1, 8, 0, 20, 16, 160, 128, 0, 0, 0, 0]),
    GPUBufferUsage.UNIFORM,
  );
  const slots = new Float32Array(48);
  for (let d = 1; d <= 4; d++)
    slots.set([0, 0, 0, d, 0, 0, 1, 1, d, d * 2, d * 3, 0], (d - 1) * 12);
  const secondaryDummy = buffer(new Float32Array(60));
  const treeDummy = buffer(new Uint32Array(4));
  const world = buffer(buildDepthPhotonCache(slots, 1, 4, true).data);
  const texture = device.createTexture({
    size: [160, 128],
    format: 'rgba32float',
    usage:
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.RENDER_ATTACHMENT,
  });
  textures.push(texture);
  const codes = hemisphereModules(
    `${hemisphereCamera(trace)}\n${prefix}\n${hemispherePhotonSource(photons)}\n`,
    shaders,
  );
  const module = device.createShaderModule({ code: loopSource(codes.compute, loops) });
  const pyramidCodes = hemispherePyramidModules(codes, pyramidShaders);
  const pyramidModule = device.createShaderModule({
    code: loopSource(pyramidCodes.compute, loops),
  });
  const grid = buffer(buildPyramidGrid(8), GPUBufferUsage.UNIFORM);
  const read = async (b: GPUBuffer, size = 16) => {
    const copy = device.createBuffer({
      size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const e = device.createCommandEncoder();
      e.copyBufferToBuffer(b, 0, copy, 0, size);
      device.queue.submit([e.finish()]);
      await copy.mapAsync(GPUMapMode.READ);
      return Array.from(new Float32Array(copy.getMappedRange()));
    } finally {
      copy.destroy();
    }
  };
  const atlas = (rgb: readonly number[]) => {
    const pixels = new Float32Array(160 * 128 * 4);
    for (let i = 0; i < pixels.length; i += 4) pixels.set([...rgb, 1], i);
    device.queue.writeTexture({ texture }, pixels, { bytesPerRow: 160 * 16 }, [160, 128]);
  };
  const results = [];
  try {
    for (const usePhotons of [false, true])
      for (const projection of [0, 1, 3]) {
        device.queue.writeBuffer(parameters, 36, new Uint32Array([projection]));
        const pipeline = await device.createComputePipelineAsync({
          layout: 'auto',
          compute: {
            module: projection === 3 ? pyramidModule : module,
            entryPoint: 'reduceHemiMaps',
            constants: { HEMI_PHOTONS: Number(usePhotons), MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
          },
        });
        const groups = [
          device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 3, resource: { buffer: uniform } },
              { binding: 7, resource: { buffer: output } },
            ],
          }),
          device.createBindGroup({
            layout: pipeline.getBindGroupLayout(1),
            entries: [
              { binding: 1, resource: { buffer: receivers } },
              { binding: 0, resource: { buffer: secondaryDummy } },
              { binding: 4, resource: { buffer: treeDummy } },
              { binding: 2, resource: texture.createView() },
              { binding: 3, resource: { buffer: parameters } },
              ...(projection === 3 ? [{ binding: 5, resource: { buffer: grid } }] : []),
            ],
          }),
          device.createBindGroup({
            layout: pipeline.getBindGroupLayout(2),
            entries: [{ binding: 0, resource: { buffer: world } }],
          }),
        ];
        for (const depth of [0, 2, -1])
          for (const budget of [1, 3, 5, 8]) {
            u[28] = budget;
            receiverValues[3] = depth < 0 ? 0 : 1;
            receiverValues[7] = Math.max(0, depth);
            device.queue.writeBuffer(uniform, 0, u);
            device.queue.writeBuffer(receivers, 0, receiverValues);
            atlas([0.3, 0.5, 2]);
            const e = device.createCommandEncoder();
            const p = e.beginComputePass();
            p.setPipeline(pipeline);
            groups.forEach((g, i) => p.setBindGroup(i, g));
            p.dispatchWorkgroups(1);
            p.end();
            device.queue.submit([e.finish()]);
            const got = await read(output, 32);
            const mapExpected =
              depth >= 0 && budget > depth + 1
                ? [0.3 * Math.PI, 0.5 * Math.PI, 2 * Math.PI]
                : [0, 0, 0];
            for (let c = 0; c < 3; c++)
              check(
                Math.abs((got[4 + c] ?? 0) - (mapExpected[c] ?? 0)) < 1e-4,
                'Map-only bank excludes receiver photons',
              );
            let scalar = 0;
            if (depth >= 0 && usePhotons && budget > depth + 2) {
              const max = Math.min(4, budget - depth - 2);
              for (let k = 1; k <= max; k++) scalar += (k * 3) / Math.PI;
            }
            const expected =
              depth >= 0 && budget > depth + 1
                ? [0.3 * Math.PI + scalar, 0.5 * Math.PI + scalar * 2, 2 * Math.PI + scalar * 3]
                : [0, 0, 0];
            for (let j = 0; j < 3; j++)
              check(
                Math.abs((got[j] ?? 0) - (expected[j] ?? 0)) < 0.0001,
                `Hemisphere radiometry/budget ${usePhotons}/${depth}/${budget}: ${got} vs ${expected}`,
              );
            check(got[3] === (depth < 0 ? 0 : depth + 1), 'Pixel cache depth/invalid marker');
            results.push({ usePhotons, depth, budget, got });
          }
      }
    device.queue.writeBuffer(parameters, 36, new Uint32Array([0]));
    receiverValues[3] = 1;
    // Actual hardware projection/depth: a near green plane hides a far red plane.
    const pieces = new Float32Array(240);
    for (let layer = 0; layer < 2; layer++)
      for (let triangle = 0; triangle < 2; triangle++) {
        const at = (layer * 2 + triangle) * 60;
        const z = 2 - layer;
        const v =
          triangle === 0
            ? [-8, -8, z, 0, 8, -8, z, 0, 8, 8, z, 0]
            : [-8, -8, z, 0, 8, 8, z, 0, -8, 8, z, 0];
        pieces.set([...v, 0, 0, -1, 0, 1, 1, 1, 0], at);
        pieces.set(layer === 0 ? [2, 0, 0, 0, 2, 0, 0, 0] : [0, 2, 0, 0, 0, 2, 0, 0], at + 20);
        for (let side = 0; side < 2; side++)
          for (let k = 0; k < 4; k++) pieces.set([0, 0, k + 1, 0], at + 28 + side * 16 + k * 4);
      }
    const patchBuffer = buffer(pieces);
    const rasterModule = device.createShaderModule({
      code: loopSource(`enable clip_distances;\n${codes.raster}`, loops),
    });
    const raster = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: rasterModule, entryPoint: 'hemiVertex', constants: { HEMI_COVERAGE: 0 } },
      fragment: {
        module: rasterModule,
        entryPoint: 'hemiFragment',
        constants: { HEMI_COVERAGE: 0 },
        targets: [{ format: 'rgba32float' }],
      },
      primitive: { cullMode: 'none' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const rg = [
      device.createBindGroup({
        layout: raster.getBindGroupLayout(0),
        entries: [{ binding: 3, resource: { buffer: uniform } }],
      }),
      device.createBindGroup({
        layout: raster.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
    ];
    const depthTexture = device.createTexture({
      size: [160, 128],
      format: 'depth32float',
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    textures.push(depthTexture);
    const reducer = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: {
        module,
        entryPoint: 'reduceHemiMaps',
        constants: { HEMI_PHOTONS: 0, MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
      },
    });
    const rgroup = [
      device.createBindGroup({
        layout: reducer.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: { buffer: uniform } },
          { binding: 7, resource: { buffer: output } },
        ],
      }),
      device.createBindGroup({
        layout: reducer.getBindGroupLayout(1),
        entries: [
          { binding: 1, resource: { buffer: receivers } },
          { binding: 0, resource: { buffer: secondaryDummy } },
          { binding: 4, resource: { buffer: treeDummy } },
          { binding: 2, resource: texture.createView() },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
      device.createBindGroup({
        layout: reducer.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: world } }],
      }),
    ];
    for (const receiverDepth of [0, 2])
      for (const budget of [3, 5, 8]) {
        receiverValues[7] = receiverDepth;
        u[28] = budget;
        device.queue.writeBuffer(uniform, 0, u);
        device.queue.writeBuffer(receivers, 0, receiverValues);
        const e = device.createCommandEncoder();
        const rp = e.beginRenderPass({
          colorAttachments: [
            {
              view: texture.createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: [0, 0, 0, 1],
            },
          ],
          depthStencilAttachment: {
            view: depthTexture.createView(),
            depthLoadOp: 'clear',
            depthStoreOp: 'discard',
            depthClearValue: 0,
          },
        });
        rp.setPipeline(raster);
        rg.forEach((g, i) => rp.setBindGroup(i, g));
        rp.draw(12, 5);
        rp.end();
        const cp = e.beginComputePass();
        cp.setPipeline(reducer);
        rgroup.forEach((g, i) => cp.setBindGroup(i, g));
        cp.dispatchWorkgroups(1);
        cp.end();
        device.queue.submit([e.finish()]);
        const got = await read(output);
        let blue = 0;
        if (budget > receiverDepth + 3) {
          const maximum = Math.min(4, budget - receiverDepth - 3);
          for (let k = 1; k <= maximum; k++) blue += k;
        }
        const expected = budget > receiverDepth + 1 ? [0, 2 * Math.PI, blue * Math.PI] : [0, 0, 0];
        for (let j = 0; j < 3; j++)
          check(
            Math.abs((got[j] ?? 0) - (expected[j] ?? 0)) < 0.0002,
            `Raster depth/source-bank budget ${receiverDepth}/${budget}: ${got} vs ${expected}`,
          );
      }
    // Conservative fisheye: a nearby floor must fill exactly half the disk.
    const coverage = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: rasterModule, entryPoint: 'hemiVertex', constants: { HEMI_COVERAGE: 1 } },
      fragment: {
        module: rasterModule,
        entryPoint: 'hemiCoverageFragment',
        constants: { HEMI_COVERAGE: 1 },
        targets: [{ format: 'rgba32float' }],
      },
      primitive: { cullMode: 'none' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const cg = [
      device.createBindGroup({
        layout: coverage.getBindGroupLayout(0),
        entries: [{ binding: 3, resource: { buffer: uniform } }],
      }),
      device.createBindGroup({
        layout: coverage.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
    ];
    const pyramidRasterModule = device.createShaderModule({
      code: loopSource(`enable clip_distances;\n${pyramidCodes.raster}`, loops),
    });
    const pyramidRaster = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module: pyramidRasterModule,
        entryPoint: 'hemiPyramidVertex',
        constants: { HEMI_COVERAGE: 0 },
      },
      fragment: {
        module: pyramidRasterModule,
        entryPoint: 'hemiFragment',
        constants: { HEMI_COVERAGE: 0 },
        targets: [{ format: 'rgba32float' }],
      },
      primitive: { cullMode: 'none' },
      depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const pyramidReducer = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: {
        module: pyramidModule,
        entryPoint: 'reduceHemiMaps',
        constants: { HEMI_PHOTONS: 0, MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
      },
    });
    const pg = [
      device.createBindGroup({
        layout: pyramidRaster.getBindGroupLayout(0),
        entries: [{ binding: 3, resource: { buffer: uniform } }],
      }),
      device.createBindGroup({
        layout: pyramidRaster.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
    ];
    const pyramidGroups = [
      device.createBindGroup({
        layout: pyramidReducer.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: { buffer: uniform } },
          { binding: 7, resource: { buffer: output } },
        ],
      }),
      device.createBindGroup({
        layout: pyramidReducer.getBindGroupLayout(1),
        entries: [
          { binding: 1, resource: { buffer: receivers } },
          { binding: 0, resource: { buffer: secondaryDummy } },
          { binding: 4, resource: { buffer: treeDummy } },
          { binding: 2, resource: texture.createView() },
          { binding: 3, resource: { buffer: parameters } },
          { binding: 5, resource: { buffer: grid } },
        ],
      }),
      device.createBindGroup({
        layout: pyramidReducer.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: world } }],
      }),
    ];
    receiverValues[3] = 1;
    receiverValues[7] = 0;
    u[28] = 8;
    device.queue.writeBuffer(uniform, 0, u);
    device.queue.writeBuffer(receivers, 0, receiverValues);
    let coverageCases = 0;
    let pyramidRasterCases = 0;
    const pyramidStress: unknown[] = [];
    for (const pyramid of [false, true])
      for (const size of [8, 16])
        for (const test of [
          'floor-low',
          'floor-middle',
          'floor-high',
          'behind',
          'near',
          'depth',
          ...(pyramid ? ['split', 'floor-stress', 'near-stress'] : []),
        ]) {
          const records = new Float32Array(240);
          const extent = !pyramid
            ? 10
            : test === 'near'
              ? 1e-6
              : test === 'floor-stress'
                ? 1000
                : test === 'floor-low'
                  ? 10
                  : 100;
          if (pyramid) device.queue.writeBuffer(grid, 0, buildPyramidGrid(size));
          const h =
            test === 'floor-low' || test === 'floor-stress'
              ? 0.001
              : test === 'floor-middle'
                ? 0.05
                : 0.5;
          const corners = test.startsWith('floor')
            ? [
                [-extent, -h, -extent],
                [extent, -h, -extent],
                [extent, -h, extent],
                [-extent, -h, extent],
              ]
            : [
                [
                  -extent,
                  -extent,
                  test.startsWith('near') ? 0.0004001 : test === 'behind' ? -1 : 2,
                ],
                [extent, -extent, test.startsWith('near') ? 0.0004001 : test === 'behind' ? -1 : 2],
                [extent, extent, test.startsWith('near') ? 0.0004001 : test === 'behind' ? -1 : 2],
                [-extent, extent, test.startsWith('near') ? 0.0004001 : test === 'behind' ? -1 : 2],
              ];
          const triangles = [
            [0, 1, 2],
            [0, 2, 3],
          ];
          for (let t = 0; t < 2; t++) {
            const at = t * 60;
            for (let v = 0; v < 3; v++)
              records.set([...(corners[triangles[t]?.[v] ?? 0] ?? []), 0], at + v * 4);
            records.set([0, 1, 0, 0, 1, 1, 1, 0, 2, 3, 4, 0, 2, 3, 4, 0], at + 12);
          }
          let count = 2;
          if (test === 'depth') {
            for (let t = 0; t < 2; t++) {
              records.set(records.subarray(t * 60, t * 60 + 60), (t + 2) * 60);
              for (const v of [0, 4, 8]) records[(t + 2) * 60 + v + 2] = 1;
              records.set([0, 5, 0, 0, 0, 5, 0, 0], (t + 2) * 60 + 20);
            }
            count = 4;
          }
          if (test === 'split') {
            count = 4;
            for (let j = 0; j < 4; j++) {
              const left = j < 2;
              const quad = [
                [left ? -extent : 0, -extent, 1],
                [left ? 0 : extent, -extent, 1],
                [left ? 0 : extent, extent, 1],
                [left ? -extent : 0, extent, 1],
              ];
              for (let v = 0; v < 3; v++)
                records.set([...(quad[triangles[j % 2]?.[v] ?? 0] ?? []), 0], j * 60 + v * 4);
              records.set(
                [
                  0,
                  0,
                  1,
                  0,
                  1,
                  1,
                  1,
                  0,
                  ...(left ? [2, 0, 0, 0, 2, 0, 0, 0] : [0, 5, 0, 0, 0, 5, 0, 0]),
                ],
                j * 60 + 12,
              );
            }
          }
          device.queue.writeBuffer(patchBuffer, 0, records);
          device.queue.writeBuffer(
            parameters,
            0,
            new Uint32Array([
              0,
              1,
              size,
              count,
              160 / size,
              128 / size,
              160,
              128,
              0,
              pyramid ? 0 : 2,
              0,
              0,
            ]),
          );
          const e = device.createCommandEncoder();
          const rp = e.beginRenderPass({
            colorAttachments: [
              {
                view: texture.createView(),
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: [0, 0, 0, 1],
              },
            ],
            depthStencilAttachment: {
              view: depthTexture.createView(),
              depthLoadOp: 'clear',
              depthStoreOp: 'discard',
              depthClearValue: 0,
            },
          });
          rp.setPipeline(pyramid ? pyramidRaster : coverage);
          (pyramid ? pg : cg).forEach((g, i) => rp.setBindGroup(i, g));
          rp.draw(count * (pyramid ? 3 : 6), pyramid ? 4 : 1);
          rp.end();
          const cp = e.beginComputePass();
          cp.setPipeline(pyramid ? pyramidReducer : reducer);
          (pyramid ? pyramidGroups : rgroup).forEach((g, i) => cp.setBindGroup(i, g));
          cp.dispatchWorkgroups(1);
          cp.end();
          device.queue.submit([e.finish()]);
          const got = await read(output);
          const expected = test.startsWith('floor')
            ? [Math.PI, 1.5 * Math.PI, 2 * Math.PI]
            : test === 'split'
              ? [Math.PI, 2.5 * Math.PI, 0]
              : test === 'depth'
                ? [0, 5 * Math.PI, 0]
                : [0, 0, 0];
          if (test.endsWith('stress')) {
            check(got.every(Number.isFinite), 'Extreme-scale diagnostic stays finite');
            pyramidStress.push({ size, test, got, expected });
            continue;
          }
          for (let c = 0; c < 3; c++)
            check(
              Math.abs((got[c] ?? 0) - (expected[c] ?? 0)) < 0.0002,
              `Hemisphere raster ${pyramid ? 'pyramid' : 'coverage'}/${size}/${test}: ${got} vs ${expected}`,
            );
          if (pyramid) pyramidRasterCases++;
          else coverageCases++;
        }
    device.queue.writeBuffer(
      parameters,
      0,
      new Uint32Array([0, 1, 8, 0, 20, 16, 160, 128, 0, 0, 0, 0]),
    );
    // Real source shading is cached per side; a zero-intensity source stays black.
    const light = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: {
        module,
        entryPoint: 'lightHemiPatches',
        constants: { HEMI_PHOTONS: 0, MESH_PHOTONS: 1, INDEXED_GATHER: 1 },
      },
    });
    const triangle = buffer(new Float32Array(36));
    const nodes = buffer(new Float32Array(8));
    const indices = buffer(new Uint32Array(4));
    const originalSamples = buffer(new Float32Array(96));
    const lg = [
      device.createBindGroup({
        layout: light.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: triangle } },
          { binding: 3, resource: { buffer: uniform } },
          { binding: 4, resource: { buffer: nodes } },
          { binding: 5, resource: { buffer: indices } },
        ],
      }),
      device.createBindGroup({
        layout: light.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: originalSamples } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
      device.createBindGroup({
        layout: light.getBindGroupLayout(2),
        entries: [{ binding: 0, resource: { buffer: world } }],
      }),
    ];
    const values = new Uint32Array([0, 1, 8, 2, 20, 16, 160, 128, 0, 0, 0, 0]);
    device.queue.writeBuffer(parameters, 0, values);
    const patchValues = new Float32Array(120);
    patchValues.set([-1, -1, 0, 0, 1, -1, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0]);
    device.queue.writeBuffer(patchBuffer, 0, patchValues);
    f.set([0, 0, 2, 0], 16);
    u[29] = 0;
    u[31] = 1;
    for (const power of [0, 4]) {
      f.set([power, power, power], 20);
      device.queue.writeBuffer(uniform, 0, u);
      const e = device.createCommandEncoder();
      const cp = e.beginComputePass();
      cp.setPipeline(light);
      lg.forEach((g, i) => cp.setBindGroup(i, g));
      cp.dispatchWorkgroups(1);
      cp.end();
      device.queue.submit([e.finish()]);
      const got = await read(patchBuffer, 240);
      check(
        Math.abs((got[20] ?? 0) - power / (4 * Math.PI)) < 0.00001,
        'Cached direct-light radiometry',
      );
      check(got[24] === 0, 'Opposite source side remains dark');
    }
    // Actual source kernel: same positions, only original shading normals change.
    values[11] = 1;
    device.queue.writeBuffer(parameters, 0, values);
    f.set([4, 4, 4], 20);
    device.queue.writeBuffer(uniform, 0, u);
    for (const cosine of [1, 0.5, -1]) {
      const samples = new Float32Array(96);
      for (let i = 0; i < 8; i++) {
        const n = cosine < 0 ? (i % 2 === 0 ? 1 : 0.5) : cosine;
        samples.set([0, 0, 0, 0.25, Math.sqrt(1 - n * n), 0, n, 0, 0, 0, 1, 0], i * 12);
      }
      device.queue.writeBuffer(originalSamples, 0, samples);
      const e = device.createCommandEncoder();
      const cp = e.beginComputePass();
      cp.setPipeline(light);
      lg.forEach((g, i) => cp.setBindGroup(i, g));
      cp.dispatchWorkgroups(1);
      cp.end();
      device.queue.submit([e.finish()]);
      const got = await read(patchBuffer, 240);
      check(
        Math.abs((got[20] ?? 0) - (cosine < 0 ? 0.75 : cosine) / Math.PI) < 1e-5,
        'Original normal cosine response',
      );
      check(got[24] === 0, 'Original opposite side dark');
    }
    values[11] = 0;
    device.queue.writeBuffer(parameters, 0, values);
    // Direct fisheye clips before normalization; exercise the actual vertex helper.
    const witness = device.createShaderModule({
      code: `enable clip_distances;\n${codes.raster}\n@compute @workgroup_size(1) fn fisheyeWitness(){for(var i=0u;i<6u;i++){photonViews[i]=hemiFisheyeVertex(i,0u).clip;}}`,
    });
    const wp = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: witness, entryPoint: 'fisheyeWitness' },
    });
    const witnessOutput = buffer(new Float32Array(24));
    const wg = [
      device.createBindGroup({
        layout: wp.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: { buffer: uniform } },
          { binding: 7, resource: { buffer: witnessOutput } },
        ],
      }),
      device.createBindGroup({
        layout: wp.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
    ];
    receiverValues[7] = 0;
    u[28] = 8;
    device.queue.writeBuffer(uniform, 0, u);
    device.queue.writeBuffer(receivers, 0, receiverValues);
    device.queue.writeBuffer(parameters, 0, new Uint32Array([0, 1, 8, 1, 1, 1, 8, 8, 0, 1, 0, 0]));
    for (const [points, expected] of [
      [[-1, -1, -1, 1, -1, -1, 0, 1, -1], 0],
      [[-1, -1, 1, 1, -1, -1, 0, 1, -1], 3],
      [[-1, -1, 1, 1, -1, 1, 0, 1, -1], 6],
      [[-1, -1, 1, 1, -1, 1, 0, 0, 0], -1],
    ] as const) {
      const values = new Float32Array(60);
      for (let v = 0; v < 3; v++) values.set(points.slice(v * 3, v * 3 + 3), v * 4);
      device.queue.writeBuffer(patchBuffer, 0, values);
      const e = device.createCommandEncoder();
      const cp = e.beginComputePass();
      cp.setPipeline(wp);
      wg.forEach((g, i) => cp.setBindGroup(i, g));
      cp.dispatchWorkgroups(1);
      cp.end();
      device.queue.submit([e.finish()]);
      const got = await read(witnessOutput, 96);
      check(got.every(Number.isFinite), 'Fisheye clipping stays finite');
      const valid = Array.from({ length: 6 }, (_, i) => got[i * 4 + 2] !== 2).filter(
        Boolean,
      ).length;
      if (expected >= 0)
        check(valid === expected, `Fisheye clipped vertex count ${valid}/${expected}`);
    }
    const boundModule = device.createShaderModule({
      code: `enable clip_distances;\n${codes.raster}\n@compute @workgroup_size(1) fn boundsWitness(){for(var i=0u;i<6u;i++){photonViews[i]=hemiBoundVertex(i,0u).clip;}}`,
    });
    const bp = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: boundModule, entryPoint: 'boundsWitness' },
    });
    const bg = [
      device.createBindGroup({
        layout: bp.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: { buffer: uniform } },
          { binding: 7, resource: { buffer: witnessOutput } },
        ],
      }),
      device.createBindGroup({
        layout: bp.getBindGroupLayout(1),
        entries: [
          { binding: 0, resource: { buffer: patchBuffer } },
          { binding: 1, resource: { buffer: receivers } },
          { binding: 3, resource: { buffer: parameters } },
        ],
      }),
    ];
    for (const points of [
      [
        [-0.1, -0.1, 5],
        [0.1, -0.1, 5],
        [0, 0.1, 5],
      ],
      [
        [-10, -0.01, -10],
        [10, -0.01, -10],
        [0, -0.01, 10],
      ],
      [
        [-0.1, -0.1, -5],
        [0.1, -0.1, -5],
        [0, 0.1, -5],
      ],
      [
        [-1, 0, -1],
        [1, 0, -1],
        [0, 1, 1],
      ],
    ]) {
      const values = new Float32Array(60);
      for (let v = 0; v < 3; v++) values.set([...(points[v] ?? []), 0], v * 4);
      device.queue.writeBuffer(patchBuffer, 0, values);
      const e = device.createCommandEncoder();
      const cp = e.beginComputePass();
      cp.setPipeline(bp);
      bg.forEach((g, i) => cp.setBindGroup(i, g));
      cp.dispatchWorkgroups(1);
      cp.end();
      device.queue.submit([e.finish()]);
      const got = await read(witnessOutput, 96);
      const xs = Array.from({ length: 6 }, (_, i) => got[i * 4] ?? 0);
      const ys = Array.from({ length: 6 }, (_, i) => got[i * 4 + 1] ?? 0);
      for (let a = 0; a <= 8; a++)
        for (let b = 0; b <= 8 - a; b++) {
          const weights = [a / 8, b / 8, 1 - (a + b) / 8];
          const point = [0, 1, 2].map((j) =>
            weights.reduce((sum, w, v) => sum + w * (points[v]?.[j] ?? 0), 0),
          );
          point[2] = (point[2] ?? 0) - 0.0004;
          if ((point[2] ?? 0) <= 0) continue;
          const distance = Math.hypot(...point);
          const x = (point[0] ?? 0) / distance;
          const y = (point[1] ?? 0) / distance;
          check(
            x >= Math.min(...xs) - 1e-5 &&
              x <= Math.max(...xs) + 1e-5 &&
              y >= Math.min(...ys) - 1e-5 &&
              y <= Math.max(...ys) + 1e-5,
            'GPU conservative bounds contain triangle directions',
          );
        }
    }
    // Regression: a rejected later allocation must release earlier scratch buffers.
    const hemi = new Hemispheres(device, tracingLayout(device), loops);
    try {
      const positions = new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]);
      hemi.setGeometry(new Float32Array(36), buildBvh(positions));
      const dimension = Math.ceil(Math.sqrt(device.limits.maxStorageBufferBindingSize / 48)) + 1;
      u[24] = dimension;
      u[25] = dimension;
      u[28] = 8;
      let rejected = false;
      try {
        await hemi.prepare(
          8,
          'patches',
          0.4,
          null,
          { geometry: triangle, sums: output, uniform, nodes, indices, hits: output, maps: output },
          new Uint8Array(data),
          false,
          () => true,
          true,
        );
      } catch (e) {
        rejected = String(e).includes('exceeds device limits');
      }
      check(
        rejected && hemi.stats().scratchBytes === 0,
        'Device-limit rejection releases every allocation',
      );
    } finally {
      hemi.dispose();
    }
    // Regression: a failed depth allocation must also destroy its preceding color atlas.
    const failed = new Hemispheres(device, tracingLayout(device), loops);
    const createTexture = device.createTexture;
    const destroyTexture = GPUTexture.prototype.destroy;
    const allocated = new Set<GPUTexture>();
    const destroyed = new Set<GPUTexture>();
    device.createTexture = (descriptor) => {
      if (descriptor.format === 'depth32float') throw Error('Injected depth allocation failure');
      const texture = createTexture.call(device, descriptor);
      allocated.add(texture);
      return texture;
    };
    GPUTexture.prototype.destroy = function () {
      if (allocated.has(this)) destroyed.add(this);
      destroyTexture.call(this);
    };
    try {
      const positions = new Float32Array([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]);
      failed.setGeometry(new Float32Array(36), buildBvh(positions));
      f.fill(0, 0, 16);
      f[0] = 1;
      f[5] = 1;
      f[10] = 1;
      f[15] = 1;
      u[24] = 1;
      u[25] = 1;
      u[28] = 8;
      let rejected = false;
      try {
        await failed.prepare(
          8,
          'patches',
          0.4,
          null,
          { geometry: triangle, sums: output, uniform, nodes, indices, hits: output, maps: output },
          new Uint8Array(data),
          false,
          () => true,
          true,
        );
      } catch (error) {
        rejected = String(error).includes('Injected depth');
      }
      check(
        rejected &&
          allocated.size === 1 &&
          destroyed.size === 1 &&
          failed.stats().scratchBytes === 0,
        'Partial atlas failure releases every allocation',
      );
    } finally {
      device.createTexture = createTexture;
      GPUTexture.prototype.destroy = destroyTexture;
      failed.dispose();
    }
    check(errors.length === 0, errors.join('\n'));
    return {
      result: 'PASS',
      cases: results.length,
      rasterCases: 6,
      coverageCases,
      pyramidRasterCases,
      pyramidStress,
      conservativeBounds: true,
      sourceCases: 2,
      originalNormalCases: 3,
      allocationCleanup: true,
      textureAllocationCleanup: true,
      fisheyeClipping: true,
    };
  } finally {
    for (const b of buffers) b.destroy();
    for (const t of textures) t.destroy();
    device.destroy();
  }
}
