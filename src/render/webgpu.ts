/// <reference types="@webgpu/types" />

import { type AcceptedEnvironmentMap, snapshotEnvironmentMap } from '../environment/index.js';
import type { GeometryBuffers } from '../geometry/index.js';
import { LEGACY_MATERIAL_ID } from '../materials/index.js';
import { packedBones, requiredBones, storageBoneCapacity } from './bones.js';
import { type RasterEffects, mipCount, rasterEffects, reflectedFrame } from './effects.js';
import { type RasterEnvironment, prepareRasterEnvironment } from './environment-lighting.js';
import { type Visibility, plainVisibility } from './frustum.js';
import { type ShadowProfile, shadowOptions } from './shadows.js';
import { type TextureImages, snapshotTextureImages } from './texture-images.js';
import {
  type BackendCapabilities,
  type DescribedRenderBackend,
  RenderError,
  type RenderFrame,
  type WebGPUBackendOptions,
} from './types.js';
import {
  assertMaterialSupport,
  snapshotFrame,
  snapshotGeometry,
  validateSurfaceShader,
} from './validation.js';
import { WebGPUEffects } from './webgpu-effects.js';
import {
  WEBGPU_ENVIRONMENT_SHADER,
  WEBGPU_TEXTURE_SHADER,
  environmentShader,
} from './webgpu-environment-shader.js';
import {
  mappedMaterialVertices,
  validateMappedFrame,
  validateMappedGeometry,
} from './webgpu-environment.js';
import {
  type TrianglePipeline,
  canBindTriangleMaterials,
  triangleMaterials,
  trianglePipeline,
} from './webgpu-materials.js';
import {
  DEFAULT_WEBGPU_SHADER,
  MATERIAL_WEBGPU_SHADER,
  PRESENT_SHADER,
  TEXTURED_STUDIO_SHADER,
  phongShader,
} from './webgpu-shaders.js';
import { WebGPUShadows } from './webgpu-shadows.js';
import { type TexturePlan, WebGPUTextures } from './webgpu-textures.js';

// Standard WebGPU usage flags, kept local so importing in Node needs no GPU globals.
const BUFFER = { MAP_READ: 1, COPY_DST: 8, VERTEX: 32, UNIFORM: 64, STORAGE: 128 };
const TEXTURE = { COPY_SRC: 1, TEXTURE_BINDING: 4, RENDER_ATTACHMENT: 16 };
const UNIFORM_BYTES = 224;
type Resource = GPUBuffer | GPUTexture;
interface Target {
  mirror?: Target;
  scene?: GPUTexture;
  width: number;
  height: number;
  color: GPUTexture;
  multisampledColor: GPUTexture | null;
  depth: GPUTexture;
}
function quiet(action: () => void): void {
  try {
    action();
  } catch {
    /* Continue releasing remaining device resources. */
  }
}

async function checkModule(module: GPUShaderModule) {
  const info = await module.getCompilationInfo();
  const diagnostics = info.messages
    .filter((message) => message.type === 'error')
    .map((message) => `${message.lineNum}:${message.linePos} ${message.message}`)
    .join('\n');
  if (diagnostics) throw new RenderError('RND-E002', 'WGSL compilation failed', diagnostics);
}

export function validateWebGPUOptions(options: WebGPUBackendOptions, withInputs = false) {
  if (options === null || typeof options !== 'object' || Array.isArray(options))
    throw new RenderError('RND-E008', 'Expected backend options object');
  const { mode, features, shaderLanguage, shader, sampleCount = 4 } = options;
  const { surfaceShader } = options;
  const effects = rasterEffects(options);
  validateSurfaceShader(
    surfaceShader,
    shader !== undefined || options.environmentMap !== undefined,
  );
  if (sampleCount !== 1 && sampleCount !== 4)
    throw new RenderError('RND-E008', 'WebGPU sampleCount must be 1 or 4');
  if (
    (options.materialPreview !== undefined && typeof options.materialPreview !== 'boolean') ||
    (mode !== undefined && typeof mode !== 'string') ||
    (shaderLanguage !== undefined && typeof shaderLanguage !== 'string') ||
    (shader !== undefined && typeof shader !== 'string') ||
    (features !== undefined &&
      (!Array.isArray(features) || Array.from(features).some((value) => typeof value !== 'string')))
  )
    throw new RenderError('RND-E008', 'Malformed WebGPU options');
  if (
    (mode !== undefined && mode !== 'raster') ||
    (features !== undefined && features.length > 0) ||
    (shaderLanguage !== undefined && shaderLanguage !== 'wgsl')
  )
    throw new RenderError('RND-E006', 'WebGPU supports raster with WGSL and no optional effects');
  if (options.materialPreview && (shader !== undefined || options.environmentMap !== undefined))
    throw new RenderError(
      'RND-E006',
      'Studio lighting requires the built-in shader without an environment map',
    );
  const images =
    options.images === undefined
      ? surfaceShader || effects?.mirror
        ? {}
        : undefined
      : snapshotTextureImages(options.images);
  if (images !== undefined && shader !== undefined)
    throw new RenderError('RND-E006', 'Textures require the built-in shader');
  let environmentMap: AcceptedEnvironmentMap | undefined;
  if (options.environmentMap !== undefined) {
    try {
      environmentMap = snapshotEnvironmentMap(options.environmentMap);
    } catch (error) {
      throw new RenderError('RND-E008', String(error));
    }
    if (shader !== undefined)
      throw new RenderError('RND-E006', 'Environment maps require the built-in WebGPU shader');
  }
  if (
    images !== undefined &&
    !environmentMap &&
    !options.materialPreview &&
    !surfaceShader &&
    !effects?.mirror
  )
    environmentMap = snapshotEnvironmentMap({
      width: 1,
      height: 1,
      pixels: new Float32Array(3),
      intensity: 0,
    });
  return {
    effects: effects && withInputs ? { ...effects, withInputs } : effects,
    surfaceInputs: withInputs && !!surfaceShader,
    surfaceShader,
    shadows: shadowOptions(options.shadows, shader !== undefined),
    preview: !environmentMap && shader === undefined,
    cull: shader === undefined,
    images,
    sampleCount,
    shader:
      images !== undefined && environmentMap
        ? WEBGPU_TEXTURE_SHADER
        : environmentMap
          ? WEBGPU_ENVIRONMENT_SHADER
          : (shader ?? DEFAULT_WEBGPU_SHADER),
    environmentMap,
  };
}

