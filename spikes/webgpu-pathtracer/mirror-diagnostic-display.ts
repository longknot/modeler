import display from './display.wgsl?raw';
/** Offscreen display probe: independent of headless browser canvas compositing. */
export async function checkMirrorDiagnosticDisplay(device: GPUDevice) {
  const module = device.createShaderModule({ code: display });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
  });
  const sums = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const dimensions = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const read = device.createBuffer({
    size: 256,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const target = device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    device.queue.writeBuffer(sums, 0, new Float32Array([1, 0.25, 0, 1]));
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: sums } },
        { binding: 1, resource: { buffer: dimensions } },
      ],
    });
    const results: number[][] = [];
    for (const frequency of [0, 1]) {
      device.queue.writeBuffer(dimensions, 0, new Uint32Array([1, 1, frequency, 0]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: target.createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: [0, 0, 0, 1],
          },
        ],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: 256 }, [1, 1]);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      results.push(Array.from(new Uint8Array(read.getMappedRange().slice(0, 4))));
      read.unmap();
    }
    if (
      results[1]?.[0] !== 255 ||
      Math.abs((results[1]?.[1] ?? 0) - 137) > 1 ||
      results[1]?.[2] !== 0 ||
      Math.abs((results[0]?.[0] ?? 0) - 208) > 1
    )
      throw Error(`Frequency/beauty display conversion failed: ${JSON.stringify(results)}`);
    return results;
  } finally {
    sums.destroy();
    dimensions.destroy();
    read.destroy();
    target.destroy();
  }
}
