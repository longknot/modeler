import type { GeometryBuffers } from '../geometry/types.js';
import type { SurfaceMaterial } from '../materials/index.js';

const rowBytes = 48;
export interface TrianglePipeline {
  readonly pipeline: GPURenderPipeline;
  readonly group: number;
  readonly layout: GPUBindGroupLayout;
}

export function canBindTriangleMaterials(limits: GPUSupportedLimits, groups: number): boolean {
  return (
    limits.maxStorageBuffersPerShaderStage >= 3 &&
    (limits.maxStorageBuffersInVertexStage ?? limits.maxStorageBuffersPerShaderStage) >= 3 &&
    limits.maxBindGroups >= groups &&
    limits.maxVertexBuffers >= 5 &&
    limits.maxBindGroupsPlusVertexBuffers >= groups + 5
  );
}

// Append one private group so frame, texture and reflection bindings can be reused.
export async function trianglePipeline(
  device: GPUDevice,
  layouts: GPUBindGroupLayout[],
  create: (layout: GPUPipelineLayout, group: number) => Promise<GPURenderPipeline>,
): Promise<TrianglePipeline | undefined> {
  device.pushErrorScope('out-of-memory');
  device.pushErrorScope('validation');
  let result: TrianglePipeline | undefined;
  try {
    const layout = device.createBindGroupLayout({
      entries: [0, 1].map((binding) => ({
        binding,
        visibility: 1,
        buffer: { type: 'read-only-storage' as const },
      })),
    });
    const pipeline = await create(
      device.createPipelineLayout({ bindGroupLayouts: [...layouts, layout] }),
      layouts.length,
    );
    result = { pipeline, group: layouts.length, layout };
  } catch {
    // The expanded studio pipeline has already been validated.
  } finally {
    const errors = await Promise.all([device.popErrorScope(), device.popErrorScope()]);
    if (errors.some(Boolean)) result = undefined;
  }
  return result;
}

export function triangleMaterials(geometry: GeometryBuffers, limits: GPUSupportedLimits) {
  const { materials, materialIds } = geometry;
  if (!materials || !materialIds) return;
  const bytes = (materials.length + 1) * rowBytes;
  const max = Math.min(limits.maxBufferSize, limits.maxStorageBufferBindingSize);
  if (
    bytes > max ||
    materialIds.byteLength > max ||
    bytes + materialIds.byteLength >= geometry.bones.length * rowBytes
  )
    return;
  const table = new Float32Array(bytes / 4);
  writeMaterial(table, 0, undefined);
  for (let i = 0; i < materials.length; i++) writeMaterial(table, (i + 1) * 12, materials[i]);
  return { table, materialIds };
}

// Shared by the expanded vertex stream and triangle lookup. No CPU-only metadata.
export function writeMaterial(
  out: Float32Array,
  offset: number,
  material: SurfaceMaterial | undefined,
) {
  if (!material) {
    out.set([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1.5, 0], offset);
    return;
  }
  out.set(material.baseColor, offset);
  out[offset + 3] = material.reflectivity;
  out.set(material.emission, offset + 4);
  out[offset + 7] = material.metallicity;
  out[offset + 8] = material.glossiness;
  out[offset + 9] = material.transmission;
  out[offset + 10] = material.ior;
  out[offset + 11] = 1;
}
