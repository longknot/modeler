import { MIP_SHADER, postWGSL } from './effect-shaders.js';
import type { RasterEffects } from './effects.js';
import { RenderError } from './types.js';

function imageBinding(binding: number): GPUBindGroupLayoutEntry {
  return { binding, visibility: 2, texture: { sampleType: 'float' } };
}

export class WebGPUEffects {
  readonly sceneLayout: GPUBindGroupLayout | undefined;
  private readonly sampler: GPUSampler;
  private readonly auxiliary: GPUTexture[] = [];
  private fallback: GPUTexture | undefined;
  private postState: GPUBuffer | undefined;
  private post: GPURenderPipeline | undefined;
  private downsample: GPURenderPipeline | undefined;

  constructor(
    private device: GPUDevice,
    readonly settings: RasterEffects,
    surface: boolean,
  ) {
    this.sampler = device.createSampler({
      minFilter: 'linear',
      magFilter: 'linear',
      mipmapFilter: 'linear',
    });
    const names = Object.keys(settings.auxiliary);
    if (settings.mirror || (surface && names.length)) {
      this.sceneLayout = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: 2, sampler: {} },
          ...(settings.mirror ? [imageBinding(1)] : []),
          ...names.map((_, i) => imageBinding(i + 2)),
        ],
      });
    }
  }

  async initialize(msaa: boolean) {
    const device = this.device;
    for (const image of Object.values(this.settings.auxiliary)) {
      const { width, height } = image;
      if (Math.max(width, height) > device.limits.maxTextureDimension2D)
        throw new RenderError('RND-E008', 'Auxiliary image exceeds device limit');
      const texture = device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: 2 | 4,
      });
      this.auxiliary.push(texture);
      device.queue.writeTexture(
        { texture },
        image.data as Uint8Array<ArrayBuffer>,
        { bytesPerRow: width * 4 },
        { width, height },
      );
    }
    if (this.settings.mirror)
      this.fallback = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: 4 });
    if (!this.settings.post && !this.settings.mirror) return;
    const pipeline = async (code: string, layout: GPUPipelineLayout | 'auto') => {
      const module = device.createShaderModule({ code });
      const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
      if (errors.length)
        throw new RenderError(
          'RND-E002',
          'WGSL effect compilation failed',
          errors.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'),
        );
      return device.createRenderPipelineAsync({
        layout,
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      });
    };
    this.downsample = await pipeline(MIP_SHADER, 'auto');
    if (this.settings.post) {
      this.postState = device.createBuffer({
        size: this.settings.withInputs ? 272 : 16,
        usage: 64 | 8,
      });
      const layout = device.createBindGroupLayout({
        entries: [
          imageBinding(0),
          { binding: 1, visibility: 2, sampler: {} },
          { binding: 2, visibility: 2, texture: { sampleType: 'depth', multisampled: msaa } },
          { binding: 3, visibility: 2, buffer: { type: 'uniform' } },
          ...this.auxiliary.map((_, i) => imageBinding(i + 4)),
        ],
      });
      this.post = await pipeline(
        postWGSL(this.settings, msaa),
        device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      );
    }
  }

  private maps(first: number) {
    return this.auxiliary.map((texture, i) => ({
      binding: i + first,
      resource: texture.createView(),
    }));
  }
  group(mirror?: GPUTexture) {
    if (!this.sceneLayout) return;
    const image = mirror ?? this.fallback;
    return this.device.createBindGroup({
      layout: this.sceneLayout,
      entries: [
        { binding: 0, resource: this.sampler },
        ...(image ? [{ binding: 1, resource: image.createView() }] : []),
        ...this.maps(2),
      ],
    });
  }
  private fullscreen(
    encoder: GPUCommandEncoder,
    pipeline: GPURenderPipeline,
    view: GPUTextureView,
    input: GPUTextureView,
    extra: GPUBindGroupEntry[] = [],
  ) {
    const group = this.device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: input }, { binding: 1, resource: this.sampler }, ...extra],
    });
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
  }
  mipmaps(encoder: GPUCommandEncoder, texture: GPUTexture) {
    if (!this.downsample) return;
    const view = (level: number) => texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
    for (let i = 1; i < texture.mipLevelCount; i++)
      this.fullscreen(encoder, this.downsample, view(i), view(i - 1));
  }
  finish(
    encoder: GPUCommandEncoder,
    scene: GPUTexture,
    depth: GPUTexture,
    output: GPUTexture,
    time: number,
    inputs?: Float32Array,
  ) {
    if (!this.post || !this.postState) return;
    this.mipmaps(encoder, scene);
    const state = new Float32Array(this.settings.withInputs ? 68 : 1);
    state[0] = time;
    if (inputs && this.settings.withInputs) state.set(inputs, 4);
    this.device.queue.writeBuffer(this.postState, 0, state);
    this.fullscreen(encoder, this.post, output.createView(), scene.createView(), [
      { binding: 2, resource: depth.createView() },
      { binding: 3, resource: { buffer: this.postState } },
      ...this.maps(4),
    ]);
  }
  dispose() {
    for (const texture of this.auxiliary.splice(0)) texture.destroy();
    this.fallback?.destroy();
    this.fallback = undefined;
    this.postState?.destroy();
    this.postState = undefined;
  }
}
