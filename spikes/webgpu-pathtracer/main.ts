import { createModeler } from '../../src/api/index.js';
import { attachOrbitControls } from '../../src/camera/index.js';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import type { RenderBackend, RenderFrame } from '../../src/render/types.js';
import { PRESENT_SHADER } from '../../src/render/webgpu-shaders.js';
import { buildBvh } from './bvh.js';
import { SCENES, type SceneName, prepareStudio } from './scenes.js';
import traceShader from './trace.wgsl?raw';

interface Settings {
  samples: number;
  bounces: number;
  shadows: boolean;
  seed: number;
  lightRadius: number;
  traversal: 'bvh' | 'brute-force';
}

const RESOLUTION_WIDTHS = [128, 256, 512, 768, 1024];
function resolutionHeight(width: number): number {
  if (!Number.isInteger(width) || width < 64 || width > 1024)
    throw new Error('Width must be an integer in 64..1024');
  return Math.round(width * 0.75);
}

// Small Gauss-Jordan inverse for canonical camera matrices; no second camera model.
function inverseMatrix(matrix: Float32Array): Float32Array {
  const rows = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => (c < 4 ? (matrix[c * 4 + r] ?? 0) : +(c - 4 === r))),
  );
  for (let c = 0; c < 4; c++) {
    let pivot = c;
    for (let r = c + 1; r < 4; r++)
      if (Math.abs(rows[r]?.[c] ?? 0) > Math.abs(rows[pivot]?.[c] ?? 0)) pivot = r;
    [rows[c], rows[pivot]] = [rows[pivot] as number[], rows[c] as number[]];
    const row = rows[c] as number[];
    const divisor = row[c] ?? 0;
    if (Math.abs(divisor) < 1e-15) throw new Error('Singular camera matrix');
    for (let k = 0; k < 8; k++) row[k] = (row[k] ?? 0) / divisor;
    for (let r = 0; r < 4; r++) {
      if (r === c) continue;
      const other = rows[r] as number[];
      const factor = other[c] ?? 0;
      for (let k = 0; k < 8; k++) other[k] = (other[k] ?? 0) - factor * (row[k] ?? 0);
    }
  }
  return Float32Array.from({ length: 16 }, (_, i) => rows[i % 4]?.[4 + Math.floor(i / 4)] ?? 0);
}

function element<T extends HTMLElement>(selector: string): T {
  const result = document.querySelector<T>(selector);
  if (!result) throw new Error(`Missing ${selector}`);
  return result;
}

