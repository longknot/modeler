import type { GeometryBuffers } from '../geometry/types.js';
import { visibility } from './frustum.js';
import {
  type TextureImages,
  type TextureRun,
  textureDrawRuns,
  textureMipmaps,
} from './texture-images.js';
import { RenderError } from './types.js';

export const TEXTURE_WGSL = `
struct TextureState {transform:vec4<f32>,enabled:vec4<f32>}
@group(1) @binding(0) var baseImage:texture_2d<f32>;
@group(1) @binding(1) var baseSampler:sampler;
@group(1) @binding(2) var<uniform> textureState:TextureState;
fn sampleBaseColor(base:vec3<f32>,coordinates:vec2<f32>)->vec3<f32>{
 if(textureState.enabled.x>0.0){
   let uv=coordinates*textureState.transform.xy+textureState.transform.zw;
   return base*textureSample(baseImage,baseSampler,vec2<f32>(uv.x,1.0-uv.y)).rgb;
 }
 return base;
}
`;

export interface TexturePlan {
  draw(
    pass: GPURenderPassEncoder,
    projection: Float32Array,
    bones: readonly Float32Array[] | undefined,
  ): void;
  dispose(): void;
}

/** One immutable image set per backend. Each geometry owns its draw bindings. */
export class WebGPUTextures {
  readonly layout: GPUBindGroupLayout;
  readonly fallback: GPUBindGroup;
  private readonly textures = new Map<string, GPUTexture>();
  private readonly samplers = new Map<string, GPUSampler>();
  private readonly permanent: GPUBuffer[] = [];
  constructor(
    private readonly device: GPUDevice,
    private readonly images: TextureImages,
  ) {
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 2, texture: { sampleType: 'float', viewDimension: '2d' } },
        { binding: 1, visibility: 2, sampler: { type: 'filtering' } },
        { binding: 2, visibility: 2, buffer: { type: 'uniform' } },
      ],
    });
    try {
      const white = { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) };
      for (const [name, image] of [['', white], ...Object.entries(images)] as const) {
        if (Math.max(image.width, image.height) > device.limits.maxTextureDimension2D)
          throw new RenderError('RND-E008', `Texture exceeds device dimensions: ${name}`);
        const levels = textureMipmaps(image);
        const texture = device.createTexture({
          label: `material-image:${name}`,
          size: [image.width, image.height, 1],
          format: 'rgba8unorm-srgb',
          usage: 2 | 4,
          mipLevelCount: levels.length,
        });
        this.textures.set(name, texture);
        for (const [mipLevel, level] of levels.entries()) {
          device.queue.writeTexture(
            { texture, mipLevel },
            level.data as Uint8Array<ArrayBuffer>,
            { bytesPerRow: level.width * 4, rowsPerImage: level.height },
            [level.width, level.height, 1],
          );
        }
      }
      this.fallback = this.binding({ first: 0, count: 0, texture: '', key: '' }, this.permanent);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  private texture(name: string): GPUTexture {
    const texture = this.textures.get(name);
    if (!texture) throw new RenderError('RND-E008', `Missing texture ${name}`);
    return texture;
  }
  private binding(run: TextureRun, buffers: GPUBuffer[]): GPUBindGroup {
    const m = run.material;
    const wrap = m?.textureWrap ?? 'repeat';
    const filter = m?.textureFilter ?? 'linear';
    const key = `${wrap}:${filter}`;
    let sampler = this.samplers.get(key);
    if (!sampler) {
      sampler = this.device.createSampler({
        addressModeU: wrap === 'clamp' ? 'clamp-to-edge' : 'repeat',
        addressModeV: wrap === 'clamp' ? 'clamp-to-edge' : 'repeat',
        magFilter: filter,
        minFilter: filter,
        mipmapFilter: filter,
      });
      this.samplers.set(key, sampler);
    }
    const buffer = this.device.createBuffer({
      label: 'material-texture-binding',
      size: 32,
      usage: 64 | 8,
    });
    buffers.push(buffer);
    this.device.queue.writeBuffer(
      buffer,
      0,
      new Float32Array([
        ...(m?.uvScale ?? [1, 1]),
        ...(m?.uvOffset ?? [0, 0]),
        run.texture ? 1 : 0,
        0,
        0,
        0,
      ]),
    );
    return this.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: this.texture(run.texture).createView() },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer } },
      ],
    });
  }
  prepare(geometry: GeometryBuffers): TexturePlan {
    const runs = textureDrawRuns(geometry, this.images);
    const buffers: GPUBuffer[] = [];
    const groups = new Map<string, GPUBindGroup>();
    const dispose = () => {
      for (const buffer of buffers.splice(0)) buffer.destroy();
    };
    try {
      const bound = runs.map((run) => {
        let group = groups.get(run.key);
        if (!group) {
          group = run.texture ? this.binding(run, buffers) : this.fallback;
          groups.set(run.key, group);
        }
        return { first: run.first, count: run.count, group };
      });
      const visible = visibility(geometry, bound);
      return {
        dispose,
        draw(pass, projection, bones) {
          for (const run of visible(projection, bones)) {
            pass.setBindGroup(1, run.group);
            pass.draw(run.count, 1, run.first, 0);
          }
        },
      };
    } catch (error) {
      dispose();
      throw error;
    }
  }
  dispose(): void {
    for (const buffer of this.permanent.splice(0)) buffer.destroy();
    for (const texture of this.textures.values()) texture.destroy();
    this.textures.clear();
    this.samplers.clear();
  }
}
