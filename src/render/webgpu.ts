/// <reference types="@webgpu/types" />
import type { GeometryBuffers } from '../geometry/index.js';
import {
  type BackendCapabilities,
  type DescribedRenderBackend,
  RenderError,
  type RenderFrame,
  type WebGPUBackendOptions,
} from './types.js';
import { snapshotFrame, snapshotGeometry } from './validation.js';
import { DEFAULT_WEBGPU_SHADER, PRESENT_SHADER } from './webgpu-shaders.js';

// Standard WebGPU usage flags, kept local so importing in Node needs no GPU globals.
const BUFFER = { MAP_READ: 1, COPY_DST: 8, VERTEX: 32, UNIFORM: 64 };
const TEXTURE = { COPY_SRC: 1, TEXTURE_BINDING: 4, RENDER_ATTACHMENT: 16 };
const UNIFORM_BYTES = 2272;
type Resource = GPUBuffer | GPUTexture;
interface Target {
  color: GPUTexture;
  depth: GPUTexture;
}
function quiet(action: () => void): void {
  try {
    action();
  } catch {
    /* Continue releasing remaining device resources. */
  }
}

function optionsShader(options: WebGPUBackendOptions): string {
  if (options === null || typeof options !== 'object' || Array.isArray(options))
    throw new RenderError('RND-E008', 'Expected backend options object');
  const { mode, features, shaderLanguage, shader } = options;
  if (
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
  return shader ?? DEFAULT_WEBGPU_SHADER;
}

class WebGPUBackend implements DescribedRenderBackend {
  private available = true;
  private disposed = false;
  private readonly resources = new Set<Resource>();
  private buffers: GPUBuffer[] = [];
  private geometry: GeometryBuffers | null = null;
  private frame: RenderFrame | null = null;
  private target: Target | null = null;
  private width: number;
  private height: number;
  private uniform: GPUBuffer | null = null;
  private group: GPUBindGroup | null = null;
  private pipeline: GPURenderPipeline | null = null;
  private presentation: GPURenderPipeline | null = null;
  private readonly onError = (): void => {
    this.available = false;
  };
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly context: GPUCanvasContext,
    private readonly device: GPUDevice,
  ) {
    this.width = canvas.width;
    this.height = canvas.height;
    device.lost.then(
      () => {
        this.available = false;
      },
      () => {
        this.available = false;
      },
    );
    device.addEventListener('uncapturederror', this.onError);
  }
  async initialize(shader: string): Promise<void> {
    const device = this.device;
    const module = device.createShaderModule({ code: shader });
    const info = await module.getCompilationInfo();
    const diagnostics = info.messages
      .filter((message) => message.type === 'error')
      .map((message) => `${message.lineNum}:${message.linePos} ${message.message}`)
      .join('\n');
    if (diagnostics) throw new RenderError('RND-E002', 'WGSL compilation failed', diagnostics);
    try {
      this.pipeline = await device.createRenderPipelineAsync({
        layout: 'auto',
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
      const present = device.createShaderModule({ code: PRESENT_SHADER });
      this.presentation = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: present, entryPoint: 'vs' },
        fragment: { module: present, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
      });
    } catch (error) {
      throw new RenderError('RND-E002', `WGSL pipeline failed: ${String(error)}`, String(error));
    }
    this.uniform = this.buffer(UNIFORM_BYTES, BUFFER.UNIFORM | BUFFER.COPY_DST);
    this.group = device.createBindGroup({
      layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniform } }],
    });
    this.size(Math.max(1, this.width), Math.max(1, this.height), 'RND-E007');
    this.target = this.createTarget(Math.max(1, this.width), Math.max(1, this.height));
    this.context.configure({
      device,
      format: 'rgba8unorm',
      alphaMode: 'premultiplied',
      usage: TEXTURE.RENDER_ATTACHMENT | TEXTURE.COPY_SRC,
    });
  }
  getCapabilities(): BackendCapabilities {
    return {
      contractVersion: 1,
      technology: 'webgpu',
      mode: 'raster',
      supportedFeatures: [],
      enabledFeatures: [],
    };
  }
  isAvailable(): boolean {
    return this.available && !this.disposed;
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
    const snapshot = snapshotGeometry(buffers, this.geometry);
    if (snapshot === this.geometry) return;
    const created: GPUBuffer[] = [];
    try {
      for (const data of [
        snapshot.positions,
        snapshot.normals,
        snapshot.colors,
        snapshot.weights,
        Uint32Array.from(snapshot.bones),
      ]) {
        if (data.byteLength > this.device.limits.maxBufferSize)
          throw new Error('Vertex buffer exceeds device limit');
        const buffer = this.buffer(Math.max(4, data.byteLength), BUFFER.VERTEX | BUFFER.COPY_DST);
        created.push(buffer);
        if (data.byteLength)
          this.device.queue.writeBuffer(
            buffer,
            0,
            data.buffer as ArrayBuffer,
            data.byteOffset,
            data.byteLength,
          );
      }
    } catch (error) {
      for (const buffer of created) this.release(buffer);
      throw new RenderError('RND-E008', `Upload failed: ${String(error)}`);
    }
    for (const buffer of this.buffers) this.release(buffer);
    this.buffers = created;
    this.geometry = snapshot;
  }
  render(frame: RenderFrame): void {
    if (!this.isAvailable()) return;
    const snapshot = snapshotFrame(frame);
    try {
      if (this.target) {
        const encoder = this.device.createCommandEncoder();
        this.draw(encoder, this.target, snapshot);
        if (this.presentation) {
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
    this.available = false;
    quiet(() => this.device.removeEventListener('uncapturederror', this.onError));
    for (const resource of this.resources) this.release(resource);
    quiet(() => this.context.unconfigure());
    quiet(() => this.device.destroy());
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
  private createTarget(width: number, height: number): Target {
    let color: GPUTexture | null = null;
    try {
      color = this.device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: TEXTURE.RENDER_ATTACHMENT | TEXTURE.COPY_SRC | TEXTURE.TEXTURE_BINDING,
      });
      this.resources.add(color);
      const depth = this.device.createTexture({
        size: { width, height },
        format: 'depth24plus',
        usage: TEXTURE.RENDER_ATTACHMENT,
      });
      this.resources.add(depth);
      return { color, depth };
    } catch (error) {
      if (color) this.release(color);
      throw error;
    }
  }
  private release(resource: Resource): void {
    if (this.resources.delete(resource)) quiet(() => resource.destroy());
  }
  private releaseTarget(target: Target): void {
    this.release(target.color);
    this.release(target.depth);
  }
  private draw(encoder: GPUCommandEncoder, target: Target, frame: RenderFrame | null): void {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.color.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
      depthStencilAttachment: {
        view: target.depth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    });
    if (
      frame &&
      this.geometry &&
      this.geometry.bones.length > 0 &&
      this.pipeline &&
      this.group &&
      this.uniform
    ) {
      const state = new Float32Array(UNIFORM_BYTES / 4);
      state.set(frame.viewProjection);
      frame.bones?.forEach((bone, index) => state.set(bone, 16 + index * 16));
      state.set(frame.cameraPosition ?? [0, 0, 0], 528);
      frame.lights?.forEach((light, index) => {
        state.set(light.position, 532 + index * 4);
        state.set(light.color, 548 + index * 4);
      });
      state[564] = frame.lights?.length ?? 0;
      this.device.queue.writeBuffer(this.uniform, 0, state);
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.group);
      this.buffers.forEach((buffer, index) => pass.setVertexBuffer(index, buffer));
      pass.draw(this.geometry.bones.length);
    }
    pass.end();
  }
}

export async function createWebGPUBackend(
  canvas: HTMLCanvasElement,
  options: WebGPUBackendOptions = {},
): Promise<DescribedRenderBackend> {
  const shader = optionsShader(options);
  let device: GPUDevice | null = null;
  let backend: WebGPUBackend | null = null;
  try {
    const gpu = globalThis.navigator?.gpu;
    if (!gpu) throw new Error('WebGPU unavailable');
    const adapter = await gpu.requestAdapter();
    if (!adapter) throw new Error('No WebGPU adapter');
    device = await adapter.requestDevice();
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas unavailable');
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    backend = new WebGPUBackend(canvas, context, device);
    let initializationError: unknown;
    try {
      await backend.initialize(shader);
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