class TracingExperiment implements RenderBackend {
  private geometry: GPUBuffer | null = null;
  private bvhNodes: GPUBuffer | null = null;
  private bvhIndices: GPUBuffer | null = null;
  private nodeCount = 0;
  private buildMs = 0;
  private builds = 0;
  private sceneName: SceneName = 'boxes';
  private scale = 1;
  private offset: readonly [number, number, number] = [0, 0, 0];
  private suspended = false;
  private triangles = 0;
  private frame: RenderFrame | null = null;
  private key = '';
  private samples = 0;
  private revision = 0;
  private uploads = 0;
  private available = true;
  private running = false;
  private work: Promise<void> = Promise.resolve();
  private started = 0;
  private elapsed = 0;
  private sums: GPUBuffer;
  private readonly uniform: GPUBuffer;
  private image: GPUTexture;
  private presentation: GPUBindGroup;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly device: GPUDevice,
    private readonly context: GPUCanvasContext,
    private readonly compute: GPUComputePipeline,
    private readonly present: GPURenderPipeline,
    private settings: Settings,
  ) {
    const targets = this.createTargets(canvas.width, canvas.height);
    this.sums = targets.sums;
    this.image = targets.image;
    this.presentation = targets.presentation;
    this.uniform = device.createBuffer({
      size: 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.addEventListener('uncapturederror', (event) => this.fail(event.error.message));
    void device.lost.then((info) => {
      if (this.available) this.fail(`WebGPU lost: ${info.message}`);
    });
  }

  isAvailable(): boolean {
    return this.available;
  }

  resize(width: number, height: number, dpr: number): void {
    const backingWidth = Math.round(width * dpr);
    const backingHeight = Math.round(height * dpr);
    if (backingWidth === this.canvas.width && backingHeight === this.canvas.height) return;
    if (!this.suspended) throw new Error('Pause the experiment before resizing');
    const targets = this.createTargets(backingWidth, backingHeight);
    this.sums.destroy();
    this.image.destroy();
    this.sums = targets.sums;
    this.image = targets.image;
    this.presentation = targets.presentation;
    this.canvas.width = backingWidth;
    this.canvas.height = backingHeight;
    this.restart();
  }

  private createTargets(width: number, height: number) {
    if (
      height !== resolutionHeight(width) ||
      width > this.device.limits.maxTextureDimension2D ||
      height > this.device.limits.maxTextureDimension2D ||
      width * height * 16 >
        Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
    )
      throw new Error('Unsupported render dimensions');
    const sums = this.device.createBuffer({
      size: width * height * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    let image: GPUTexture | undefined;
    try {
      image = this.device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });
      const presentation = this.device.createBindGroup({
        layout: this.present.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: image.createView() }],
      });
      return { sums, image, presentation };
    } catch (error) {
      sums.destroy();
      image?.destroy();
      throw error;
    }
  }

  upload(input: GeometryBuffers): void {
    if (input.bones.some((bone) => bone !== 0))
      throw new Error('This experiment accepts static bone-zero geometry only');
    const prepared = prepareStudio(input, SCENES[this.sceneName].studio);
    const buffers = prepared.buffers;
    this.scale = prepared.scale;
    this.offset = prepared.offset;
    const start = performance.now();
    const bvh = buildBvh(buffers.positions);
    this.buildMs = performance.now() - start;
    this.nodeCount = bvh.nodeCount;
    this.builds++;
    this.geometry?.destroy();
    this.bvhNodes?.destroy();
    this.bvhIndices?.destroy();
    this.triangles = Math.floor(buffers.positions.length / 12);
    if (!this.triangles) throw new Error('The experiment needs at least one triangle');
    // Three vertices per triangle, each with three vec4s: position, normal, RGB.
    const packed = new Float32Array(this.triangles * 36);
    for (let vertex = 0; vertex < this.triangles * 3; vertex++) {
      packed.set(buffers.positions.subarray(vertex * 4, vertex * 4 + 4), vertex * 12);
      packed.set(buffers.normals.subarray(vertex * 3, vertex * 3 + 3), vertex * 12 + 4);
      packed.set(buffers.colors.subarray(vertex * 4, vertex * 4 + 4), vertex * 12 + 8);
    }
    this.geometry = this.device.createBuffer({
      size: packed.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.geometry, 0, packed);
    this.bvhNodes = this.device.createBuffer({
      size: bvh.nodes.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.bvhIndices = this.device.createBuffer({
      size: bvh.indices.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.bvhNodes, 0, bvh.nodes);
    this.device.queue.writeBuffer(this.bvhIndices, 0, bvh.indices);
    this.uploads++;
    this.restart();
  }

  render(frame: RenderFrame): void {
    if (!this.available) return;
    const light = frame.lights?.[0];
    const key = JSON.stringify([Array.from(frame.viewProjection), light]);
    if (key === this.key) return;
    this.key = key;
    this.frame = {
      viewProjection: frame.viewProjection.slice(),
      lights: light ? [{ position: [...light.position], color: [...light.color] }] : [],
    };
    this.restart();
  }

  // Production snapshot/capture semantics deliberately remain outside this spike.
  capturePixels(): Promise<Uint8Array> {
    return Promise.reject(
      new Error('Use the experiment readback; production PNG capture is deferred'),
    );
  }

  configure(patch: Partial<Settings>): void {
    const next = { ...this.settings, ...patch };
    if (!Number.isInteger(next.samples) || next.samples < 1 || next.samples > 1024)
      throw new Error('Samples must be an integer in 1..1024');
    if (![1, 3].includes(next.bounces)) throw new Error('Surface budget must be 1 or 3');
    if (!Number.isInteger(next.seed) || next.seed < 0 || next.seed > 0xffffffff)
      throw new Error('Seed must be uint32');
    if (typeof next.shadows !== 'boolean') throw new Error('Shadows must be boolean');
    if (!Number.isFinite(next.lightRadius) || next.lightRadius < 0 || next.lightRadius > 1)
      throw new Error('Light radius must be finite and in 0..1');
    if (next.traversal !== 'bvh' && next.traversal !== 'brute-force')
      throw new Error('Unknown traversal mode');
    if (next.traversal === 'brute-force' && this.triangles > 20000)
      throw new Error('Brute force is limited to 20000 triangles; select a smaller scene');
    this.settings = next;
    this.restart();
  }

  stats() {
    return {
      ...this.settings,
      completedSamples: this.samples,
      revision: this.revision,
      uploads: this.uploads,
      scene: this.sceneName,
      bvhNodes: this.nodeCount,
      bvhBuilds: this.builds,
      bvhBuildMs: this.buildMs,
      triangles: this.triangles,
      available: this.available,
      elapsedMs: this.elapsed,
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  async idle(): Promise<void> {
    await this.work;
    if (!this.available) throw new Error('Experiment unavailable');
  }

  async pause(): Promise<void> {
    this.suspended = true;
    this.revision++;
    await this.work;
  }

  selectScene(name: SceneName): void {
    this.sceneName = name;
    this.frame = null;
    this.key = '';
    this.settings = { ...this.settings, traversal: 'bvh' };
  }

  resume(): void {
    this.suspended = false;
    this.restart();
  }

  async readRadiance(): Promise<number[]> {
    await this.idle();
    const buffer = this.device.createBuffer({
      size: this.sums.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.sums, 0, buffer, 0, this.sums.size);
      this.device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      return Array.from(new Float32Array(buffer.getMappedRange()), (value) => value / this.samples);
    } finally {
      buffer.destroy();
    }
  }

  dispose(): void {
    if (!this.available) return;
    this.available = false;
    this.geometry?.destroy();
    this.bvhNodes?.destroy();
    this.bvhIndices?.destroy();
    this.sums.destroy();
    this.uniform.destroy();
    this.image.destroy();
    this.context.unconfigure();
    this.device.destroy();
  }

  private fail(message: string): void {
    if (!this.available) return;
    element('#error').textContent = message;
    // Dispose resources even when failure, rather than leaving a running loop.
    this.dispose();
  }

  private restart(): void {
    this.revision++;
    this.samples = 0;
    this.elapsed = 0;
    this.started = performance.now();
    if (this.running || this.suspended || !this.frame || !this.geometry || !this.available) return;
    this.running = true;
    this.work = this.pump().catch((error: unknown) => this.fail(String(error)));
  }

  private async pump(): Promise<void> {
    try {
      while (this.available && !this.suspended && this.samples < this.settings.samples) {
        const revision = this.revision;
        const frame = this.frame;
        if (!frame || !this.geometry || !this.bvhNodes || !this.bvhIndices) break;
        const data = new ArrayBuffer(128);
        const floats = new Float32Array(data);
        const integers = new Uint32Array(data);
        const inverse = inverseMatrix(frame.viewProjection);
        for (let column = 0; column < 4; column++)
          for (let axis = 0; axis < 3; axis++)
            inverse[column * 4 + axis] =
              (inverse[column * 4 + axis] as number) * this.scale +
              (this.offset[axis] as number) * (inverse[column * 4 + 3] as number);
        floats.set(inverse, 0);
        const studio = SCENES[this.sceneName].studio;
        floats.set(studio ? [-3, 7, -4] : (frame.lights?.[0]?.position ?? [0, 1, 0]), 16);
        floats[19] = this.settings.lightRadius;
        floats.set(studio ? [60, 56, 50] : (frame.lights?.[0]?.color ?? [0, 0, 0]), 20);
        integers.set([this.canvas.width, this.canvas.height, this.triangles, this.samples], 24);
        integers.set(
          [
            this.settings.bounces,
            +this.settings.shadows,
            this.settings.seed,
            +(this.settings.traversal === 'bvh'),
          ],
          28,
        );
        this.device.queue.writeBuffer(this.uniform, 0, data);
        const group = this.device.createBindGroup({
          layout: this.compute.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: this.geometry } },
            { binding: 1, resource: { buffer: this.sums } },
            { binding: 2, resource: this.image.createView() },
            { binding: 3, resource: { buffer: this.uniform } },
            { binding: 4, resource: { buffer: this.bvhNodes } },
            { binding: 5, resource: { buffer: this.bvhIndices } },
          ],
        });
        const encoder = this.device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(this.compute);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(
          Math.ceil(this.canvas.width / 8),
          Math.ceil(this.canvas.height / 8),
        );
        pass.end();
        const screen = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: this.context.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: [0, 0, 0, 1],
            },
          ],
        });
        screen.setPipeline(this.present);
        screen.setBindGroup(0, this.presentation);
        screen.draw(3);
        screen.end();
        this.device.queue.submit([encoder.finish()]);
        await this.device.queue.onSubmittedWorkDone();
        if (revision === this.revision && this.available) {
          this.samples++;
          this.elapsed = performance.now() - this.started;
          element('#status').textContent =
            `${this.canvas.width} × ${this.canvas.height} · ${this.samples}/${this.settings.samples} samples · ${this.triangles.toLocaleString()} triangles · ${this.settings.traversal} · ${this.elapsed.toFixed(0)} ms elapsed`;
        }
        // Bounded queue: one sample in flight; yield so interaction can replace it.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      this.running = false;
    }
  }
}

