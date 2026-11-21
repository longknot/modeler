// Private spike compute ABI, shared by tracing and the optional map passes.
export interface TraceResources {
  geometry: GPUBuffer;
  sums: GPUBuffer;
  uniform: GPUBuffer;
  nodes: GPUBuffer;
  indices: GPUBuffer;
  hits: GPUBuffer;
  maps: GPUBuffer;
}

export function tracingLayout(device: GPUDevice): GPUBindGroupLayout {
  return device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.COMPUTE | GPUShaderStage.VERTEX,
        buffer: { type: 'read-only-storage' },
      },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      {
        binding: 3,
        visibility: GPUShaderStage.COMPUTE,
        buffer: { type: 'uniform', minBindingSize: 128 },
      },
      { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 7, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
}

export function traceGroups(
  device: GPUDevice,
  layout: GPUBindGroupLayout,
  resources: TraceResources,
  stride: number,
  count: number,
  firstSlot = 0,
  slotStep = 1,
): GPUBindGroup[] {
  return Array.from({ length: count }, (_, slot) =>
    device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: resources.geometry } },
        { binding: 1, resource: { buffer: resources.sums } },
        {
          binding: 3,
          resource: {
            buffer: resources.uniform,
            offset: (firstSlot + slot * slotStep) * stride,
            size: 128,
          },
        },
        { binding: 4, resource: { buffer: resources.nodes } },
        { binding: 5, resource: { buffer: resources.indices } },
        { binding: 6, resource: { buffer: resources.hits } },
        { binding: 7, resource: { buffer: resources.maps } },
      ],
    }),
  );
}
