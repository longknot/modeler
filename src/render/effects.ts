import { type TextureImages, snapshotTextureImages } from './texture-images.js';
import {
  type PlanarReflectionOptions,
  RenderError,
  type RenderFrame,
  type WebGL2BackendOptions,
  type WebGPUBackendOptions,
} from './types.js';

export type Mirror = Required<PlanarReflectionOptions>;
export interface RasterEffects {
  readonly withInputs?: boolean;
  readonly mirror: Mirror | undefined;
  readonly post: string | undefined;
  readonly auxiliary: TextureImages;
}
function invalid(message: string): never {
  throw new RenderError('RND-E008', message);
}
function reflection(input: PlanarReflectionOptions): Mirror {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(
      (k) => !['plane', 'resolutionScale', 'roughness', 'strength'].includes(k),
    )
  )
    invalid('Invalid planar reflection settings');
  const { plane = [0, 1, 0, 0], resolutionScale = 0.5, roughness = 0.25, strength = 0.35 } = input;
  if (!Array.isArray(plane) || plane.length !== 4 || !Array.from(plane).every(Number.isFinite))
    invalid('Expected a finite plane');
  const [x, y, z, d] = plane;
  const length = Math.hypot(x, y, z);
  if (!Number.isFinite(length) || length < 1e-6 || Math.abs(d / length) > 1e12)
    invalid('Invalid reflection plane');
  if (
    ![resolutionScale, roughness, strength].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
    resolutionScale < 0.125
  )
    invalid('Invalid reflection scale, roughness or strength');
  return {
    plane: [x / length, y / length, z / length, d / length],
    resolutionScale,
    roughness,
    strength,
  };
}
export function rasterEffects(
  options: WebGL2BackendOptions | WebGPUBackendOptions,
): RasterEffects | undefined {
  const { planarReflection, postShader: post, auxiliaryImages } = options;
  const mirror =
    planarReflection === undefined || planarReflection === false
      ? undefined
      : reflection(planarReflection);
  if (post !== undefined && (typeof post !== 'string' || !post.trim()))
    invalid('Expected a nonblank post shader');
  const auxiliary = auxiliaryImages === undefined ? {} : snapshotTextureImages(auxiliaryImages);
  const names = Object.keys(auxiliary);
  if (names.length > 4 || names.some((n) => !/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(n)))
    invalid('Expected up to four auxiliary image identifiers');
  if (!mirror && !post && !names.length) return;
  if (
    options.environmentMap !== undefined ||
    ('shaders' in options && options.shaders !== undefined) ||
    ('shader' in options && options.shader !== undefined)
  )
    throw new RenderError('RND-E006', 'Effects require native shading without an environment map');
  if (names.length && !options.surfaceShader && !post)
    throw new RenderError('RND-E006', 'Auxiliary images require a surface or post shader');
  return { mirror, post, auxiliary };
}

// Compose the world-space reflection on the right of the column-major VP.
// Geometry, lights and shadow coordinates stay in the original world.
export function reflectedFrame(frame: RenderFrame, { plane: [x, y, z, d] }: Mirror): RenderFrame {
  const m = frame.viewProjection;
  const projection = m.slice();
  for (let row = 0; row < 4; row++) {
    const a = m[row] ?? 0;
    const b = m[row + 4] ?? 0;
    const c = m[row + 8] ?? 0;
    const k = 2 * (a * x + b * y + c * z);
    projection[row] = a - k * x;
    projection[row + 4] = b - k * y;
    projection[row + 8] = c - k * z;
    projection[row + 12] = (m[row + 12] ?? 0) - k * d;
  }
  const [a, b, c] = frame.cameraPosition ?? [0, 0, 0];
  const k = 2 * (a * x + b * y + c * z + d);
  return {
    ...frame,
    viewProjection: projection,
    cameraPosition: [a - k * x, b - k * y, c - k * z],
  };
}
export function mipCount(width: number, height: number) {
  return Math.floor(Math.log2(Math.max(width, height))) + 1;
}