async function start() {
  const gpu = navigator.gpu;
  if (!gpu) throw new Error('WebGPU unavailable. Use a supporting browser on localhost or HTTPS.');
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const device = await adapter.requestDevice();
  try {
    const canvas = element<HTMLCanvasElement>('#canvas');
    const query = new URLSearchParams(location.search);
    const width = Number(query.get('width') ?? 512);
    canvas.width = width;
    canvas.height = resolutionHeight(width);
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas unavailable');
    const format = gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: traceShader });
    const compilation = await module.getCompilationInfo();
    const errors = compilation.messages.filter((message) => message.type === 'error');
    if (errors.length) throw new Error(errors.map((error) => error.message).join('\n'));
    const compute = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    });
    const displayModule = device.createShaderModule({ code: PRESENT_SHADER });
    const present = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: displayModule, entryPoint: 'vs' },
      fragment: { module: displayModule, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
    context.configure({ device, format, alphaMode: 'opaque' });
    const experiment = new TracingExperiment(canvas, device, context, compute, present, {
      samples: 32,
      bounces: 3,
      shadows: true,
      seed: 0,
      lightRadius: 0.5,
      traversal: 'bvh',
    });
    const view = createModeler({ backend: experiment });
    view.resize(canvas.width, canvas.height, 1);
    for (const [name, preset] of Object.entries(SCENES)) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = preset.label;
      element<HTMLSelectElement>('#scene').append(option);
    }
    for (const choice of [...new Set([...RESOLUTION_WIDTHS, width])].sort((a, b) => a - b)) {
      const option = document.createElement('option');
      option.value = String(choice);
      option.textContent = `${choice} × ${resolutionHeight(choice)}`;
      element<HTMLSelectElement>('#resolution').append(option);
    }
    const initialScene = query.get('scene') ?? 'boxes';
    if (!Object.hasOwn(SCENES, initialScene)) throw new Error('Unknown initial scene');
    let desiredScene = initialScene as SceneName;
    let desiredWidth = width;
    let loadedScene: SceneName | null = null;
    let viewRequest = 0;
    const applySelection = async () => {
      const request = ++viewRequest;
      element<HTMLFieldSetElement>('#controls').disabled = true;
      element('#status').textContent =
        `Preparing ${SCENES[desiredScene].label} at ${desiredWidth} × ${resolutionHeight(desiredWidth)}…`;
      await experiment.pause();
      // Let the loading state paint before synchronous scene/BVH construction.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (request !== viewRequest) return;
      if (!experiment.isAvailable()) throw new Error('Experiment unavailable');
      if (loadedScene !== desiredScene) {
        experiment.selectScene(desiredScene);
        const compiled = view.compile(SCENES[desiredScene].source);
        if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
        view.resetCamera();
        loadedScene = desiredScene;
      }
      view.resize(desiredWidth, resolutionHeight(desiredWidth), 1);
      element<HTMLSelectElement>('#scene').value = desiredScene;
      element<HTMLSelectElement>('#resolution').value = String(desiredWidth);
      const stats = experiment.stats();
      element<HTMLSelectElement>('#traversal').value = stats.traversal;
      element<HTMLOptionElement>('#brute-option').disabled = stats.triangles > 20000;
      element('#scene-info').textContent =
        `${SCENES[desiredScene].label} · ${stats.triangles.toLocaleString()} triangles · ${stats.bvhNodes.toLocaleString()} BVH nodes · ${stats.bvhBuildMs.toFixed(0)} ms CPU BVH build`;
      experiment.resume();
      element<HTMLFieldSetElement>('#controls').disabled = false;
    };
    const selectScene = async (name: SceneName) => {
      if (!Object.hasOwn(SCENES, name)) throw new Error('Unknown scene');
      desiredScene = name;
      await applySelection();
    };
    const setResolution = async (nextWidth: number) => {
      resolutionHeight(nextWidth);
      desiredWidth = nextWidth;
      await applySelection();
    };
    await applySelection();
    const detach = attachOrbitControls(view, canvas, { invertY: true });
    for (const selector of ['#samples', '#bounces', '#shadows']) {
      element(selector).addEventListener('change', () =>
        experiment.configure({
          samples: Number(element<HTMLSelectElement>('#samples').value),
          bounces: Number(element<HTMLSelectElement>('#bounces').value),
          shadows: element<HTMLInputElement>('#shadows').checked,
        }),
      );
    }
    element('#scene').addEventListener('change', () => {
      void selectScene(element<HTMLSelectElement>('#scene').value as SceneName).catch(
        (error: unknown) => {
          element('#error').textContent = String(error);
          view.dispose();
        },
      );
    });
    element('#resolution').addEventListener('change', () => {
      void setResolution(Number(element<HTMLSelectElement>('#resolution').value)).catch(
        (error: unknown) => {
          element('#error').textContent = String(error);
          view.dispose();
        },
      );
    });
    element('#traversal').addEventListener('change', () =>
      experiment.configure({
        traversal: element<HTMLSelectElement>('#traversal').value as Settings['traversal'],
      }),
    );
    element('#light-radius').addEventListener('input', () => {
      const lightRadius = Number(element<HTMLInputElement>('#light-radius').value);
      element('#light-radius-value').textContent = lightRadius.toFixed(2);
      experiment.configure({ lightRadius });
    });
    element('#restart').addEventListener('click', () => experiment.configure({}));
    element('#reset').addEventListener('click', () => view.resetCamera());
    element<HTMLFieldSetElement>('#controls').disabled = false;
    const api = {
      stats: () => experiment.stats(),
      render: async (settings: Partial<Settings>) => {
        experiment.configure(settings);
        await experiment.idle();
        return experiment.stats();
      },
      idle: () => experiment.idle(),
      readRadiance: () => experiment.readRadiance(),
      selectScene,
      setResolution,
      orbit: (dx: number, dy: number) => view.orbit(dx, dy),
      reset: () => view.resetCamera(),
      adapter: {
        vendor: adapter.info.vendor,
        architecture: adapter.info.architecture,
        description: adapter.info.description,
        device: adapter.info.device,
      },
      dispose: () => {
        detach();
        view.dispose();
      },
    };
    Object.assign(window, { spike: api });
    window.addEventListener('pagehide', () => api.dispose(), { once: true });
    return api;
  } catch (error) {
    device.destroy();
    throw error;
  }
}

void start().catch((error: unknown) => {
  element('#error').textContent = String(error);
  element('#status').textContent = 'WebGPU experiment could not start';
});
