import type { GeometryBuffers } from '../geometry/types.js';
import type { SurfaceMaterial } from '../materials/index.js';
import { RenderError } from './types.js';
export interface TextureImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}
export type TextureImages = Readonly<Record<string, TextureImage>>;
export function snapshotTextureImages(value: TextureImages): TextureImages {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 16)
    throw new RenderError('RND-E008', 'Expected at most16 images');
  const result: Record<string, TextureImage> = Object.create(null);
  let pixels = 0;
  for (const [name, image] of Object.entries(value)) {
    if (
      !name ||
      name.length > 256 ||
      !image ||
      !Number.isInteger(image.width) ||
      !Number.isInteger(image.height) ||
      image.width < 1 ||
      image.height < 1 ||
      image.width > 4096 ||
      image.height > 4096 ||
      !(image.data instanceof Uint8Array) ||
      image.data.length !== image.width * image.height * 4
    )
      throw new RenderError('RND-E008', `Invalid texture image ${name}`);
    pixels += image.width * image.height;
    if (pixels > 16777216) throw new RenderError('RND-E008', 'Texture images exceed16M pixels');
    result[name] = { width: image.width, height: image.height, data: new Uint8Array(image.data) };
  }
  return result;
}
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) =>
  Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
export function textureMipmaps(image: TextureImage): readonly TextureImage[] {
  const accepted = snapshotTextureImages({ image }).image;
  if (!accepted) throw new RenderError('RND-E008', 'Invalid texture image');
  const levels: TextureImage[] = [accepted];
  let previous = accepted;
  while (previous.width > 1 || previous.height > 1) {
    const width = Math.max(1, previous.width >> 1);
    const height = Math.max(1, previous.height >> 1);
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const x0 = (x * previous.width) / width;
        const x1 = ((x + 1) * previous.width) / width;
        const y0 = (y * previous.height) / height;
        const y1 = ((y + 1) * previous.height) / height;
        const sum = [0, 0, 0];
        for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++)
          for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
            const area =
              (Math.min(x1, sx + 1) - Math.max(x0, sx)) * (Math.min(y1, sy + 1) - Math.max(y0, sy));
            for (let c = 0; c < 3; c++)
              sum[c] =
                (sum[c] ?? 0) +
                linear((previous.data[(sy * previous.width + sx) * 4 + c] ?? 0) / 255) * area;
          }
        for (let c = 0; c < 3; c++)
          data[(y * width + x) * 4 + c] = srgb((sum[c] ?? 0) / ((x1 - x0) * (y1 - y0)));
        data[(y * width + x) * 4 + 3] = 255;
      }
    previous = { width, height, data };
    levels.push(previous);
  }
  return levels;
}
export interface TextureRun {
  first: number;
  count: number;
  texture: string;
  material?: SurfaceMaterial;
  key: string;
}
// CPU height settings can distinguish material IDs without changing a draw.
function previewKey(material: SurfaceMaterial): string {
  if (!material.displacement) return JSON.stringify(material);
  const { displacement: _displacement, ...shading } = material;
  return JSON.stringify(shading);
}
export function textureDrawRuns(
  geometry: GeometryBuffers,
  images: TextureImages,
  profile: 'webgpu' | 'phong' | 'preview' = 'webgpu',
): TextureRun[] {
  const material = (triangle: number) => {
    const id = geometry.materialIds?.[triangle];
    return id === undefined || id === 0xffffffff ? undefined : geometry.materials?.[id];
  };
  if (profile === 'preview' && !geometry.materialIds) {
    const count = 3 * Math.floor(geometry.bones.length / 3);
    return count ? [{ first: 0, count, texture: '', key: '' }] : [];
  }
  const runs: TextureRun[] = [];
  const keys = new Set<string>();
  for (let t = 0; t < Math.floor(geometry.bones.length / 3); t++) {
    const m = material(t);
    const last = runs.at(-1);
    const texture = m?.texture ?? '';
    if (texture && !Object.hasOwn(images, texture))
      throw new RenderError('RND-E008', `Missing texture image ${texture}`);
    // WebGPU uses per-vertex base color. Phong binds the color per draw.
    if (texture) {
      for (let i = t * 12; i < t * 12 + 12; i += 4) {
        if (
          Math.abs(geometry.weights[i] ?? 0) > 1e6 ||
          Math.abs(geometry.weights[i + 1] ?? 0) > 1e6
        )
          throw new RenderError('RND-E008', 'Texture coordinate exceeds raster limits');
      }
    }
    // Consecutive triangles usually reference the same immutable surface.
    if (profile === 'preview' && last && last.material === m) {
      last.count += 3;
      continue;
    }
    const key =
      profile === 'preview' && m
        ? previewKey(m)
        : profile === 'phong' && m
          ? JSON.stringify([
              texture,
              m.uvScale,
              m.uvOffset,
              m.textureWrap,
              m.textureFilter,
              m.baseColor,
            ])
          : texture
            ? JSON.stringify([texture, m?.uvScale, m?.uvOffset, m?.textureWrap, m?.textureFilter])
            : '';
    if (last?.key === key) {
      last.count += 3;
      continue;
    }
    keys.add(key);
    if (keys.size > 256 || runs.length >= 4096)
      throw new RenderError('RND-E008', 'Texture draw binding limits exceeded');
    runs.push({ first: t * 3, count: 3, texture, key, ...(m ? { material: m } : {}) });
  }
  return runs;
}
