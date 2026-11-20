// Real GPU coverage and linear-resolve checks against a known subpixel edge.
import { buildBvh } from './bvh.js';
import { CAMERA_SAMPLES, cameraFlags, cameraOffset } from './camera-sampling.js';
import { tracingLayout } from './compute-layout.js';
import { OcclusionMaps } from './occlusion-maps.js';
import traceSource from './trace.wgsl?raw';

export async function checkCameraCoverage() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Camera fixtures require WebGPU');
  const device = await adapter.requestDevice();
  const owned: GPUBuffer[] = [];
  const upload = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, data);
    owned.push(buffer);
    return buffer;
  };
  let maps: OcclusionMaps | undefined;
  try {
    const layout = tracingLayout(device);
    maps = await OcclusionMaps.create(
      device,
      layout,
      device.createShaderModule({ code: traceSource }),
      traceSource,
    );
    const active = maps;
    const rectangle = (left: number, right: number, bottom: number, top: number, z: number) => [
      left,
      bottom,
      z,
      right,
      bottom,
      z,
      right,
      top,
      z,
      left,
      bottom,
      z,
      right,
      top,
      z,
      left,
      top,
      z,
    ];
    const results = [];
    const stride = device.limits.minUniformBufferOffsetAlignment;
    const uniform = upload(new Uint32Array((stride * 16) / 4), GPUBufferUsage.UNIFORM);
    const sums = upload(new Float32Array(8), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const readback = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    owned.push(readback);
    for (const backdrop of [false, true]) {
      // Pixel 0 spans x=-1..0, y=1..-1. Red covers u<=.55 and v<=.45.
      const front = rectangle(-10, -0.45, 0.1, 10, 0);
      const coordinates = backdrop ? [...front, ...rectangle(-10, 10, -10, 10, 0.5)] : front;
      const positions = new Float32Array((coordinates.length / 3) * 4);
      const packed = new Float32Array((coordinates.length / 3) * 12);
      for (let vertex = 0; vertex < coordinates.length / 3; vertex++) {
        const p = [...coordinates.slice(vertex * 3, vertex * 3 + 3), 1];
        positions.set(p, vertex * 4);
        packed.set(p, vertex * 12);
        packed.set([0, 0, 1, 0], vertex * 12 + 4);
        packed.set(vertex < 6 ? [0.8, 0.2, 0.1, 1] : [0.1, 0.2, 0.8, 1], vertex * 12 + 8);
      }
      const bvh = buildBvh(positions);
      const geometry = upload(packed, GPUBufferUsage.STORAGE);
      const nodes = upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE);
      const indices = upload(bvh.indices, GPUBufferUsage.STORAGE);
      for (const cameras of CAMERA_SAMPLES) {
        const data = new ArrayBuffer(stride * cameras);
        for (let camera = 0; camera < cameras; camera++) {
          const f = new Float32Array(data, camera * stride, 32);
          const u = new Uint32Array(data, camera * stride, 32);
          f.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
          f.set([0, 0, -3, 0.5], 16);
          f.set([5, 5, 5, 0], 20);
          u.set([2, 1, coordinates.length / 9, 0, 1, 1, 17, cameraFlags(3, cameras, camera)], 24);
        }
        device.queue.writeBuffer(uniform, 0, data);
        active.bind({ geometry, nodes, indices, sums, uniform }, stride, 1, 2, 1, cameras);
        const prepared = await active.prepare(
          `${backdrop}:${cameras}`,
          new Uint8Array(data, 0, 128),
          1,
          null,
          () => true,
        );
        if (prepared?.passes !== cameras)
          throw new Error('Camera hits did not receive independent shadow passes');
        const expected = [0, 0, 0, 0, 0, 0];
        let frontHits = 0;
        for (let camera = 0; camera < cameras; camera++) {
          const [x, y] = cameraOffset(cameras, camera);
          const frontHit = x <= 0.55 && y <= 0.45;
          if (frontHit) frontHits++;
          for (let pixel = 0; pixel < 2; pixel++) {
            const map = await active.read(pixel, 0, camera);
            const shouldHit = backdrop || (pixel === 0 && frontHit);
            if (map.valid !== shouldHit)
              throw new Error(
                `Incorrect subpixel coverage ${backdrop}/${cameras}/${camera}/${pixel}`,
              );
            const rgb = map.valid ? map.radiance : [0.025, 0.03, 0.04];
            if (pixel === 0 && frontHit && (rgb[0] as number) <= 2 * (rgb[2] as number))
              throw new Error('Front red sample used another surface lighting');
            if (backdrop && pixel === 1 && (rgb[2] as number) <= 2 * (rgb[0] as number))
              throw new Error('Background blue sample used another surface lighting');
            for (let channel = 0; channel < 3; channel++)
              expected[pixel * 3 + channel] =
                (expected[pixel * 3 + channel] as number) + (rgb[channel] as number) / cameras;
          }
        }
        if (frontHits !== { 1: 0, 4: 1, 9: 2, 16: 4 }[cameras])
          throw new Error('Grid did not cover analytical edge');
        for (let round = 0; round < 2; round++) {
          for (let camera = 0; camera < cameras; camera++)
            new Uint32Array(data, camera * stride, 32)[27] = round;
          device.queue.writeBuffer(uniform, 0, data);
          const encoder = device.createCommandEncoder();
          for (let camera = 0; camera < cameras; camera++) {
            const pass = encoder.beginComputePass();
            pass.setPipeline(active.trace);
            pass.setBindGroup(0, active.groups[camera] as GPUBindGroup);
            pass.dispatchWorkgroups(1);
            pass.end();
          }
          for (let camera = 0; camera < cameras; camera++)
            active.encodeCombine(encoder, round, 0, null, camera);
          encoder.copyBufferToBuffer(sums, 0, readback, 0, 32);
          device.queue.submit([encoder.finish()]);
          await readback.mapAsync(GPUMapMode.READ);
          try {
            const actual = new Float32Array(readback.getMappedRange());
            for (let pixel = 0; pixel < 2; pixel++) {
              if (actual[pixel * 4 + 3] !== round + 1)
                throw new Error('Camera resolve changed diffuse sample count');
              for (let channel = 0; channel < 3; channel++)
                if (
                  Math.abs(
                    (actual[pixel * 4 + channel] as number) / (round + 1) -
                      (expected[pixel * 3 + channel] as number),
                  ) > 2e-6
                )
                  throw new Error('Camera lighting was not averaged in linear RGB');
            }
          } finally {
            readback.unmap();
          }
        }
        results.push({ backdrop, cameras, frontHits, passes: prepared.passes });
      }
    }
    return results;
  } finally {
    maps?.dispose();
    for (const buffer of owned) buffer.destroy();
    device.destroy();
  }
}