class WebGPUBackend implements DescribedRenderBackend {
  private effects?: WebGPUEffects;
  private reflected?: { uniform: GPUBuffer; group: GPUBindGroup };
  private shadows?: WebGPUShadows;
  private readonly textures: WebGPUTextures | undefined;
  private texturePlan: TexturePlan | undefined;
  private visible: Visibility = () => [];
  private available = true;
  private disposed = false;
  private readonly resources = new Set<Resource>();
  private buffers: GPUBuffer[] = [];
  private trianglePipeline: TrianglePipeline | undefined;
  private triangleBinding: { group: GPUBindGroup; table: GPUBuffer; ids: GPUBuffer } | undefined;
  private usePreview = false;
  private geometry: GeometryBuffers | null = null;
  private parts: readonly WebGPUBackend[] | null = null;
  private partSources = new Map<GeometryBuffers, WebGPUBackend>();
  private frame: RenderFrame | null = null;
  private target: Target | null = null;
  private width: number;
  private height: number;
  private boneTable: GPUBuffer | null = null;
  private boneHighWater = 1;
  private geometryBoneCount = 1;
  private uniformBytes = UNIFORM_BYTES;
  private uniform: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private pipeline: GPURenderPipeline | null = null;
  private previewPipeline: GPURenderPipeline | null = null;
  private previewGroup: GPUBindGroup | null = null;
  private context: GPUCanvasContext | null = null;
  private presentation: GPURenderPipeline | null = null;
  private background: GPURenderPipeline | null = null;
  private lighting: RasterEnvironment | undefined;
  private environmentTextures: GPUTexture[] = [];
  private readonly onError = (): void => {
    this.available = false;
    this.clearTriangleBinding();
    this.clearParts();
    this.texturePlan?.dispose();
    this.textures?.dispose();
    this.effects?.dispose();
    this.shadows?.dispose();
    for (const texture of this.environmentTextures) this.release(texture);
    this.environmentTextures = [];
  };
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly device: GPUDevice,
    private readonly environment: AcceptedEnvironmentMap | undefined,
    images: TextureImages | undefined,
    private readonly sampleCount: 1 | 4,
    private readonly cull: boolean,
    private readonly isPart = false,
    sharedTextures?: WebGPUTextures,
  ) {
    this.textures =
      sharedTextures ?? (images === undefined ? undefined : new WebGPUTextures(device, images));
    this.width = canvas.width;
    this.height = canvas.height;
    // A pending device.lost promise must not retain every retired dynamic part.
    // The parent owns availability and device events for the shared device.
    if (!isPart) {
      device.lost.then(this.onError, this.onError);
      device.addEventListener('uncapturederror', this.onError);
    }
  }
  async initialize(
    source: string,
    preview: boolean,
    profile?: ShadowProfile,
    surfaceShader?: string,
    effects?: RasterEffects,
    surfaceInputs = false,
    stale?: () => boolean,
  ): Promise<void> {
    const checkActive = () => {
      if (stale?.()) throw new RenderError('RND-E007', 'Renderer acquisition cancelled');
    };
    if (effects) this.effects = new WebGPUEffects(this.device, effects, !!surfaceShader);
    const sceneEffects = this.effects?.sceneLayout ? effects : undefined;
    let shader = source;
    if (profile) {
      this.shadows = new WebGPUShadows(this.device, profile);
      shader = this.environment
        ? environmentShader(!!this.textures, profile.mode)
        : phongShader(false, false, profile.mode);
    }
    if (sceneEffects) shader = phongShader(false, false, profile?.mode, undefined, sceneEffects);
    const device = this.device;
    let layout: GPUPipelineLayout | 'auto' = 'auto';
    if (this.environment) {
      const map = this.environment;
      if (Math.max(map.width, map.height, 64) > device.limits.maxTextureDimension2D)
        throw new RenderError('RND-E008', 'Environment exceeds device texture dimensions');
      this.lighting = prepareRasterEnvironment(map);
      for (const [label, size, data] of [
        ['webgpu-environment-source', [map.width, map.height, 1], this.lighting.raw],
        ['webgpu-environment-prefilter', [64, 32, 6], this.lighting.prefilter],
      ] as const) {
        const texture = device.createTexture({ label, size, format: 'rgba32uint', usage: 2 | 4 });
        this.resources.add(texture);
        this.environmentTextures.push(texture);
        device.queue.writeTexture(
          { texture },
          data,
          { bytesPerRow: size[0] * 16, rowsPerImage: size[1] },
          size,
        );
      }
    }
    const groups: GPUBindGroupLayout[] = [];
    const lookup =
      preview &&
      !surfaceShader &&
      canBindTriangleMaterials(
        device.limits,
        2 + Number(!!this.textures) + Number(!!this.effects?.sceneLayout),
      );
    if (this.environment || this.textures || this.shadows || lookup) {
      const environmentBindings: GPUBindGroupLayoutEntry[] = this.environment
        ? [
            { binding: 2, visibility: 2, texture: { sampleType: 'uint', viewDimension: '2d' } },
            {
              binding: 3,
              visibility: 2,
              texture: { sampleType: 'uint', viewDimension: '2d-array' },
            },
          ]
        : [];
      groups.push(
        device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: 1 | 2, buffer: { type: 'uniform' } },
            { binding: 1, visibility: 1, buffer: { type: 'read-only-storage' } },
            ...environmentBindings,
            ...(this.shadows?.layout ?? []),
          ],
        }),
        ...(this.textures ? [this.textures.layout] : []),
        ...(this.effects?.sceneLayout ? [this.effects.sceneLayout] : []),
      );
      layout = device.createPipelineLayout({ bindGroupLayouts: groups });
    }
    const module = device.createShaderModule({ code: shader });
    await checkModule(module);
    checkActive();
    try {
      await this.effects?.initialize(this.sampleCount > 1);
      checkActive();
      const scenePipeline = (
        module: GPUShaderModule,
        materials: boolean,
        triangleLayout?: GPUPipelineLayout,
      ) =>
        device.createRenderPipelineAsync({
          ...(triangleLayout ? { label: 'triangle-materials' } : {}),
          layout: triangleLayout ?? layout,
          multisample: { count: this.sampleCount },
          vertex: {
            module,
            entryPoint: 'vs',
            buffers: [
              {
                arrayStride: 16,
                attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
              },
              {
                arrayStride: 12,
                attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }],
              },
              {
                arrayStride: 16,
                attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x4' }],
              },
              {
                arrayStride: 16,
                attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }],
              },
              { arrayStride: 4, attributes: [{ shaderLocation: 4, offset: 0, format: 'uint32' }] },
              ...(materials
                ? [
                    {
                      arrayStride: 48,
                      attributes: [
                        { shaderLocation: 5, offset: 0, format: 'float32x4' as const },
                        { shaderLocation: 6, offset: 16, format: 'float32x4' as const },
                        { shaderLocation: 7, offset: 32, format: 'float32x4' as const },
                      ],
                    },
                  ]
                : []),
            ],
          },
          fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
          primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'none' },
          depthStencil: {
            format: 'depth24plus',
            depthWriteEnabled: true,
            depthCompare: 'less-equal',
          },
        });
      this.pipeline = await scenePipeline(module, !!this.environment);
      checkActive();
      // Keep ordinary models on the five-buffer path, including legacy parts
      // in an assembly with explicit materials on other parts.
      if (preview) {
        const studioModule = (group?: number) =>
          device.createShaderModule({
            code:
              profile || surfaceShader || sceneEffects || group !== undefined
                ? phongShader(
                    true,
                    !!this.textures,
                    profile?.mode,
                    surfaceShader,
                    sceneEffects,
                    surfaceInputs,
                    group,
                  )
                : this.textures
                  ? TEXTURED_STUDIO_SHADER
                  : MATERIAL_WEBGPU_SHADER,
          });
        const studio = studioModule();
        if (surfaceShader || sceneEffects) await checkModule(studio);
        checkActive();
        this.previewPipeline = await scenePipeline(studio, true);
        checkActive();
        if (lookup) {
          this.trianglePipeline = await trianglePipeline(device, groups, (layout, group) =>
            scenePipeline(studioModule(group), false, layout),
          );
        }
      }
      if (this.environment)
        this.background = await device.createRenderPipelineAsync({
          layout,
          multisample: { count: this.sampleCount },
          vertex: { module, entryPoint: 'backgroundVertex' },
          fragment: {
            module,
            entryPoint: 'backgroundFragment',
            targets: [{ format: 'rgba8unorm' }],
          },
          primitive: { topology: 'triangle-list' },
          depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' },
        });
      checkActive();
      const present = device.createShaderModule({ code: PRESENT_SHADER });
      this.presentation = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: present, entryPoint: 'vs' },
        fragment: { module: present, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      });
    } catch (error) {
      if (error instanceof RenderError) throw error;
      throw new RenderError('RND-E002', `WGSL pipeline failed: ${String(error)}`, String(error));
    }
    checkActive();
    this.boneTable = this.buffer(
      storageBoneCapacity(this.device.limits) * 64,
      BUFFER.STORAGE | BUFFER.COPY_DST,
    );
    this.uniformBytes = this.environment ? 448 : UNIFORM_BYTES + (surfaceInputs ? 256 : 0);
    this.uniform = this.buffer(this.uniformBytes, BUFFER.UNIFORM | BUFFER.COPY_DST);
    const { uniform, boneTable } = this;
    if (this.shadows) await this.shadows.initialize(boneTable);
    checkActive();
    const groupFor = (pipeline: GPURenderPipeline, buffer = uniform) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer } },
          { binding: 1, resource: { buffer: boneTable } },
          ...(this.shadows?.entries ?? []),
          ...this.environmentTextures.map((texture, i) => ({
            binding: i + 2,
            resource: texture.createView({
              dimension: i === 0 ? ('2d' as const) : ('2d-array' as const),
            }),
          })),
        ],
      });
    this.group = groupFor(this.pipeline);
    if (effects?.mirror) {
      const buffer = this.buffer(this.uniformBytes, BUFFER.UNIFORM | BUFFER.COPY_DST);
      this.reflected = { uniform: buffer, group: groupFor(this.pipeline, buffer) };
    }
    if (this.previewPipeline) this.previewGroup = groupFor(this.previewPipeline);
    this.size(Math.max(1, this.width), Math.max(1, this.height), 'RND-E007');
    this.target = this.createTarget(Math.max(1, this.width), Math.max(1, this.height));
  }
  async connect(context: GPUCanvasContext): Promise<void> {
    this.context = context;
    this.device.pushErrorScope('validation');
    try {
      context.configure({
        device: this.device,
        format: 'rgba8unorm',
        alphaMode: 'premultiplied',
        usage: TEXTURE.RENDER_ATTACHMENT | TEXTURE.COPY_SRC,
      });
    } catch (error) {
      void this.device.popErrorScope().catch(() => {});
      throw error;
    }
    const error = await this.device.popErrorScope();
    if (error) throw new Error(error.message);
    if (!this.isAvailable()) throw new Error('Device lost during canvas configuration');
  }
  getCapabilities(): BackendCapabilities {
    return {
      maxBones: storageBoneCapacity(this.device.limits),
      contractVersion: 1,
      technology: 'webgpu',
      mode: 'raster',
      supportedFeatures: this.shadows ? ['shadows'] : [],
      enabledFeatures: this.shadows ? ['shadows'] : [],
      ...(this.textures ? { supportedMaterialTextures: true } : {}),
      supportedMaterialModels: this.environment || this.previewPipeline ? ['surface-v1'] : [],
    };
  }
  isAvailable(): boolean {
    return (
      this.available && !this.disposed && (this.parts?.every((part) => part.isAvailable()) ?? true)
    );
  }
  resize(width: number, height: number, dpr: number): void {
    if (!this.isAvailable()) return;
    if (![width, height, dpr].every((value) => Number.isFinite(value) && value > 0)) return;
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (w === 0 || h === 0) return;
    this.size(w, h, 'RND-E008');
    if (w === this.width && h === this.height) return;
    let target: Target | null = null;
    try {
      target = this.createTarget(w, h);
      this.canvas.width = w;
      this.canvas.height = h;
      if (this.canvas.width !== w || this.canvas.height !== h)
        throw new Error('Canvas rejected size');
    } catch (error) {
      if (target) this.releaseTarget(target);
      quiet(() => {
        this.canvas.width = this.width;
        this.canvas.height = this.height;
      });
      throw new RenderError('RND-E008', `Resize failed: ${String(error)}`);
    }
    const old = this.target;
    this.target = target;
    this.width = w;
    this.height = h;
    if (old) this.releaseTarget(old);
  }
  upload(buffers: GeometryBuffers): void {
    if (!this.isAvailable()) return;
    const snapshot = snapshotGeometry(buffers, this.geometry, this.getCapabilities().maxBones);
    if (this.environment) validateMappedGeometry(snapshot);
    assertMaterialSupport(snapshot, this.getCapabilities());
    if (snapshot === this.geometry) return;
    const usePreview = Boolean(
      this.previewPipeline && snapshot.materialIds?.some((id) => id !== LEGACY_MATERIAL_ID),
    );
    const visible = this.textures ? () => [] : plainVisibility(snapshot, this.cull);
    const texturePlan = this.textures?.prepare(snapshot);
    const created: GPUBuffer[] = [];
    let binding: typeof this.triangleBinding;
    const uploadBuffer = (data: Float32Array | Uint32Array, usage: number) => {
      if (data.byteLength > this.device.limits.maxBufferSize)
        throw new Error('Geometry buffer exceeds device limit');
      const buffer = this.buffer(Math.max(4, data.byteLength), usage | BUFFER.COPY_DST);
      created.push(buffer);
      if (data.byteLength)
        this.device.queue.writeBuffer(
          buffer,
          0,
          data.buffer as ArrayBuffer,
          data.byteOffset,
          data.byteLength,
        );
      return buffer;
    };
    let vertices: GPUBuffer[];
    try {
      const lookup = usePreview ? this.trianglePipeline : undefined;
      const data = lookup ? triangleMaterials(snapshot, this.device.limits) : undefined;
      vertices = [
        snapshot.positions,
        snapshot.normals,
        snapshot.colors,
        snapshot.weights,
        Uint32Array.from(snapshot.bones),
        ...(this.environment || (usePreview && !data) ? [mappedMaterialVertices(snapshot)] : []),
      ].map((array) => uploadBuffer(array, BUFFER.VERTEX));
      if (lookup && data) {
        const table = uploadBuffer(data.table, BUFFER.STORAGE);
        const ids = uploadBuffer(data.materialIds, BUFFER.STORAGE);
        const group = this.device.createBindGroup({
          layout: lookup.layout,
          entries: [
            { binding: 0, resource: { buffer: table } },
            { binding: 1, resource: { buffer: ids } },
          ],
        });
        binding = { table, ids, group };
      }
    } catch (error) {
      texturePlan?.dispose();
      for (const buffer of created) this.release(buffer);
      throw new RenderError('RND-E008', `Upload failed: ${String(error)}`);
    }
    for (const buffer of this.buffers) this.release(buffer);
    this.clearParts();
    this.clearTriangleBinding();
    this.triangleBinding = binding;
    this.buffers = vertices;
    this.usePreview = usePreview;
    this.texturePlan?.dispose();
    this.texturePlan = texturePlan;
    this.visible = visible;
    this.geometry = snapshot;
    this.geometryBoneCount = requiredBones(snapshot.bones);
  }
  uploadParts(parts: readonly GeometryBuffers[]): void {
    if (!this.isAvailable()) return;
    if (!Array.isArray(parts)) throw new RenderError('RND-E008', 'Expected geometry parts array');
    const next = new Map<GeometryBuffers, WebGPUBackend>();
    try {
      for (const source of parts) {
        if (next.has(source)) continue;
        let part = this.partSources.get(source);
        if (!part) {
          part = new WebGPUBackend(
            this.canvas,
            this.device,
            this.environment,
            undefined,
            this.sampleCount,
            this.cull,
            true,
            this.textures,
          );
          // Parts share immutable pipelines and frame uniforms, but own vertex/material resources.
          part.pipeline = this.pipeline;
          part.previewPipeline = this.previewPipeline;
          part.previewGroup = this.previewGroup;
          part.trianglePipeline = this.trianglePipeline;
          part.group = this.group;
          part.uniformBytes = this.uniformBytes;
          part.uniform = this.uniform;
          part.boneTable = this.boneTable;
          part.background = this.background;
          part.lighting = this.lighting;
          next.set(source, part);
          part.upload(source);
        } else next.set(source, part);
      }
    } catch (error) {
      for (const [source, part] of next) if (!this.partSources.has(source)) part.dispose();
      throw error;
    }
    for (const [source, part] of this.partSources) if (!next.has(source)) part.dispose();
    this.texturePlan?.dispose();
    this.texturePlan = undefined;
    this.visible = () => [];
    this.clearTriangleBinding();
    this.partSources = next;
    this.parts = parts.map((source) => next.get(source) as WebGPUBackend);
    for (const buffer of this.buffers) this.release(buffer);
    this.buffers = [];
    this.geometry = null;
  }

  private clearTriangleBinding(): void {
    if (!this.triangleBinding) return;
    this.release(this.triangleBinding.table);
    this.release(this.triangleBinding.ids);
    this.triangleBinding = undefined;
  }
  private clearParts(): void {
    for (const part of this.partSources.values()) part.dispose();
    this.partSources.clear();
    this.parts = null;
  }

  render(frame: RenderFrame): void {
    if (!this.isAvailable()) return;
    const snapshot = snapshotFrame(frame, this.getCapabilities().maxBones);
    if (this.environment) validateMappedFrame(snapshot);
    try {
      if (this.target) {
        const encoder = this.device.createCommandEncoder();
        this.draw(encoder, this.target, snapshot);
        if (this.presentation && this.context) {
          const group = this.device.createBindGroup({
            layout: this.presentation.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: this.target.color.createView() }],
          });
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: this.context.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 1 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          });
          pass.setPipeline(this.presentation);
          pass.setBindGroup(0, group);
          pass.draw(3);
          pass.end();
        }
        this.device.queue.submit([encoder.finish()]);
      }
    } catch (error) {
      this.shadows?.invalidate();
      throw new RenderError('RND-E008', `Render submission failed: ${String(error)}`);
    }
    this.frame = snapshot;
  }
  async capturePixels(width: number, height: number): Promise<Uint8Array> {
    if (!this.isAvailable()) throw new RenderError('RND-E005', 'WebGPU unavailable');
    this.size(width, height, 'RND-E005');
    const pitch = Math.ceil((width * 4) / 256) * 256;
    if (!Number.isSafeInteger(pitch * height) || pitch * height > this.device.limits.maxBufferSize)
      throw new RenderError('RND-E005', 'Capture exceeds buffer limit');
    let target: Target | null = null;
    let readback: GPUBuffer | null = null;
    const device = this.device;
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    let popped = false;
    try {
      target = this.createTarget(width, height);
      readback = this.buffer(pitch * height, BUFFER.MAP_READ | BUFFER.COPY_DST);
      const encoder = device.createCommandEncoder();
      this.draw(encoder, target, this.frame);
      encoder.copyTextureToBuffer(
        { texture: target.color },
        { buffer: readback, bytesPerRow: pitch, rowsPerImage: height },
        { width, height, depthOrArrayLayers: 1 },
      );
      device.queue.submit([encoder.finish()]);
      const errors = Promise.all([device.popErrorScope(), device.popErrorScope()]);
      popped = true;
      const [, scoped] = await Promise.all([readback.mapAsync(1), errors]);
      if (scoped.some(Boolean) || !this.isAvailable())
        throw new Error('Capture device error or loss');
      const mapped = new Uint8Array(readback.getMappedRange());
      const pixels = new Uint8Array(width * height * 4);
      for (let row = 0; row < height; row++)
        pixels.set(mapped.subarray(row * pitch, row * pitch + width * 4), row * width * 4);
      return pixels;
    } catch (error) {
      this.shadows?.invalidate();
      throw new RenderError('RND-E005', `WebGPU capture failed: ${String(error)}`);
    } finally {
      if (!popped) {
        void device.popErrorScope().catch(() => {});
        void device.popErrorScope().catch(() => {});
      }
      if (readback) {
        quiet(() => readback?.unmap());
        this.release(readback);
      }
      if (target) this.releaseTarget(target);
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTriangleBinding();
    this.clearParts();
    this.texturePlan?.dispose();
    this.texturePlan = undefined;
    this.visible = () => [];
    this.effects?.dispose();
    this.shadows?.dispose();
    if (!this.isPart) this.textures?.dispose();
    this.available = false;
    if (!this.isPart) quiet(() => this.device.removeEventListener('uncapturederror', this.onError));
    for (const resource of this.resources) this.release(resource);
    if (!this.isPart) {
      quiet(() => this.context?.unconfigure());
      quiet(() => this.device.destroy());
    }
    this.geometry = null;
    this.frame = null;
    this.buffers = [];
    this.target = null;
  }
  private size(w: number, h: number, code: string): void {
    if (
      !Number.isSafeInteger(w) ||
      !Number.isSafeInteger(h) ||
      w <= 0 ||
      h <= 0 ||
      w > Math.min(0x7fffffff, this.device.limits.maxTextureDimension2D) ||
      h > Math.min(0x7fffffff, this.device.limits.maxTextureDimension2D)
    )
      throw new RenderError(code, 'Unsupported target size');
  }
  private buffer(size: number, usage: number): GPUBuffer {
    const buffer = this.device.createBuffer({ size, usage });
    this.resources.add(buffer);
    return buffer;
  }
  private createTarget(width: number, height: number, reflection = false): Target {
    const settings = this.effects?.settings;
    const post = !reflection && !!settings?.post;
    let scene: GPUTexture | undefined;
    let depth: GPUTexture | undefined;
    let color: GPUTexture | null = null;
    let multisampledColor: GPUTexture | null = null;
    try {
      color = this.device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        ...(reflection ? { mipLevelCount: mipCount(width, height) } : {}),
        usage: TEXTURE.RENDER_ATTACHMENT | TEXTURE.COPY_SRC | TEXTURE.TEXTURE_BINDING,
      });
      this.resources.add(color);
      if (this.sampleCount > 1) {
        multisampledColor = this.device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          sampleCount: this.sampleCount,
          usage: TEXTURE.RENDER_ATTACHMENT,
        });
        this.resources.add(multisampledColor);
      }
      if (post) {
        scene = this.device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          mipLevelCount: mipCount(width, height),
          usage: TEXTURE.RENDER_ATTACHMENT | TEXTURE.TEXTURE_BINDING,
        });
        this.resources.add(scene);
      }
      depth = this.device.createTexture({
        size: { width, height },
        format: 'depth24plus',
        sampleCount: this.sampleCount,
        usage: TEXTURE.RENDER_ATTACHMENT | (post ? TEXTURE.TEXTURE_BINDING : 0),
      });
      this.resources.add(depth);
      const target: Target = {
        color,
        multisampledColor,
        depth,
        width,
        height,
        ...(scene ? { scene } : {}),
      };
      if (!reflection && settings?.mirror) {
        const scale = settings.mirror.resolutionScale;
        target.mirror = this.createTarget(
          Math.ceil(width * scale),
          Math.ceil(height * scale),
          true,
        );
      }
      return target;
    } catch (error) {
      if (scene) this.release(scene);
      if (depth) this.release(depth);
      if (multisampledColor) this.release(multisampledColor);
      if (color) this.release(color);
      throw error;
    }
  }
  private release(resource: Resource): void {
    if (this.resources.delete(resource)) quiet(() => resource.destroy());
  }
  private releaseTarget(target: Target): void {
    if (target.mirror) this.releaseTarget(target.mirror);
    if (target.scene) this.release(target.scene);
    this.release(target.color);
    if (target.multisampledColor) this.release(target.multisampledColor);
    this.release(target.depth);
  }
  private draw(encoder: GPUCommandEncoder, target: Target, frame: RenderFrame | null): void {
    if (this.shadows && frame) {
      const parts = this.parts ?? [this];
      this.shadows.update(
        encoder,
        frame,
        parts.flatMap((part) => (part.geometry ? [part.geometry] : [])),
        (pass, layer, range) => {
          const part = parts[range.part] as WebGPUBackend;
          pass.setVertexBuffer(0, part.buffers[0] as GPUBuffer);
          pass.setVertexBuffer(1, part.buffers[4] as GPUBuffer);
          pass.draw(range.count, 1, range.first, layer);
        },
      );
    }
    const m = this.effects?.settings.mirror;
    if (m && frame && target.mirror) {
      this.drawScene(encoder, target.mirror, reflectedFrame(frame, m), true);
      this.effects?.mipmaps(encoder, target.mirror.color);
    }
    this.drawScene(encoder, target, frame, false);
    if (target.scene && frame)
      this.effects?.finish(
        encoder,
        target.scene,
        target.depth,
        target.color,
        frame.time ?? 0,
        frame.shaderInputs,
      );
  }
  private drawScene(
    encoder: GPUCommandEncoder,
    target: Target,
    frame: RenderFrame | null,
    reflecting: boolean,
  ) {
    const scene = frame ? target.scene : undefined;
    const output = (scene ?? target.color).createView({ mipLevelCount: 1 });
    const msaa = target.multisampledColor;
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: msaa ? msaa.createView() : output,
          ...(msaa ? { resolveTarget: output } : {}),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: msaa ? 'discard' : 'store',
        },
      ],
      depthStencilAttachment: {
        view: target.depth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: scene ? 'store' : 'discard',
      },
    });
    const effectsGroup = this.effects?.group(target.mirror?.color);
    if (effectsGroup) pass.setBindGroup(2, effectsGroup);
    const reflection = reflecting ? this.reflected : undefined;
    // Keep per-sample depth across parts and resolve only the complete scene.
    if (this.parts?.length) {
      this.parts.forEach((part, index) =>
        part.drawPart(pass, target, frame, index === 0, reflection),
      );
    } else {
      this.drawPart(pass, target, frame, true, reflection);
    }
    pass.end();
  }
  private drawPart(
    pass: GPURenderPassEncoder,
    target: Target,
    frame: RenderFrame | null,
    first: boolean,
    reflection?: { uniform: GPUBuffer; group: GPUBindGroup },
  ): void {
    if (
      frame &&
      (this.environment || (this.geometry && this.geometry.bones.length > 0)) &&
      this.pipeline &&
      this.group &&
      this.uniform
    ) {
      const state = new Float32Array(this.uniformBytes / 4);
      const magnitude = this.environment ? Math.max(...frame.viewProjection.map(Math.abs)) : 1;
      const projection = this.environment
        ? frame.viewProjection.map((value) => value / magnitude)
        : frame.viewProjection;
      state.set(projection);
      this.boneHighWater = Math.max(
        this.boneHighWater,
        this.geometryBoneCount,
        frame.bones?.length ?? 0,
      );
      if (this.boneTable)
        this.device.queue.writeBuffer(
          this.boneTable,
          0,
          packedBones(frame.bones, this.boneHighWater),
        );
      state.set(frame.cameraPosition ?? [0, 0, 0], 16);
      frame.lights?.forEach((light, index) => {
        state.set(light.position, 20 + index * 4);
        state.set(light.color, 36 + index * 4);
      });
      state[52] = frame.lights?.length ?? 0;
      state[55] = frame.time ?? 0;
      if (frame.shaderInputs && !this.environment && this.uniformBytes > UNIFORM_BYTES)
        state.set(frame.shaderInputs, 56);
      if (this.environment && this.lighting) {
        state[53] = target.width;
        state[54] = target.height;
        state.set(validateMappedFrame(frame), 56);
        state.set(this.lighting.sh, 72);
        state[108] = this.environment.intensity;
        state[109] = this.environment.rotation;
      }
      if (reflection) state[53] = 1;
      this.device.queue.writeBuffer(reflection?.uniform ?? this.uniform, 0, state);
      if (this.background && first) {
        pass.setPipeline(this.background);
        pass.setBindGroup(0, this.group);
        if (this.textures) pass.setBindGroup(1, this.textures.fallback);
        pass.draw(3);
      }
      if (this.previewPipeline && this.previewGroup && this.usePreview) {
        if (this.triangleBinding && this.trianglePipeline) {
          pass.setPipeline(this.trianglePipeline.pipeline);
          pass.setBindGroup(this.trianglePipeline.group, this.triangleBinding.group);
        } else pass.setPipeline(this.previewPipeline);
        pass.setBindGroup(0, reflection?.group ?? this.previewGroup);
      } else {
        pass.setPipeline(this.pipeline);
        pass.setBindGroup(0, reflection?.group ?? this.group);
      }
      if (this.geometry && this.geometry.bones.length > 0) {
        this.buffers.forEach((buffer, index) => pass.setVertexBuffer(index, buffer));
        if (this.texturePlan) this.texturePlan.draw(pass, projection, frame.bones);
        else {
          for (const run of this.visible(projection, frame.bones)) {
            if (run.count === this.geometry.bones.length) pass.draw(run.count);
            else pass.draw(run.count, 1, run.first, 0);
          }
        }
      }
    }
  }
}

