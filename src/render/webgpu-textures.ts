import type { GeometryBuffers } from '../geometry/types.js';
import {
  type TextureImages,
  type TextureRun,
  textureDrawRuns,
  textureMipmaps,
} from './texture-images.js';
import { RenderError } from './types.js';
import { WEBGPU_ENVIRONMENT_SHADER } from './webgpu-environment-shader.js';

export const WEBGPU_TEXTURE_SHADER = WEBGPU_ENVIRONMENT_SHADER.replace(
  'const PI=3.141592653589793;',
  `struct TextureState {transform:vec4<f32>,enabled:vec4<f32>}
 @group(1) @binding(0) var baseImage:texture_2d<f32>;
 @group(1) @binding(1) var baseSampler:sampler;
 @group(1) @binding(2) var<uniform> textureState:TextureState;
 const PI=3.141592653589793;`,
).replace(
  'let base=select(nativeTint(vertex.color.rgb,vertex.weight.zw),vertex.base.xyz,vertex.surface.w>0.5);',
  `var base=select(nativeTint(vertex.color.rgb,vertex.weight.zw),vertex.base.xyz,vertex.surface.w>0.5);
 if(textureState.enabled.x>0.0){let uv=vertex.weight.xy*textureState.transform.xy+textureState.transform.zw;
 base*=textureSample(baseImage,baseSampler,vec2<f32>(uv.x,1.0-uv.y)).rgb;}`,
);
interface BoundRun extends TextureRun {
  group: GPUBindGroup;
}
interface Plan {
  runs: BoundRun[];
  buffers: GPUBuffer[];
}
export class WebGPUTextures {
  readonly layout: GPUBindGroupLayout;
  readonly fallback: GPUBindGroup;
  private readonly textures = new Map<string, GPUTexture>();
  private readonly samplers = new Map<string, GPUSampler>();
  private readonly permanent: GPUBuffer[] = [];
  private accepted: Plan = { runs: [], buffers: [] };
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
  prepare(geometry: GeometryBuffers): Plan {
    const runs = textureDrawRuns(geometry, this.images);
    const buffers: GPUBuffer[] = [];
    const groups = new Map<string, GPUBindGroup>();
    try {
      return {
        buffers,
        runs: runs.map((run) => {
          let group = groups.get(run.key);
          if (!group) {
            group = run.texture ? this.binding(run, buffers) : this.fallback;
            groups.set(run.key, group);
          }
          return { ...run, group };
        }),
      };
    } catch (error) {
      for (const buffer of buffers) buffer.destroy();
      throw error;
    }
  }
  commit(plan: Plan): void {
    for (const buffer of this.accepted.buffers) buffer.destroy();
    this.accepted = plan;
  }
  discard(plan: Plan): void {
    for (const buffer of plan.buffers) buffer.destroy();
  }
  draw(pass: GPURenderPassEncoder): void {
    for (const run of this.accepted.runs) {
      pass.setBindGroup(1, run.group);
      pass.draw(run.count, 1, run.first, 0);
    }
  }
  dispose(): void {
    for (const buffer of this.accepted.buffers) buffer.destroy();
    this.accepted = { runs: [], buffers: [] };
    for (const buffer of this.permanent.splice(0)) buffer.destroy();
    for (const texture of this.textures.values()) texture.destroy();
    this.textures.clear();
    this.samplers.clear();
  }
}
