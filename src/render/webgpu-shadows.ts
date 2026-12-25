import type { GeometryBuffers } from '../geometry/index.js';
import { blurWGSL, casterWGSL } from './shadow-wgsl.js';
import { BLUR_PASSES, ShadowCache, type ShadowDraw, type ShadowProfile } from './shadows.js';
import { RenderError, type RenderFrame } from './types.js';

export class WebGPUShadows {
  readonly layout: GPUBindGroupLayoutEntry[];
  private readonly dimension: '2d-array' | 'cube-array';
  readonly entries: GPUBindGroupEntry[] = [];
  private readonly resources: (GPUBuffer | GPUTexture)[] = [];
  private readonly layers: GPUTextureView[] = [];
  private readonly blurGroups: GPUBindGroup[] = [];
  private readonly destinations: GPUTextureView[] = [];
  private readonly cache: ShadowCache;
  private caster!: GPURenderPipeline;
  private casterGroup!: GPUBindGroup;
  private uniforms!: GPUBuffer;
  private depth!: GPUTextureView;
  private blur?: GPURenderPipeline;
  constructor(
    private device: GPUDevice,
    readonly profile: ShadowProfile,
  ) {
    this.cache = new ShadowCache(profile);
    this.dimension = profile.mode === 'contact' ? '2d-array' : 'cube-array';
    this.layout = [
      { binding: 4, visibility: 2, texture: { viewDimension: this.dimension } },
      { binding: 5, visibility: 2, buffer: { type: 'uniform' } },
      { binding: 6, visibility: 2, sampler: {} },
    ];
  }
  async initialize(bones: GPUBuffer) {
    const device = this.device;
    const { mode, resolution: n } = this.profile;
    const texture = (format: GPUTextureFormat, count: number) => {
      const t = device.createTexture({ size: [n, n, count], format, usage: 16 | 4 });
      this.resources.push(t);
      return t;
    };
    const count = mode === 'contact' ? 1 : 24;
    const map = texture('rgba8unorm', count);
    for (let i = 0; i < count; i++)
      this.layers.push(map.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }));
    this.depth = texture('depth24plus', 1).createView();
    this.uniforms = device.createBuffer({ size: 96, usage: 64 | 8 });
    this.resources.push(this.uniforms);
    const settings = { binding: 5, resource: { buffer: this.uniforms } };
    const image = { binding: 4, resource: map.createView({ dimension: this.dimension }) };
    const sampling = mode === 'contact' ? 'linear' : 'nearest';
    const filter = {
      binding: 6,
      resource: device.createSampler({ minFilter: sampling, magFilter: sampling }),
    };
    this.entries.push(image, settings, filter);
    const pipeline = async (code: string, cast: boolean) => {
      const module = device.createShaderModule({ code });
      const info = await module.getCompilationInfo();
      const errors = info.messages.filter((m) => m.type === 'error');
      if (errors.length)
        throw new RenderError(
          'RND-E002',
          errors.map((m) => `${m.lineNum}: ${m.message}`).join('\n'),
        );
      return device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: {
          module,
          entryPoint: 'vs',
          buffers: cast
            ? [
                {
                  arrayStride: 16,
                  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
                },
                {
                  arrayStride: 4,
                  attributes: [{ shaderLocation: 1, offset: 0, format: 'uint32' }],
                },
              ]
            : [],
        },
        fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
        ...(cast
          ? {
              depthStencil: {
                format: 'depth24plus',
                depthWriteEnabled: true,
                depthCompare: 'less-equal',
              },
            }
          : {}),
      });
    };
    this.caster = await pipeline(casterWGSL(mode), true);
    this.casterGroup = device.createBindGroup({
      layout: this.caster.getBindGroupLayout(0),
      entries: [settings, { binding: 1, resource: { buffer: bones } }],
    });
    if (mode === 'contact') {
      if (this.profile.softness > 0) {
        this.blur = await pipeline(blurWGSL, false);
        const tmp = texture('rgba8unorm', 1);
        this.destinations.push(tmp.createView(), this.layers[0] as GPUTextureView);
        for (const input of [
          image,
          { binding: 4, resource: tmp.createView({ dimension: '2d-array' }) },
        ]) {
          this.blurGroups.push(
            device.createBindGroup({
              layout: this.blur.getBindGroupLayout(0),
              entries: [settings, filter, input],
            }),
          );
        }
      }
    }
  }
  update(
    encoder: GPUCommandEncoder,
    frame: RenderFrame,
    geometry: GeometryBuffers[],
    draw: (pass: GPURenderPassEncoder, layer: number, range: ShadowDraw) => void,
  ) {
    if (!geometry.some((mesh) => mesh.bones.length)) {
      this.invalidate();
      return;
    }
    this.cache.update(geometry, frame, (data, faces) => {
      this.device.queue.writeBuffer(this.uniforms, 0, data);
      const white = this.profile.mode === 'contact' ? 0 : 1;
      const color = (view: GPUTextureView): GPURenderPassColorAttachment => ({
        view,
        loadOp: 'clear',
        storeOp: 'store',
        clearValue: [white, white, white, white],
      });
      for (const [i, ranges] of faces.entries()) {
        const pass = encoder.beginRenderPass({
          colorAttachments: [color(this.layers[i] as GPUTextureView)],
          depthStencilAttachment: {
            view: this.depth,
            depthClearValue: 1,
            depthLoadOp: 'clear',
            depthStoreOp: 'discard',
          },
        });
        pass.setPipeline(this.caster);
        pass.setBindGroup(0, this.casterGroup);
        for (const range of ranges) if (range.count) draw(pass, i, range);
        pass.end();
      }
      if (this.blur)
        for (let i = 0; i < BLUR_PASSES; i++) {
          const pass = encoder.beginRenderPass({
            colorAttachments: [color(this.destinations[i % 2] as GPUTextureView)],
          });
          pass.setPipeline(this.blur);
          pass.setBindGroup(0, this.blurGroups[i % 2] as GPUBindGroup);
          pass.draw(3, 1, 0, i);
          pass.end();
        }
    });
  }
  invalidate() {
    this.cache.invalidate();
  }
  dispose() {
    this.invalidate();
    for (const item of this.resources.splice(0)) item.destroy();
  }
}
