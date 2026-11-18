import type { GeometryBuffers } from '../geometry/index.js';
import { DEFAULT_SHADERS } from './shaders.js';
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

export function validateOptions(options: WebGL2BackendOptions): ShaderSources {
  if (options === null || typeof options !== 'object' || Array.isArray(options))
    invalid('Backend options must be an object');
  const { mode, features, shaderLanguage, shaders } = options;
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
  return { ...(shaders ?? DEFAULT_SHADERS) };
}

export function snapshotGeometry(
  buffers: GeometryBuffers,
  previous: GeometryBuffers | null,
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
  if (
    previous !== null &&
    equal(positions, previous.positions) &&
    equal(normals, previous.normals) &&
    equal(colors, previous.colors) &&
    equal(weights, previous.weights) &&
    equal(bones, previous.bones)
  )
    return previous;
  for (const bone of bones) {
    if (bone >= BONE_CAP)
      throw new RenderError('RND-E004', `Bone index ${bone} exceeds the ${BONE_CAP}-bone cap`);
  }
  for (const array of [positions, normals, colors, weights]) {
    for (const value of array)
      if (!Number.isFinite(value)) invalid('Geometry attributes must be finite');
  }
  for (let offset = 3; offset < positions.length; offset += 4)
    if (positions[offset] !== 1) invalid('Position W must be 1');
  return {
    positions: positions.slice(),
    normals: normals.slice(),
    colors: colors.slice(),
    weights: weights.slice(),
    bones: bones.slice(),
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

export function snapshotFrame(frame: RenderFrame): RenderFrame {
  if (frame === null || typeof frame !== 'object') invalid('Frame must be an object');
  if (frame.bones !== undefined) {
    if (!Array.isArray(frame.bones as unknown) || frame.bones.length > BONE_CAP)
      throw new RenderError('RND-E004', `Expected at most ${BONE_CAP} bone matrices`);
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
        !tuple(light.color),
    )
  )
    invalid('Light position and color must be finite vec3s');
  return {
    viewProjection: frame.viewProjection.slice(),
    ...(frame.bones === undefined ? {} : { bones: frame.bones.map((matrix) => matrix.slice()) }),
    ...(frame.cameraPosition === undefined
      ? {}
      : { cameraPosition: [...frame.cameraPosition] as const }),
    ...(lights === undefined
      ? {}
      : {
          lights: lights.map((light) => ({
            position: [...light.position] as const,
            color: [...light.color] as const,
          })),
        }),
  };
}
