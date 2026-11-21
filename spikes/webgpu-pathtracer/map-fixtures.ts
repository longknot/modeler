import type { BvhStrategy } from './bvh-strategy.js';
// Browser-only reference checks, independent any-hit rays versus projected maps.
import { buildBvh } from './bvh.js';
import { tracingLayout } from './compute-layout.js';
import { type LoopMode, loopSource } from './loop-source.js';
import mapSource from './occlusion-map.wgsl?raw';
import {
  type MapProjection,
  type MapSize,
  type MapTriangleBatch,
  OcclusionMaps,
} from './occlusion-maps.js';
import type { AtlasCandidates, AtlasClipping } from './raster-atlas.js';
import { rasterGrid } from './raster-grid.js';
import rasterSource from './raster-map.wgsl?raw';
import type { RasterTeam } from './raster-team.js';
import traceSource from './trace.wgsl?raw';

export async function checkProjectedMaps(
  size: MapSize = 8,
  batch: MapTriangleBatch = 1,
  projection: MapProjection = 'angular',
  quota: AtlasCandidates = 64,
  atlasBatching = true,
  atlasCompaction = true,
  atlasClipping: AtlasClipping = 'compute',
  loops: LoopMode = 'original',
  builder: BvhStrategy = 'median',
  team: RasterTeam = 8,
) {
  const raster = projection !== 'angular';
  const disk = rasterGrid(size);
  const cells = size * size;
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Map fixtures require WebGPU');
  const device = await adapter.requestDevice({
    requiredFeatures: atlasClipping === 'hardware' ? ['clip-distances'] : [],
  });
  const buffers: GPUBuffer[] = [];
  let maps: OcclusionMaps | undefined;
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(b, 0, data);
    buffers.push(b);
    return b;
  };
  try {
    const layout = tracingLayout(device);
    const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
    maps = await OcclusionMaps.create(
      device,
      layout,
      device.createShaderModule({ code: loopSource(traceSource, loops) }),
      traceSource,
      loops,
    );
    const referenceCode = `var<private> triangleTests: u32;\n${traceSource.replace('var hit = previous;', 'triangleTests += 1u; var hit = previous;')}\n${mapSource}\n${raster ? rasterSource : ''}
@compute @workgroup_size(1)
fn referenceMap(@builtin(global_invocation_id) id: vec3<u32>) {
  let pixel=id.x; let h=primaryHits[pixel];
  let origin=mapOrigin(h); var bits=vec2<u32>(0); var sum=vec3<f32>(0);
  triangleTests=0u;
  ${
    raster
      ? `
  let frame=makeRasterFrame(pixel);
  for(var cell=0u;cell<${cells}u;cell++) {
    if (!rasterActive(cell)) { continue; }
    let x=(2.0*f32(cell%${size}u)+1.0)/${size}.0-1.0;
    let y=(2.0*f32(cell/${size}u)+1.0)/${size}.0-1.0;
    let direction=normalize(frame.axis+frame.scale*(frame.tangent*x+frame.bitangent*y));
    let blocked=occluded(frame.origin,direction,frame.far/dot(frame.axis,direction));
    if(blocked) { bits[cell/32u] |= 1u << (cell%32u); }
  }
  sum=rasterRadiance(h,frame,bits);`
      : `  for(var cell=0u;cell<${cells}u;cell++) {
    let light=mapCell(origin,pixel,cell);
    let blocked=occluded(origin,light.direction,light.distance-2.0*EPSILON);
    if(blocked) { bits[cell/32u] |= 1u << (cell%32u); }
    else { sum+=h.albedo.xyz/PI*light.radianceOverPdf*max(dot(h.normal.xyz,light.direction),0.0)/${cells}.0; }
  }
`
  }
  mapResults[pixel]=MapResult(vec4<f32>(sum,0),vec4<u32>(bits,1u,triangleTests));
}`;
    const reference = await device.createComputePipelineAsync({
      layout: pipelineLayout,
      compute: {
        module: device.createShaderModule({ code: referenceCode }),
        entryPoint: 'referenceMap',
        constants: raster
          ? {
              RASTER_EDGE: size,
              DISK_LOW: disk.bits[0] as number,
              DISK_HIGH: disk.bits[1] as number,
              DISK_CELLS: disk.count,
            }
          : { MAP_EDGE: size },
      },
    });
    const uniformData = new ArrayBuffer(128);
    const floats = new Float32Array(uniformData);
    const integers = new Uint32Array(uniformData);
    floats.set([0, 0, 5, 1], 16);
    floats.set([5, 5, 5, 0], 20);
    integers.set([2, 1, 0, 0, 1, 1, 17, 3], 24);
    const uniform = upload(integers, GPUBufferUsage.UNIFORM);
    const sums = upload(new Float32Array(8), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const accumulationRead = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    buffers.push(accumulationRead);
    const hitData = new Float32Array(32);
    for (let i = 0; i < 2; i++) {
      hitData.set([i * 0.5, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0], i * 16);
    }
    const quad = (z: number, left: number, right: number) => [
      left,
      -2,
      z,
      right,
      -2,
      z,
      right,
      2,
      z,
      left,
      -2,
      z,
      right,
      2,
      z,
      left,
      2,
      z,
    ];
    const half = quad(2, -2, 0);
    let seed = 12345;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const mixed: number[] = [];
    for (let triangle = 0; triangle < 64; triangle++) {
      const center = [random() * 4 - 2, random() * 4 - 2, random() * 8 - 1];
      for (let vertex = 0; vertex < 3; vertex++)
        for (let axis = 0; axis < 3; axis++)
          mixed.push((center[axis] as number) + (random() - 0.5) * 0.8);
    }
    const fixtures = [
      { name: 'clear', vertices: quad(2, 10, 12), blocked: 0 },
      { name: 'full', vertices: quad(2, -2, 2), blocked: cells },
      { name: 'partial', vertices: half },
      { name: 'overlapping', vertices: [...half, ...half] },
      { name: 'behind sphere', vertices: quad(6, -2, 2), blocked: 0 },
      { name: 'inside sphere', vertices: quad(5, -2, 2), blocked: 0 },
      { name: 'curved sphere endpoint', vertices: quad(4.2, -2, 2) },
      { name: 'degenerate', vertices: [0, 0, 2, 0, 0, 2, 0, 0, 2], blocked: 0 },
      { name: 'near apex', vertices: [-1, -1, -1, 1, -1, 2, 0, 1, 2] },
      { name: 'self plane', vertices: quad(0, -2, 2), blocked: 0 },
      { name: 'mixed triangles', vertices: mixed },
      ...(projection === 'raster-atlas'
        ? [
            {
              name: 'streaming tail',
              vertices: Array.from({ length: 100 }, () => [
                0, 0, 2, 0.0001, 0, 2, 0, 0.0001, 2,
              ]).flat(),
              blocked: 0,
            },
            { name: 'tile isolation', vertices: quad(0.1, -0.2, 0.2), blocked: cells },
          ]
        : []),
      {
        name: 'partial final batch',
        vertices: [...half, ...quad(6, -2, 2), 0, 0, 2, 0, 0, 2, 0, 0, 2],
      },
      {
        name: 'early exit batch',
        vertices: [
          ...Array.from({ length: 9 }, () => quad(2, -2, 2)).flat(),
          -2,
          -2,
          2,
          2,
          -2,
          2,
          2,
          2,
          2,
        ],
        blocked: cells,
      },
      {
        name: 'thin blocker',
        vertices: quad(2, -0.375, -0.355),
        blocked: size === 4 ? 0 : undefined,
      },
    ];
    const results = [];
    let partial: number[] | undefined;
    for (const fixture of fixtures) {
      const count = fixture.vertices.length / 9;
      const positions = new Float32Array(count * 12);
      const packed = new Float32Array(count * 36);
      for (let vertex = 0; vertex < count * 3; vertex++) {
        const p = [...fixture.vertices.slice(vertex * 3, vertex * 3 + 3), 1];
        positions.set(p, vertex * 4);
        packed.set(p, vertex * 12);
      }
      const bvh = buildBvh(positions, builder);
      const geometry = upload(packed, GPUBufferUsage.STORAGE);
      const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
      const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
      integers[26] = count;
      maps.bind(
        { geometry, nodes, indices, sums, uniform },
        128,
        1,
        2,
        1,
        1,
        size,
        batch,
        projection,
        quota,
        atlasCompaction,
        atlasClipping,
        team,
      );
      await maps.initializeProjection();
      device.queue.writeBuffer(maps.hits, 0, hitData);
      let firstRaster: string | undefined;
      for (const mode of ['bvh', 'brute-force']) {
        if (raster && mode === 'brute-force') {
          const reversed = packed.slice();
          for (let i = 0; i < count; i++)
            reversed.set(packed.subarray(i * 36, (i + 1) * 36), (count - 1 - i) * 36);
          device.queue.writeBuffer(geometry, 0, reversed);
        }
        device.queue.writeBuffer(sums, 0, new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]));
        integers[31] = (mode === 'bvh' ? 1 : 0) | 2;
        device.queue.writeBuffer(uniform, 0, integers);
        const atlas = await maps.projectFixture(count, atlasBatching);
        const projected = await Promise.all([maps.read(0, 0), maps.read(1, 0)]);
        const capture = device.createCommandEncoder();
        capture.copyBufferToBuffer(sums, 0, accumulationRead, 0, 32);
        device.queue.submit([capture.finish()]);
        await accumulationRead.mapAsync(GPUMapMode.READ);
        try {
          const data = new Float32Array(accumulationRead.getMappedRange());
          for (let pixel = 0; pixel < 2; pixel++) {
            const expected = projected[pixel];
            if (!expected) throw new Error('Missing projected point');
            for (let channel = 0; channel < 3; channel++)
              if (
                Math.abs(
                  (data[pixel * 4 + channel] as number) - (expected.radiance[channel] as number),
                ) > 1e-6
              )
                throw new Error('Primary-light contribution not combined correctly');
            if (data[pixel * 4 + 3] !== 1) throw new Error('Map combine changed sample count');
          }
        } finally {
          accumulationRead.unmap();
        }
        const refEncoder = device.createCommandEncoder();
        const pass = refEncoder.beginComputePass();
        pass.setPipeline(reference);
        pass.setBindGroup(0, maps.groups[0] as GPUBindGroup);
        pass.dispatchWorkgroups(2);
        pass.end();
        device.queue.submit([refEncoder.finish()]);
        await device.queue.onSubmittedWorkDone();
        const refs = await Promise.all([maps.read(0, 0), maps.read(1, 0)]);
        for (let pixel = 0; pixel < 2; pixel++) {
          const p = projected[pixel];
          if (!p) throw new Error('Missing projected pixel');
          const r = refs[pixel];
          if (!r) throw new Error('Missing reference pixel');
          if (p.bits[0] !== r.bits[0] || p.bits[1] !== r.bits[1])
            throw new Error(
              `${fixture.name}/${mode}/${pixel}: map differs from ${cells} any-hit rays: actual ${p.bits.join()} expected ${r.bits.join()}`,
            );
          if (p.radiance.some((v, i) => Math.abs(v - (r.radiance[i] as number)) > 1e-5))
            throw new Error(`${fixture.name}: lighting mismatch`);
        }
        const p = projected[0];
        const referencePixel = refs[0];
        if (raster) {
          const bits = projected.map((point) => point.bits.join()).join(';');
          if (firstRaster !== undefined && firstRaster !== bits)
            throw new Error('Raster coverage depends on triangle order');
          firstRaster = bits;
        }
        if (!p || !referencePixel) throw new Error('Missing fixture pixel');
        if (
          fixture.blocked !== undefined &&
          !(raster && fixture.name === 'thin blocker') &&
          p.blockedCells !== (fixture.blocked === cells && raster ? disk.count : fixture.blocked)
        )
          throw new Error(`${fixture.name}: expected ${fixture.blocked}, got ${p.blockedCells}`);
        if (
          fixture.name === 'clear' &&
          !((p.radiance[0] as number) > 0.06 && (p.radiance[0] as number) < 0.07)
        )
          throw new Error('Unoccluded Lambertian sphere-light energy is incorrect');
        if (fixture.name === 'partial') {
          if (!(p.blockedCells > 0 && p.blockedCells < cells)) throw new Error('No penumbra');
          partial = p.bits;
          if (p.bits.join() === projected[1]?.bits.join())
            throw new Error('Different hit points share the same mask');
        }
        if (
          fixture.name === 'curved sphere endpoint' &&
          (raster ? p.blockedCells !== 0 : !(p.blockedCells > 0 && p.blockedCells < cells))
        )
          throw new Error('Sphere endpoint fixture did not exercise curved depth clipping');
        if (fixture.name === 'overlapping' && partial?.join() !== p.bits.join())
          throw new Error('Overlapping occluders double-counted');
        if (
          fixture.name === 'full' &&
          !(p.candidates > 0 && p.candidates < referencePixel.candidates)
        )
          throw new Error('Candidate work not shared across cells');
        if (fixture.name === 'partial') {
          const fixtureMaps = maps;
          const project = async (index: number, useReference: boolean) => {
            integers[27] = index;
            device.queue.writeBuffer(uniform, 0, integers);
            const encoder = device.createCommandEncoder();
            if (useReference) {
              const pass = encoder.beginComputePass();
              pass.setPipeline(reference);
              pass.setBindGroup(0, fixtureMaps.groups[0] as GPUBindGroup);
              pass.dispatchWorkgroups(2);
              pass.end();
            } else {
              await fixtureMaps.projectFixture(count, atlasBatching);
              return await Promise.all([fixtureMaps.read(0, 0), fixtureMaps.read(1, 0)]);
            }
            device.queue.submit([encoder.finish()]);
            await device.queue.onSubmittedWorkDone();
            return await Promise.all([fixtureMaps.read(0, 0), fixtureMaps.read(1, 0)]);
          };
          const second = await project(1, true);
          await project(0, false);
          const averaged = await project(1, false);
          for (let pixel = 0; pixel < 2; pixel++) {
            const first = refs[pixel];
            const next = second[pixel];
            const mean = averaged[pixel];
            if (!first || !next || !mean) throw new Error('Missing refinement map');
            if (mean.bits.join() !== next.bits.join())
              throw new Error('Inspector mask is not last shadow pass');
            for (let channel = 0; channel < 3; channel++) {
              const expected =
                ((first.radiance[channel] as number) + (next.radiance[channel] as number)) / 2;
              if (Math.abs((mean.radiance[channel] as number) - expected) > 1e-6)
                throw new Error('Shadow pass contributions were not averaged independently');
            }
          }
          integers[27] = 0;
          device.queue.writeBuffer(uniform, 0, integers);
        }
        if (!raster && fixture.name === 'thin blocker' && size === 8 && p.blockedCells === 0)
          throw new Error('8x8 failed to witness the fixed thin blocker');
        if (
          projected.some(
            (point) =>
              (BigInt(point.bits[0] as number) | (BigInt(point.bits[1] as number) << 32n)) >>
              BigInt(cells),
          )
        )
          throw new Error('Unused mask bits retained stale data');
        if (projected.some((point) => point.cells.length !== cells))
          throw new Error('Wrong map cell count');
        if (fixture.name === 'full') {
          const full = raster
            ? BigInt(disk.bits[0] as number) | (BigInt(disk.bits[1] as number) << 32n)
            : (1n << BigInt(cells)) - 1n;
          const actual = BigInt(p.bits[0] as number) | (BigInt(p.bits[1] as number) << 32n);
          if (actual !== full)
            throw new Error('Full visibility mask incorrectly packed across words');
        }
        if (
          raster &&
          projected.some(
            (point) =>
              point.activeCells !== disk.count ||
              point.active.some((active, i) => !active && point.cells[i]),
          )
        )
          throw new Error('Circular mask has invalid active/excluded cells');
        if (raster) {
          for (let pixel = 0; pixel < 2; pixel++) {
            const point = projected[pixel];
            if (!point) throw new Error('Missing raster lighting point');
            const dz = 5 - 0.0001;
            const distanceSquared = (pixel * 0.5) ** 2 + dz * dz;
            const expected =
              ((((5 / (Math.PI * distanceSquared)) * dz) / Math.sqrt(distanceSquared)) *
                (disk.count - point.blockedCells)) /
              disk.count;
            if (point.radiance.some((value) => Math.abs(value - expected) > 1e-6))
              throw new Error('Raster lighting does not match analytical visible-cell fraction');
          }
        }
        if (fixture.name === 'tile isolation' && projected[1]?.blockedCells !== 0)
          throw new Error('Atlas tile leaked into its neighbor');
        results.push({
          ...(atlas ? { atlas } : {}),
          quota,
          projection,
          activeCells: raster ? disk.count : cells,
          size,
          batch,
          fixture: fixture.name,
          mode,
          blocked: p.blockedCells,
          candidates: p.candidates,
          referenceTriangleTests: referencePixel.candidates,
        });
      }
    }
    if (raster) {
      for (const z of [5, 4.5, 4]) {
        hitData.set([0, 0, z, 1], 0);
        device.queue.writeBuffer(maps.hits, 0, hitData);
        await maps.projectFixture(1, atlasBatching);
        const inside = await maps.read(0, 0);
        if (inside.valid || inside.radiance.some((v) => v !== 0))
          throw new Error('Hit inside/on the light produced an active raster map');
      }
    }
    hitData[3] = 0;
    hitData[19] = 0;
    device.queue.writeBuffer(maps.hits, 0, hitData);
    await maps.projectFixture(1, atlasBatching);
    const missing = await maps.read(0, 0);
    if (missing.valid || missing.radiance.some((value) => value !== 0))
      throw new Error('Missed primary hit retained stale map data');
    return results;
  } finally {
    maps?.dispose();
    for (const buffer of buffers) buffer.destroy();
    device.destroy();
  }
}