async function prepareBackend(
  canvas: HTMLCanvasElement,
  options: ReturnType<typeof validateWebGPUOptions>,
  stale?: () => boolean,
): Promise<WebGPUBackend> {
  const { shader, environmentMap, images, sampleCount, preview } = options;
  let device: GPUDevice | null = null;
  let backend: WebGPUBackend | null = null;
  try {
    const gpu = globalThis.navigator?.gpu;
    if (!gpu) throw new Error('WebGPU unavailable');
    const adapter = await gpu.requestAdapter();
    if (!adapter || stale?.()) throw new Error('No WebGPU adapter');
    device = await adapter.requestDevice();
    if (stale?.()) throw new Error('Renderer acquisition cancelled');
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    backend = new WebGPUBackend(canvas, device, environmentMap, images, sampleCount, options.cull);
    let initializationError: unknown;
    try {
      await backend.initialize(
        shader,
        preview,
        options.shadows,
        options.surfaceShader,
        options.effects,
        options.surfaceInputs,
        stale,
      );
    } catch (error) {
      initializationError = error;
    }
    const errors = await Promise.all([device.popErrorScope(), device.popErrorScope()]);
    if (initializationError !== undefined) throw initializationError;
    if (errors.some(Boolean))
      throw new RenderError(
        errors[0] ? 'RND-E002' : 'RND-E007',
        errors
          .filter(Boolean)
          .map((error) => error?.message)
          .join('\n'),
      );
    if (!backend.isAvailable()) throw new Error('Device lost during initialization');
    return backend;
  } catch (error) {
    if (backend) backend.dispose();
    else if (device) quiet(() => device?.destroy());
    if (error instanceof RenderError) throw error;
    throw new RenderError('RND-E007', `WebGPU initialization failed: ${String(error)}`);
  }
}

