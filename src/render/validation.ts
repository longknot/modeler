import type { GeometryBuffers } from '../geometry/index.js';
import { equalMaterialData, snapshotMaterialData } from '../geometry/materials.js';
import { equalPrimitives, snapshotPrimitives } from '../geometry/primitives.js';
import { LEGACY_MATERIAL_ID } from '../materials/index.js';
import { DEFAULT_SHADERS } from './shaders.js';
import type { BackendCapabilities } from './types.js';
import {
  BONE_CAP,
  MAX_LIGHTS,
  RenderError,
  type RenderFrame,
  type ShaderSources,
  type WebGL2BackendOptions,
} from './types.js';

function invalid(message: string): never {
  throw new RenderError('RND-E008', message);
}

export function validateSurfaceShader(source: unknown, conflict: boolean): void {
  if (source === undefined) return;
  if (typeof source !== 'string' || !source.trim()) invalid('Expected a nonblank surface shader');
  if (conflict)
    throw new RenderError(
      'RND-E006',
      'Surface shading is incompatible with raw shaders and HDR environments',
    );
}

export function validateOptions(options: WebGL2BackendOptions): ShaderSources {
  if (options === null || typeof options !== 'object' || Array.isArray(options))
    invalid('Backend options must be an object');
  const { mode, features, shaderLanguage, shaders, materialPreview } = options;
  validateSurfaceShader(
    options.surfaceShader,
    shaders !== undefined || options.environmentMap !== undefined,
  );
  if (materialPreview !== undefined && typeof materialPreview !== 'boolean')
    invalid('Expected boolean materialPreview');
  if (options.environmentMap !== undefined && (materialPreview || shaders !== undefined))
    throw new RenderError(
      'RND-E006',
      'Environment maps require built-in shading without studio lighting',
    );
  if (materialPreview && shaders !== undefined)
    throw new RenderError('RND-E006', 'Material preview requires the built-in shader');
  if (mode !== undefined && typeof mode !== 'string') invalid('Mode must be a string');
  if (shaderLanguage !== undefined && typeof shaderLanguage !== 'string')
    invalid('Shader language must be a string');
  if (
    features !== undefined &&
    (!Array.isArray(features) ||
      Array.from(features).some((feature) => typeof feature !== 'string'))
  )
    invalid('Features must be an array of strings');
  if (
    shaders !== undefined &&
    (shaders === null ||
      typeof shaders !== 'object' ||
      typeof shaders.vertex !== 'string' ||
      typeof shaders.fragment !== 'string')
  )
    invalid('Shader sources must be strings');
  if (
    (mode !== undefined && mode !== 'raster') ||
    (features !== undefined && features.length > 0) ||
    (shaderLanguage !== undefined && shaderLanguage !== 'glsl-es-300')
  ) {
    throw new RenderError(
      'RND-E006',
      'WebGL2 supports raster mode without optional features, using glsl-es-300',
    );
  }
  if (options.images !== undefined && shaders !== undefined)
    throw new RenderError('RND-E006', 'Material images require the built-in WebGL2 shaders');
  return { ...(shaders ?? DEFAULT_SHADERS) };
}

export function snapshotGeometry(
  buffers: GeometryBuffers,
  previous: GeometryBuffers | null,
  maxBones = BONE_CAP,
): GeometryBuffers {
  const validated = validateGeometry(buffers, previous, maxBones);
  if (validated === previous) return previous;
  return {
    ...validated,
    positions: validated.positions.slice(),
    normals: validated.normals.slice(),
    colors: validated.colors.slice(),
    weights: validated.weights.slice(),
    bones: validated.bones.slice(),
  };
}

/** For synchronous consumers only. Attribute arrays still belong to the caller. */
export function validateGeometry(
  buffers: GeometryBuffers,
  previous: GeometryBuffers | null,
  maxBones = BONE_CAP,
): GeometryBuffers {
  if (buffers === null || typeof buffers !== 'object')
    invalid('Geometry must contain typed attribute arrays');
  const { positions, normals, colors, weights, bones } = buffers;
  if (
    !(positions instanceof Float32Array) ||
    !(normals instanceof Float32Array) ||
    !(colors instanceof Float32Array) ||
    !(weights instanceof Float32Array) ||
    !(bones instanceof Uint16Array)
  )
    invalid('Geometry requires Float32 attributes and Uint16 bone indices');
  const count = positions.length / 4;
  if (
    !Number.isInteger(count) ||
    normals.length !== count * 3 ||
    colors.length !== count * 4 ||
    weights.length !== count * 4 ||
    bones.length !== count
  )
    invalid('Geometry attribute tuple counts must match');
  let primitives: ReturnType<typeof snapshotPrimitives>;
  try {
    primitives = snapshotPrimitives(buffers.primitives, Math.floor(count / 3));
  } catch (error) {
    invalid(error instanceof Error ? error.message : 'Invalid primitive metadata');
  }
  let materialData: ReturnType<typeof snapshotMaterialData>;
  try {
    materialData = snapshotMaterialData(buffers, count / 3, primitives);
  } catch (error) {
    invalid(error instanceof Error ? error.message : 'Invalid material data');
  }
  for (const primitive of primitives ?? []) {
    if (primitive.bone >= maxBones)
      throw new RenderError(
        'RND-E004',
        `Primitive bone ${primitive.bone} exceeds the ${maxBones}-bone capacity`,
      );
  }
  if (
    previous !== null &&
    equalMaterialData(materialData, previous) &&
    equalPrimitives(primitives, previous.primitives) &&
    equal(positions, previous.positions) &&
    equal(normals, previous.normals) &&
    equal(colors, previous.colors) &&
    equal(weights, previous.weights) &&
    equal(bones, previous.bones)
  )
    return previous;
  for (const bone of bones) {
    if (bone >= maxBones)
      throw new RenderError('RND-E004', `Bone index ${bone} exceeds the ${maxBones}-bone capacity`);
  }
  for (const array of [positions, normals, colors, weights]) {
    for (const value of array)
      if (!Number.isFinite(value)) invalid('Geometry attributes must be finite');
  }
  for (let offset = 3; offset < positions.length; offset += 4)
    if (positions[offset] !== 1) invalid('Position W must be 1');
  return {
    ...materialData,
    positions,
    normals,
    colors,
    weights,
    bones,
    ...(primitives === undefined ? {} : { primitives }),
  };
}

