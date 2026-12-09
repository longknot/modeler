export async function photonIndexProbe(device) {
  const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
  const { buildPhotonIndex, flatPhotonGather } = await import(
    '/src/render/pathtracer/photon-data.ts'
  );
  const raw = Float32Array.from([
    -0.01, 0, -0.02, 1, 0, 1, 0, 0, 2, 3, 4, 0, -0.12, 0, 0.04, 2, 0, 1, 0, 0, 5, 1, 2, 0, 0.1, 0,
    -0.1, 1, 0, 1, 0, 0, 1, 2, 3, 0, -0.02, 0, -0.01, 1, 0, -1, 0, 0, 900, 900, 900, 0, 0, 0.1, 0,
    1, 0, 1, 0, 0, 900, 900, 900, 0, 3, 0, -4, 1, 0, 1, 0, 0, 900, 900, 900, 0,
  ]);
  const cache = buildPhotonIndex(raw, 0.2, new Float32Array(0), 4);
  const owned = [];
  const buffer = (data, usage) => {
    const b = device.createBuffer({
      size: Math.max(16, data.byteLength),
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(b, 0, data);
    owned.push(b);
    return b;
  };
  try {
    const module = device.createShaderModule({
      code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn indexProbe(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=3u){return;}var position=vec3<f32>(0);if(id.x==1u){position=vec3<f32>(-.05,0,-.05);}if(id.x==2u){position=vec3<f32>(.19999999,0,0);}
 let s=Surface(position,vec3<f32>(0,1,0),vec3<f32>(0,1,0),vec3<f32>(1),true,0u);
 accumulation[id.x]=vec4<f32>(photonIrradiance(s,1u+id.x),1);
}`,
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'indexProbe', constants: { PHOTON_MAPPING: 1 } },
    });
    const output = buffer(new Float32Array(12), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const index = buffer(cache.data, GPUBufferUsage.STORAGE);
    const read = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    owned.push(read);
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 1, resource: { buffer: output } },
        { binding: 10, resource: { buffer: index } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(3);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, 48);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange()).slice();
    read.unmap();
    const positions = [
      [0, 0, 0],
      [-0.05, 0, -0.05],
      [0.19999999, 0, 0],
    ];
    for (let i = 0; i < 3; i++) {
      const expected = flatPhotonGather(raw, positions[i], [0, 1, 0], 0.2, i + 1);
      for (let k = 0; k < 3; k++)
        if (Math.abs(values[i * 4 + k] - expected[k]) > Math.max(1e-5, expected[k] * 2e-5))
          throw Error(
            'GPU cell/hash/plane/normal/depth gather differs from independent flat oracle',
          );
    }
  } finally {
    for (const b of owned) b.destroy();
  }
  return 'negative cells/depth/normal/plane/index versus flat oracle PASS';
}