// Preparation (including async pipeline creation) must not lock an automatic
// caller's canvas to WebGPU if the device fails or startup times out.
async function attach(canvas: HTMLCanvasElement, backend: WebGPUBackend, automatic: boolean) {
  let context: GPUCanvasContext | null = null;
  try {
    context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas unavailable');
    await backend.connect(context);
    return backend;
  } catch (error) {
    backend.dispose();
    if (automatic && !context) return null;
    throw new RenderError('RND-E007', `WebGPU canvas initialization failed: ${String(error)}`);
  }
}

export async function createWebGPUBackend(
  canvas: HTMLCanvasElement,
  options: WebGPUBackendOptions = {},
): Promise<DescribedRenderBackend> {
  return startWebGPUBackend(canvas, validateWebGPUOptions(options));
}
async function startWebGPUBackend(
  canvas: HTMLCanvasElement,
  options: ReturnType<typeof validateWebGPUOptions>,
  stale?: () => boolean,
) {
  const backend = await prepareBackend(canvas, options, stale);
  if (stale?.()) {
    backend.dispose();
    throw new RenderError('RND-E007', 'Renderer acquisition cancelled');
  }
  const ready = await attach(canvas, backend, false);
  if (!ready) throw new RenderError('RND-E007', 'WebGPU canvas unavailable');
  return ready;
}

/** Internal selection policy for createModelerAsync. */
export async function tryWebGPUBackend(
  canvas: HTMLCanvasElement,
  options: ReturnType<typeof validateWebGPUOptions>,
  automatic: boolean,
  stale?: () => boolean,
): Promise<DescribedRenderBackend | null> {
  if (!automatic) return startWebGPUBackend(canvas, options, stale);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pending = prepareBackend(canvas, options, stale).catch(() => null);
  try {
    const backend = await Promise.race([
      pending,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 10000);
      }),
    ]);
    if (!backend || stale?.()) {
      void pending.then((late) => late?.dispose());
      return null;
    }
    return attach(canvas, backend, true);
  } finally {
    clearTimeout(timer);
  }
}