function equal(left: Float32Array | Uint16Array, right: Float32Array | Uint16Array): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++)
    if (!Object.is(left[index], right[index])) return false;
  return true;
}

function finiteMatrix(matrix: Float32Array): boolean {
  return matrix instanceof Float32Array && matrix.length === 16 && matrix.every(Number.isFinite);
}

function tuple(value: readonly number[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    [value[0], value[1], value[2]].every(Number.isFinite)
  );
}

export function snapshotFrame(frame: RenderFrame, maxBones = BONE_CAP): RenderFrame {
  if (frame === null || typeof frame !== 'object') invalid('Frame must be an object');
  const inputs = frame.shaderInputs;
  if (
    inputs !== undefined &&
    (!(inputs instanceof Float32Array) || inputs.length !== 64 || !inputs.every(Number.isFinite))
  )
    invalid('Expected 16 finite vec4 shader inputs');
  const time = frame.time;
  if (
    time !== undefined &&
    (typeof time !== 'number' || time < 0 || !Number.isFinite(Math.fround(time)))
  )
    invalid('Frame time must be finite, nonnegative and representable as float32');
  if (frame.bones !== undefined) {
    if (!Array.isArray(frame.bones as unknown) || frame.bones.length > maxBones)
      throw new RenderError('RND-E004', `Expected at most ${maxBones} bone matrices`);
    for (const matrix of frame.bones) {
      if (!(matrix instanceof Float32Array) || matrix.length !== 16)
        throw new RenderError('RND-E004', 'Bone matrices must be Float32 mat4s');
      if (!finiteMatrix(matrix)) invalid('Bone matrices must be finite');
    }
  }
  if (!finiteMatrix(frame.viewProjection)) invalid('View-projection must be a finite Float32 mat4');
  if (frame.cameraPosition !== undefined && !tuple(frame.cameraPosition))
    invalid('Camera position must be a finite vec3');
  if (frame.lights !== undefined && !Array.isArray(frame.lights as unknown))
    invalid('Lights must be an array');
  const lights = frame.lights?.slice(0, MAX_LIGHTS);
  if (
    lights !== undefined &&
    Array.from(lights).some(
      (light) =>
        light === null ||
        typeof light !== 'object' ||
        !tuple(light.position) ||
        !tuple(light.color) ||
        (light.radius !== undefined &&
          (typeof light.radius !== 'number' || !Number.isFinite(light.radius) || light.radius < 0)),
    )
  )
    invalid('Light position/color must be finite vec3s and radius finite nonnegative');
  return {
    ...(inputs ? { shaderInputs: inputs.slice() } : {}),
    ...(time === undefined ? {} : { time }),
    viewProjection: frame.viewProjection.slice(),
    ...(frame.bones === undefined ? {} : { bones: frame.bones.map((matrix) => matrix.slice()) }),
    ...(frame.cameraPosition === undefined
      ? {}
      : { cameraPosition: [...frame.cameraPosition] as const }),
    ...(lights === undefined
      ? {}
      : {
          lights: lights.map((light) => ({
            ...(light.radius === undefined ? {} : { radius: light.radius }),
            position: [...light.position] as const,
            color: [...light.color] as const,
          })),
        }),
  };
}

/** Admission is separate from validation/snapshotting so hosts may transport data. */
export function assertMaterialSupport(
  buffers: GeometryBuffers,
  capabilities: BackendCapabilities | undefined,
): void {
  if (!buffers.materialIds?.some((id) => id !== LEGACY_MATERIAL_ID)) return;
  if (
    buffers.materialIds?.some(
      (id) => id !== LEGACY_MATERIAL_ID && buffers.materials?.[id]?.texture,
    ) &&
    capabilities?.supportedMaterialTextures !== true
  )
    throw new RenderError('RND-E006', 'Backend does not support material textures');
  const models = capabilities?.supportedMaterialModels ?? [];
  if (!Array.isArray(models) || !models.every((m) => typeof m === 'string'))
    invalid('Invalid material capability metadata');
  if (capabilities?.technology === 'webgl2' && models.includes('phong-basecolor')) {
    const used = new Set(buffers.materialIds);
    for (const id of used) {
      if (id === LEGACY_MATERIAL_ID) continue;
      const m = buffers.materials?.[id];
      if (
        !m ||
        m.metallicity !== 0 ||
        m.transmission !== 0 ||
        m.ior !== 1.5 ||
        m.glossiness !== 0.5 ||
        m.emission.some((value) => value !== 0) ||
        (m.reflectivity !== 0 && Math.abs(m.reflectivity - 0.04) > Number.EPSILON)
      )
        throw new RenderError('RND-E006', 'WebGL2 Phong supports base color and textures only');
    }
    return;
  }
  if (!models.includes('surface-v1'))
    throw new RenderError('RND-E006', 'Backend does not support surface-v1 materials');
}
