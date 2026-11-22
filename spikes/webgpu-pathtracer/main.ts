import { createModeler } from '../../src/api/index.js';
import { attachOrbitControls } from '../../src/camera/index.js';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import type { RenderBackend, RenderFrame } from '../../src/render/types.js';
import { BvhDiffuse, emptyDiffusePreparation } from './bvh-diffuse.js';
import { type BvhStrategy, DEFAULT_BVH_STRATEGY, bvhStrategyFromQuery } from './bvh-strategy.js';
import { buildBvh } from './bvh.js';
import {
  MAX_CAMERA_SAMPLES,
  cameraFlags,
  cameraOffset,
  validateCameraSamples,
} from './camera-sampling.js';
import { type TraceResources, traceGroups, tracingLayout } from './compute-layout.js';
import { validateDenoise } from './denoise-source.js';
import { DiffuseDenoiser } from './denoise.js';
import { type IndirectMode, validateIndirect } from './diffuse-summary.js';
import displayShader from './display.wgsl?raw';
import { type LoopMode, loopModeFromQuery, loopSource } from './loop-source.js';
import { appendMirrorPanels, packTriangles } from './mirror-geometry.js';
import {
  type MapProjection,
  type MapSize,
  type MapTriangleBatch,
  OcclusionMaps,
  emptyPreparation,
  validateMapSize,
  validateMapTriangleBatch,
} from './occlusion-maps.js';
import {
  type AtlasCandidates,
  type AtlasClipping,
  validateAtlasCandidates,
  validateAtlasClipping,
} from './raster-atlas.js';
import { rasterGrid } from './raster-grid.js';
import { DEFAULT_RASTER_TEAM, type RasterTeam, validateRasterTeam } from './raster-team.js';
import { SCENES, type SceneName, type ScenePreset, prepareStudio } from './scenes.js';
import { MAX_BATCH_SAMPLES, batchSize, shouldPresent } from './scheduling.js';
import { validateProbeSettings } from './surface-probe-data.js';
import { SurfaceProbes } from './surface-probes.js';
import { GpuTimer, TIMING_BATCH_SIZE, TimingRun } from './timing.js';
import traceShader from './trace.wgsl?raw';

interface Settings {
  denoise: boolean;
  probeBudget: number;
  probeSimplified: boolean;
  indirectMode: IndirectMode;
  proxyAngle: number;
  proxySamples: number;
  samples: number;
  shadowSamples: number;
  mapSize: MapSize;
  mapTriangleBatch: MapTriangleBatch;
  cameraSamples: number;
  bounces: number;
  shadows: boolean;
  seed: number;
  lightRadius: number;
  traversal: 'bvh' | 'brute-force';
  shadowTraversal: 'any-hit' | 'closest-hit';
  shadowMode: 'rays' | 'occlusion-map' | 'raster-map' | 'atlas-map';
  atlasCandidates: AtlasCandidates;
  atlasCompaction: boolean;
  atlasClipping: AtlasClipping;
  rasterBatch: 'hits' | 'triangles' | 'packets';
  rasterTeam: RasterTeam;
  gpuTiming: boolean;
  batching: boolean;
  mapBatching: boolean;
}

const UNIFORM_SLOTS = MAX_BATCH_SAMPLES * MAX_CAMERA_SAMPLES;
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
  private mirrorTriangles = 0;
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
  private presentation: GPUBindGroup;
  private readonly uniformStride: number;
  private groups: GPUBindGroup[] = [];
  private readonly timer: GpuTimer | null;
  private readonly diffuse: BvhDiffuse;
  private readonly denoiser: DiffuseDenoiser;
  private readonly probes: SurfaceProbes;
  private diffusePreparation = emptyDiffusePreparation();
  private readonly dummyHits: GPUBuffer;
  private readonly dummyMaps: GPUBuffer;
  private timing = new TimingRun();
  private mapPreparation = emptyPreparation();
  private sampleMs = 0;
  private previousBatch = 1;
  private lastPreview = 0;
  private progress = this.emptyProgress();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly device: GPUDevice,
    private readonly context: GPUCanvasContext,
    private readonly compute: GPUComputePipeline,
    private readonly present: GPURenderPipeline,
    private readonly maps: OcclusionMaps,
    private settings: Settings,
    private readonly loopMode: LoopMode = 'original',
    private readonly bvhStrategy: BvhStrategy = DEFAULT_BVH_STRATEGY,
  ) {
    this.timer = device.features.has('timestamp-query') ? new GpuTimer(device) : null;
    this.denoiser = new DiffuseDenoiser(device, compute.getBindGroupLayout(0), loopMode);
    this.probes = new SurfaceProbes(
      device,
      compute.getBindGroupLayout(0),
      this.denoiser.layout,
      loopMode,
    );
    this.diffuse = new BvhDiffuse(
      device,
      compute.getBindGroupLayout(0),
      loopMode,
      this.denoiser.layout,
    );
    const alignment = device.limits.minUniformBufferOffsetAlignment;
    this.uniformStride = Math.ceil(128 / alignment) * alignment;
    // Each queued dispatch reads a separate immutable aligned slot. The final
    // slot holds presentation dimensions and is changed only when resizing.
    this.uniform = device.createBuffer({
      size: this.uniformStride * (UNIFORM_SLOTS + 1),
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.dummyHits = device.createBuffer({ size: 64, usage: GPUBufferUsage.STORAGE });
    this.dummyMaps = device.createBuffer({ size: 32, usage: GPUBufferUsage.STORAGE });
    const targets = this.createTargets(canvas.width, canvas.height);
    this.sums = targets.sums;
    this.presentation = targets.presentation;
    this.syncMapControls();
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
    this.sums = targets.sums;
    this.presentation = targets.presentation;
    this.canvas.width = backingWidth;
    this.canvas.height = backingHeight;
    this.createGroups();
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
    try {
      const presentation = this.device.createBindGroup({
        layout: this.present.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: sums } },
          {
            binding: 1,
            resource: {
              buffer: this.uniform,
              offset: this.uniformStride * UNIFORM_SLOTS,
              size: 16,
            },
          },
        ],
      });
      this.device.queue.writeBuffer(
        this.uniform,
        this.uniformStride * UNIFORM_SLOTS,
        new Uint32Array([width, height, 0, 0]),
      );
      return { sums, presentation };
    } catch (error) {
      sums.destroy();
      throw error;
    }
  }

  private resources(): TraceResources {
    if (!this.geometry || !this.bvhNodes || !this.bvhIndices) throw new Error('No geometry');
    return {
      geometry: this.geometry,
      sums: this.sums,
      uniform: this.uniform,
      nodes: this.bvhNodes,
      indices: this.bvhIndices,
      hits: this.dummyHits,
      maps: this.dummyMaps,
    };
  }

  private createGroups(): void {
    if (!this.geometry) return;
    this.groups = traceGroups(
      this.device,
      this.compute.getBindGroupLayout(0),
      this.resources(),
      this.uniformStride,
      MAX_BATCH_SAMPLES,
    );
    if (this.mapActive()) this.ensureMaps();
  }

  private mapActive(settings = this.settings): boolean {
    return settings.shadowMode !== 'rays' && settings.shadows && settings.lightRadius > 0;
  }

  private mapProjection(): MapProjection {
    if (this.settings.shadowMode === 'atlas-map') return 'raster-atlas';
    return this.settings.shadowMode === 'raster-map'
      ? `raster-${this.settings.rasterBatch}`
      : 'angular';
  }

  private rasterTeamSize(): RasterTeam {
    return this.settings.shadowMode === 'raster-map' && this.settings.rasterBatch !== 'hits'
      ? this.settings.rasterTeam
      : 8;
  }

  private circular(): boolean {
    return this.settings.shadowMode === 'raster-map' || this.settings.shadowMode === 'atlas-map';
  }

  private ensureMaps(): void {
    this.maps.bind(
      this.resources(),
      this.uniformStride,
      MAX_BATCH_SAMPLES,
      this.canvas.width,
      this.canvas.height,
      this.settings.cameraSamples,
      this.settings.mapSize,
      this.circular() ? 1 : this.settings.mapTriangleBatch,
      this.mapProjection(),
      this.settings.shadowMode === 'atlas-map' ? this.settings.atlasCandidates : 64,
      this.settings.shadowMode === 'atlas-map' ? this.settings.atlasCompaction : true,
      this.settings.shadowMode === 'atlas-map' ? this.settings.atlasClipping : 'compute',
      this.rasterTeamSize(),
    );
  }

  private syncMapControls(): void {
    element<HTMLSelectElement>('#probe-budget').value = String(this.settings.probeBudget);
    element<HTMLInputElement>('#probe-simplified').checked = this.settings.probeSimplified;
    element<HTMLSelectElement>('#probe-budget').disabled =
      this.settings.indirectMode !== 'surface-probes';
    element<HTMLInputElement>('#probe-simplified').disabled =
      this.settings.indirectMode !== 'surface-probes';
    element('#probe-note').hidden = this.settings.indirectMode !== 'surface-probes';
    element<HTMLInputElement>('#denoise').checked = this.settings.denoise;
    element<HTMLSelectElement>('#indirect-mode').value = this.settings.indirectMode;
    element<HTMLSelectElement>('#proxy-angle').value = String(this.settings.proxyAngle);
    element<HTMLSelectElement>('#proxy-samples').value = String(this.settings.proxySamples);
    element<HTMLSelectElement>('#proxy-angle').disabled =
      this.settings.indirectMode !== 'bvh-proxies';
    element<HTMLSelectElement>('#proxy-samples').disabled =
      this.settings.indirectMode !== 'bvh-proxies';
    element('#indirect-note').hidden = !['one-bounce', 'bvh-proxies'].includes(
      this.settings.indirectMode,
    );
    element<HTMLSelectElement>('#shadow-mode').value = this.settings.shadowMode;
    element<HTMLSelectElement>('#map-size').value = String(this.settings.mapSize);
    element<HTMLSelectElement>('#map-size').disabled = !this.mapActive();
    for (const size of [4, 6, 8] as const) {
      const option = element<HTMLOptionElement>(`#map-size option[value="${size}"]`);
      option.textContent = this.circular()
        ? `${size}×${size} · ${rasterGrid(size).count} active cells`
        : `${size}×${size} · ${size * size} directions`;
    }
    element<HTMLSelectElement>('#map-triangle-batch').value = String(
      this.settings.mapTriangleBatch,
    );
    element<HTMLSelectElement>('#map-triangle-batch').disabled =
      !this.mapActive() || this.circular();
    element<HTMLSelectElement>('#raster-batch').value = this.settings.rasterBatch;
    element<HTMLSelectElement>('#raster-batch').disabled =
      !this.mapActive() || this.settings.shadowMode !== 'raster-map';
    element<HTMLSelectElement>('#raster-team').value = String(this.settings.rasterTeam);
    element<HTMLSelectElement>('#raster-team').disabled =
      !this.mapActive() ||
      this.settings.shadowMode !== 'raster-map' ||
      this.settings.rasterBatch === 'hits';
    element('#raster-note').hidden = !this.circular();
    element<HTMLSelectElement>('#atlas-candidates').value = String(this.settings.atlasCandidates);
    element<HTMLSelectElement>('#atlas-candidates').disabled =
      !this.mapActive() || this.settings.shadowMode !== 'atlas-map';
    element<HTMLSelectElement>('#atlas-clipping').value = this.settings.atlasClipping;
    element<HTMLSelectElement>('#atlas-clipping').disabled =
      !this.mapActive() || this.settings.shadowMode !== 'atlas-map';
    element<HTMLOptionElement>('#atlas-clipping option[value=hardware]').disabled =
      !this.device.features.has('clip-distances');
    element<HTMLInputElement>('#atlas-compaction').checked = this.settings.atlasCompaction;
    element<HTMLInputElement>('#atlas-compaction').disabled =
      !this.mapActive() || this.settings.shadowMode !== 'atlas-map';
    element('#map-grid-note').textContent = this.circular()
      ? 'Cartesian cell centers; gray corners are outside the light cone.'
      : 'Columns: radial cosine; rows: azimuth.';
    const preview = element<HTMLCanvasElement>('#map-canvas');
    if (preview.width !== this.settings.mapSize) {
      preview.width = preview.height = this.settings.mapSize;
      element('#map-info').textContent = 'Inspect after rendering completes.';
    }
    preview.setAttribute(
      'aria-label',
      `${this.settings.mapSize} by ${this.settings.mapSize} ${this.mapProjection()} occlusion map`,
    );
    element<HTMLInputElement>('#map-batching').checked = this.settings.mapBatching;
    element<HTMLInputElement>('#map-batching').disabled = !this.mapActive();
    element<HTMLSelectElement>('#camera-samples').value = String(this.settings.cameraSamples);
    element<HTMLSelectElement>('#camera-samples').disabled = !this.mapActive();
    const inspector = element<HTMLSelectElement>('#map-camera');
    if (inspector.options.length !== this.settings.cameraSamples) {
      inspector.replaceChildren(
        ...Array.from(
          { length: this.settings.cameraSamples },
          (_, camera) => new Option(`Camera ${camera + 1}`, String(camera)),
        ),
      );
    }
    element<HTMLSelectElement>('#shadow-samples').value = String(this.settings.shadowSamples);
    element<HTMLSelectElement>('#shadow-samples').disabled = !this.mapActive();
    element<HTMLOptionElement>('#brute-option').disabled =
      this.settings.shadowMode !== 'rays' ||
      this.settings.indirectMode !== 'paths' ||
      this.triangles > 20000;
    element('#map-inspector').hidden = !this.mapActive();
    element('#map-mode-note').hidden = this.settings.shadowMode === 'rays';
  }

  async readOcclusionMap(x: number, y: number, camera = 0) {
    await this.idle();
    if (this.running || this.samples !== this.settings.samples)
      throw new Error('Rendering changed; inspect after completion');
    if (!this.mapActive() || !this.samples)
      throw new Error('Enable occlusion maps, shadows and a nonzero light radius first');
    const revision = this.revision;
    const result = await this.maps.read(x, y, camera);
    if (!this.available || revision !== this.revision)
      throw new Error('Image changed; inspect again');
    return {
      ...result,
      x,
      y,
      revision,
      cameraSample: camera,
      cameraSamples: this.settings.cameraSamples,
      subpixel: cameraOffset(this.settings.cameraSamples, camera),
      shadowPass: this.maps.shadowSamples,
      cacheGeneration: this.maps.builds,
      size: this.settings.mapSize,
    };
  }

  upload(input: GeometryBuffers): void {
    if (input.bones.some((bone) => bone !== 0))
      throw new Error('This experiment accepts static bone-zero geometry only');
    const preset: ScenePreset = SCENES[this.sceneName];
    const prepared = prepareStudio(input, preset.studio);
    const mirror = preset.mirrors ? appendMirrorPanels(prepared.buffers, prepared.wall) : null;
    const buffers = mirror?.buffers ?? prepared.buffers;
    this.mirrorTriangles = mirror ? buffers.positions.length / 12 - mirror.firstMirror : 0;
    this.scale = prepared.scale;
    this.offset = prepared.offset;
    const start = performance.now();
    const bvh = buildBvh(buffers.positions, this.bvhStrategy);
    this.buildMs = performance.now() - start;
    this.nodeCount = bvh.nodeCount;
    this.builds++;
    this.geometry?.destroy();
    this.bvhNodes?.destroy();
    this.bvhIndices?.destroy();
    this.triangles = Math.floor(buffers.positions.length / 12);
    if (!this.triangles) throw new Error('The experiment needs at least one triangle');
    const packed = packTriangles(buffers, mirror?.firstMirror);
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
    this.diffuse.setGeometry(packed, bvh);
    this.probes.setGeometry(packed, bvh);
    this.createGroups();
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
    validateDenoise(next.denoise);
    validateProbeSettings(next.probeBudget, next.probeSimplified);
    validateIndirect(next.indirectMode, next.proxyAngle, next.proxySamples);
    if (next.indirectMode !== 'paths' && next.traversal !== 'bvh')
      throw new Error('Experimental indirect modes require BVH traversal');
    validateCameraSamples(next.cameraSamples);
    validateMapSize(next.mapSize);
    validateAtlasCandidates(next.atlasCandidates);
    validateAtlasClipping(next.atlasClipping);
    if (next.atlasClipping === 'hardware' && !this.device.features.has('clip-distances'))
      throw new Error('Atlas hardware clipping requires clip-distances');
    if (typeof next.atlasCompaction !== 'boolean')
      throw new Error('Atlas compaction must be boolean');
    validateMapTriangleBatch(next.mapTriangleBatch);
    validateRasterTeam(next.rasterTeam);
    if (!Number.isInteger(next.samples) || next.samples < 1 || next.samples > 1024)
      throw new Error('Samples must be an integer in 1..1024');
    if (!Number.isInteger(next.shadowSamples) || next.shadowSamples < 1 || next.shadowSamples > 16)
      throw new Error('Shadow passes must be an integer in 1..16');
    if (![1, 3, 8].includes(next.bounces)) throw new Error('Surface budget must be 1, 3 or 8');
    if (!Number.isInteger(next.seed) || next.seed < 0 || next.seed > 0xffffffff)
      throw new Error('Seed must be uint32');
    if (typeof next.shadows !== 'boolean') throw new Error('Shadows must be boolean');
    if (typeof next.gpuTiming !== 'boolean') throw new Error('GPU timing must be boolean');
    if (typeof next.mapBatching !== 'boolean') throw new Error('Map batching must be boolean');
    if (typeof next.batching !== 'boolean') throw new Error('Batching must be boolean');
    if (!Number.isFinite(next.lightRadius) || next.lightRadius < 0 || next.lightRadius > 1)
      throw new Error('Light radius must be finite and in 0..1');
    if (!['hits', 'triangles', 'packets'].includes(next.rasterBatch))
      throw new Error('Raster batching must be hits, triangles or packets');
    if (
      next.shadowMode !== 'rays' &&
      next.shadowMode !== 'occlusion-map' &&
      next.shadowMode !== 'raster-map' &&
      next.shadowMode !== 'atlas-map'
    )
      throw new Error('Unknown shadow mode');
    if (next.shadowMode !== 'rays' && next.traversal !== 'bvh')
      throw new Error('Occlusion maps require BVH traversal');
    if (next.traversal !== 'bvh' && next.traversal !== 'brute-force')
      throw new Error('Unknown traversal mode');
    if (next.shadowTraversal !== 'any-hit' && next.shadowTraversal !== 'closest-hit')
      throw new Error('Unknown shadow traversal mode');
    if (next.traversal === 'brute-force' && this.triangles > 20000)
      throw new Error('Brute force is limited to 20000 triangles; select a smaller scene');
    this.settings = next;
    this.syncMapControls();
    this.restart();
  }

  stats() {
    return {
      ...this.settings,
      denoising: this.denoiser.stats(),
      surfaceProbes: this.probes.stats(),
      diffuseProxies: { ...this.diffuse.stats(), ...this.diffusePreparation },
      loopMode: this.loopMode,
      bvhStrategy: this.bvhStrategy,
      mapProjection: this.mapProjection(),
      mapActiveCells: this.circular()
        ? rasterGrid(this.settings.mapSize).count
        : this.settings.mapSize * this.settings.mapSize,
      mapActive: this.mapActive(),
      mapCells: this.settings.mapSize * this.settings.mapSize,
      cameraPaths: this.samples * (this.mapActive() ? this.settings.cameraSamples : 1),
      mapCacheBytes: this.maps.cacheBytes,
      atlasScratchBytes: this.maps.atlasBytes,
      atlasActiveScratchBytes: this.maps.atlasActiveBytes,
      atlasHardwareClipping: this.device.features.has('clip-distances'),
      mapBuilds: this.maps.builds,
      mapPasses: this.maps.passes,
      mapDispatches: this.maps.dispatches,
      mapPreparation: {
        ...this.mapPreparation,
        atlas: this.mapPreparation.atlas ? { ...this.mapPreparation.atlas } : null,
        projection: this.mapPreparation.projection ? { ...this.mapPreparation.projection } : null,
      },
      completedSamples: this.samples,
      revision: this.revision,
      uploads: this.uploads,
      scene: this.sceneName,
      bvhNodes: this.nodeCount,
      bvhBuilds: this.builds,
      bvhBuildMs: this.buildMs,
      triangles: this.triangles,
      mirrorTriangles: this.mirrorTriangles,
      available: this.available,
      elapsedMs: this.elapsed,
      width: this.canvas.width,
      height: this.canvas.height,
      ...this.progress,
      timings: this.timing.snapshot(
        this.timer !== null,
        this.timer !== null && this.settings.gpuTiming,
      ),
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

  async readRadiance(filtered = false): Promise<number[]> {
    if (filtered && !this.settings.denoise) throw Error('Enable diffuse denoising first');
    return this.readBuffer(filtered ? 'filtered' : 'raw');
  }

  async readDenoiseGuides(): Promise<number[]> {
    if (!this.settings.denoise) throw Error('Enable diffuse denoising first');
    return this.readBuffer('guides');
  }

  async readSurfaceProbes() {
    await this.idle();
    if (
      this.settings.indirectMode !== 'surface-probes' ||
      this.running ||
      this.samples !== this.settings.samples
    )
      throw Error('Complete a surface-probe render first');
    const revision = this.revision;
    const data = await this.probes.read();
    if (!this.available || revision !== this.revision) throw Error('Image changed; read again');
    return data;
  }

  private async readBuffer(kind: 'raw' | 'filtered' | 'guides'): Promise<number[]> {
    await this.idle();
    if (this.running || this.samples !== this.settings.samples)
      throw Error('Read after rendering completes');
    if (kind !== 'raw' && !this.settings.denoise) throw Error('Enable diffuse denoising first');
    const revision = this.revision;
    const source =
      kind === 'raw'
        ? this.sums
        : kind === 'filtered'
          ? this.denoiser.buffer
          : this.denoiser.guides;
    const divisor = kind === 'raw' ? this.samples : 1;
    const buffer = this.device.createBuffer({
      size: source.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(source, 0, buffer, 0, source.size);
      this.device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      if (!this.available || revision !== this.revision) throw Error('Image changed; read again');
      return Array.from(new Float32Array(buffer.getMappedRange()), (value) => value / divisor);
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
    this.maps.dispose();
    this.diffuse.dispose();
    this.denoiser.dispose();
    this.probes.dispose();
    this.dummyHits.destroy();
    this.dummyMaps.destroy();
    this.timer?.dispose();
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
    this.timing = new TimingRun();
    this.mapPreparation = emptyPreparation();
    this.diffusePreparation = emptyDiffusePreparation();
    this.denoiser.reset();
    this.sampleMs = 0;
    this.previousBatch = 1;
    this.lastPreview = 0;
    this.progress = this.emptyProgress();
    this.started = performance.now();
    if (!this.suspended && this.frame && this.geometry && this.available) {
      const status = element('#status');
      const timings = element('#timing-status');
      if (status.textContent !== 'Rendering…') status.textContent = 'Rendering…';
      if (timings.textContent) timings.textContent = '';
    }
    if (this.running || this.suspended || !this.frame || !this.geometry || !this.available) return;
    this.running = true;
    this.work = this.pump().catch((error: unknown) => this.fail(String(error)));
  }

  private emptyProgress() {
    return {
      completedBatches: 0,
      presentations: 0,
      presentedSamples: 0,
      firstPresentedSamples: 0,
      maxBatchSamples: 0,
    };
  }

  private async pump(): Promise<void> {
    try {
      while (this.available && !this.suspended && this.samples < this.settings.samples) {
        const revision = this.revision;
        const timing = this.timing;
        const timer = this.settings.gpuTiming ? this.timer : null;
        const mapped = this.mapActive();
        const cameras = mapped ? this.settings.cameraSamples : 1;
        const cpuStart = performance.now();
        const frame = this.frame;
        if (!frame || !this.geometry || !this.bvhNodes || !this.bvhIndices) break;
        const first = this.samples;
        const count = batchSize(
          first,
          this.settings.samples,
          this.previousBatch,
          this.sampleMs,
          this.settings.batching,
        );
        const last = first + count - 1;
        const refresh = shouldPresent(
          first,
          count,
          this.settings.samples,
          cpuStart - this.lastPreview,
          count * this.sampleMs,
          this.settings.batching,
        );
        const data = new ArrayBuffer(this.uniformStride * count * cameras);
        const inverse = inverseMatrix(frame.viewProjection);
        for (let column = 0; column < 4; column++)
          for (let axis = 0; axis < 3; axis++)
            inverse[column * 4 + axis] =
              (inverse[column * 4 + axis] as number) * this.scale +
              (this.offset[axis] as number) * (inverse[column * 4 + 3] as number);
        const studio = SCENES[this.sceneName].studio;
        for (let dispatch = 0; dispatch < count * cameras; dispatch++) {
          const slot = Math.floor(dispatch / cameras);
          const camera = dispatch % cameras;
          const floats = new Float32Array(data, dispatch * this.uniformStride, 32);
          const integers = new Uint32Array(data, dispatch * this.uniformStride, 32);
          floats.set(inverse, 0);
          floats.set(studio ? [-3, 7, -4] : (frame.lights?.[0]?.position ?? [0, 1, 0]), 16);
          floats[19] = this.settings.lightRadius;
          floats.set(studio ? [60, 56, 50] : (frame.lights?.[0]?.color ?? [0, 0, 0]), 20);
          integers.set([this.canvas.width, this.canvas.height, this.triangles, first + slot], 24);
          const flags =
            +(this.settings.traversal === 'bvh') |
            (this.settings.shadowTraversal === 'any-hit' ? 2 : 0);
          integers.set(
            [
              this.settings.bounces,
              +this.settings.shadows,
              this.settings.seed,
              mapped ? cameraFlags(flags, cameras, camera) : flags,
            ],
            28,
          );
        }
        let preparationMs = 0;
        const indirectStart = performance.now();
        const current = () => this.available && !this.suspended && revision === this.revision;
        const denoising = this.settings.denoise
          ? await this.denoiser.prepare(
              this.canvas.width,
              this.canvas.height,
              this.sums,
              this.uniform,
              this.uniformStride * UNIFORM_SLOTS,
              this.present.getBindGroupLayout(0),
              mapped,
              this.settings.indirectMode === 'paths',
              current,
            )
          : null;
        if (!current()) continue;
        const indirect =
          this.settings.indirectMode === 'paths'
            ? null
            : this.settings.indirectMode === 'surface-probes'
              ? await this.probes.prepare(
                  this.settings.probeBudget,
                  this.settings.probeSimplified,
                  mapped,
                  this.resources(),
                  new Uint8Array(data, 0, 128),
                  timer !== null,
                  current,
                  this.settings.denoise,
                  first === 0,
                )
              : await this.diffuse.prepare(
                  this.settings.indirectMode,
                  this.settings.proxyAngle,
                  this.settings.proxySamples,
                  mapped,
                  this.resources(),
                  new Uint8Array(data, 0, 128),
                  timer !== null,
                  current,
                  this.settings.denoise,
                );
        if (!this.available || this.suspended || revision !== this.revision) continue;
        preparationMs += performance.now() - indirectStart;
        if (indirect && 'preparation' in indirect && first === 0)
          this.diffusePreparation = indirect.preparation as ReturnType<
            typeof emptyDiffusePreparation
          >;
        if (mapped && first === 0) {
          const preparationStart = performance.now();
          this.ensureMaps();
          const key = JSON.stringify([
            this.uploads,
            this.key,
            this.canvas.width,
            this.canvas.height,
            this.settings.seed,
            this.settings.lightRadius,
            this.settings.shadowSamples,
            this.settings.mapSize,
            this.circular() ? 1 : this.settings.mapTriangleBatch,
            this.mapProjection(),
            this.settings.shadowMode === 'atlas-map' ? this.settings.atlasCandidates : 0,
            this.settings.shadowMode === 'atlas-map' ? this.settings.atlasCompaction : true,
            this.settings.shadowMode === 'atlas-map' ? this.settings.atlasClipping : 'compute',
            this.rasterTeamSize(),
            cameras,
            this.settings.mapBatching,
          ]);
          const preparation = await this.maps.prepare(
            key,
            new Uint8Array(data, 0, 128),
            this.settings.shadowSamples,
            timer,
            () => this.available && !this.suspended && revision === this.revision,
            this.settings.mapBatching,
          );
          if (!preparation || !this.available || this.suspended || revision !== this.revision)
            continue;
          this.mapPreparation = preparation;
          preparationMs += performance.now() - preparationStart;
        }
        this.device.queue.writeBuffer(this.uniform, 0, data);
        const encoder = this.device.createCommandEncoder();
        const groups = mapped ? this.maps.groups : this.groups;
        for (let slot = 0; slot < count; slot++) {
          // Resolve all camera paths before averaging cached direct light.
          for (let camera = 0; camera < cameras; camera++) {
            const pass = encoder.beginComputePass(
              timer && (camera === 0 || camera === cameras - 1)
                ? {
                    timestampWrites: timer.writes(
                      first + slot,
                      'compute',
                      camera === 0,
                      camera === cameras - 1,
                    ),
                  }
                : {},
            );
            pass.setPipeline(
              indirect?.pipeline ??
                denoising?.pipeline ??
                (mapped ? this.maps.trace : this.compute),
            );
            pass.setBindGroup(0, groups[slot * cameras + camera] as GPUBindGroup);
            if (denoising) pass.setBindGroup(1, denoising.group);
            if (indirect) {
              if (!denoising)
                pass.setBindGroup(
                  1,
                  this.settings.indirectMode === 'surface-probes'
                    ? this.probes.emptyGroup
                    : this.diffuse.emptyGroup,
                );
              pass.setBindGroup(2, indirect.group);
            }
            pass.dispatchWorkgroups(
              Math.ceil(this.canvas.width / 8),
              Math.ceil(this.canvas.height / 8),
            );
            pass.end();
          }
          if (mapped)
            for (let camera = 0; camera < cameras; camera++)
              this.maps.encodeCombine(encoder, first + slot, slot, timer, camera);
        }
        const denoiseBytes =
          refresh && denoising
            ? this.denoiser.encode(encoder, this.canvas.width, this.canvas.height, timer !== null)
            : 0;
        if (refresh) {
          const screen = encoder.beginRenderPass({
            ...(timer ? { timestampWrites: timer.writes(last, 'presentation') } : {}),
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
          screen.setBindGroup(
            0,
            denoising ? (this.denoiser.presentation as GPUBindGroup) : this.presentation,
          );
          screen.draw(3);
          screen.end();
        }
        const readbackBytes = timer?.resolveBatch(encoder, last, this.settings.samples) ?? 0;
        this.device.queue.submit([encoder.finish()]);
        const submitted = performance.now();
        await this.device.queue.onSubmittedWorkDone();
        const completed = performance.now();
        if (revision === this.revision && this.available)
          timing.recordBatch(first, count, refresh, mapped, false);
        if (readbackBytes && timer && revision === this.revision && this.available) {
          const timestamps = await timer.read(readbackBytes);
          if (revision === this.revision && this.available) {
            timing.addGpu(timestamps, Math.floor(first / TIMING_BATCH_SIZE) * TIMING_BATCH_SIZE);
            timing.readback.push(performance.now() - completed);
          }
        }
        if (denoiseBytes) await this.denoiser.collect(denoiseBytes, current);
        if (revision === this.revision && this.available) {
          timing.cpuEncode.push(submitted - cpuStart - preparationMs);
          timing.queueWait.push(completed - submitted);
          timing.sampleCounts.push(count);
          this.samples += count;
          this.previousBatch = count;
          this.sampleMs =
            timer && timing.latestSampleMs !== null && timing.latestSampleMs > 0
              ? timing.latestSampleMs
              : (completed - submitted) / count;
          this.progress.completedBatches++;
          this.progress.maxBatchSamples = Math.max(this.progress.maxBatchSamples, count);
          this.elapsed = performance.now() - this.started;
          if (refresh) {
            this.progress.presentations++;
            this.progress.presentedSamples = this.samples;
            if (!this.progress.firstPresentedSamples)
              this.progress.firstPresentedSamples = this.samples;
            this.lastPreview = performance.now();
          }
          if (this.samples === this.settings.samples) this.showReport();
        }
        // One bounded work batch in flight; yield so interaction can replace it.
        if (this.samples < this.settings.samples) {
          const yieldStart = performance.now();
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          if (revision === this.revision && this.available)
            timing.schedulerYield.push(performance.now() - yieldStart);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private showReport(): void {
    element('#status').textContent =
      `${this.canvas.width} × ${this.canvas.height} · ${this.samples}/${this.settings.samples} samples${this.mapActive() ? ` · ${this.settings.cameraSamples} camera samples` : ''} · ${this.triangles.toLocaleString()} triangles · ${this.settings.traversal} · ${this.elapsed.toFixed(0)} ms elapsed · ${this.progress.completedBatches} batches · ${this.progress.presentations} previews`;
    const stats = this.stats().timings;
    const summary = (
      name: string,
      value: ReturnType<TimingRun['snapshot']>['compute'],
      unit: string,
    ) =>
      value
        ? `${name}: ${value.totalMs.toFixed(2)} ms total · ${value.meanMs.toFixed(3)} ms/${unit} (min ${value.minMs.toFixed(3)}, p95 ${value.p95Ms.toFixed(3)}, max ${value.maxMs.toFixed(3)})`
        : `${name}: waiting for measurements`;
    element('#timing-status').textContent = [
      ...(this.settings.indirectMode === 'surface-probes'
        ? [
            `Surface probes: ${this.probes.stats().probeCount} · ${this.probes.stats().reused ? 'cached' : `${this.probes.stats().wallMs.toFixed(0)} ms bake / ${this.probes.stats().gpuMs?.toFixed(2) ?? 'unavailable'} ms GPU`} · ${this.probes.stats().selectedTriangles} projected triangles over probes · ${(this.probes.stats().probeBytes / 1024).toFixed(1)} KiB cache · ${(this.probes.stats().scratchPeakBytes / 1048576).toFixed(2)} MiB peak scratch · ${this.probes.stats().compileMs.toFixed(0)} ms compile`,
          ]
        : []),
      ...(this.settings.denoise
        ? [
            `Diffuse denoise: 5×5 spatial · ${this.denoiser.stats().dispatches} preview filters · ${this.denoiser.stats().gpuMs?.toFixed(2) ?? 'unavailable'} ms GPU total · ${(this.denoiser.stats().bytes / 1048576).toFixed(2)} MiB · ${this.denoiser.stats().compileMs.toFixed(1)} ms pipeline lookup/compile`,
          ]
        : []),
      `Indirect lighting: ${this.settings.indirectMode}${this.settings.indirectMode === 'paths' ? '' : ' · one diffuse bounce'}`,
      ...(this.settings.indirectMode === 'bvh-proxies'
        ? [
            `Diffuse proxies: ${this.diffuse.stats().eligibleNodes} eligible nodes · ${this.diffusePreparation.reused ? 'cached lighting' : `${this.diffusePreparation.wallMs.toFixed(1)} ms lighting setup / ${this.diffusePreparation.gpuMs?.toFixed(2) ?? 'unavailable'} ms GPU`} · ${this.diffusePreparation.buildMs.toFixed(1)} ms CPU summaries · ${this.diffusePreparation.compileMs.toFixed(1)} ms pipeline lookup/compile`,
          ]
        : []),
      !stats.supported
        ? 'GPU timestamps unavailable; CPU/wall measurements only.'
        : !stats.enabled
          ? 'GPU profiling off; CPU/wall measurements only.'
          : `GPU timestamps: ${stats.measuredSamples}/${this.samples} samples measured · ${stats.invalidSamples} invalid · ${stats.readbackBatches} batched readbacks`,
      ...(this.mapActive()
        ? [
            `Shadow maps (${this.mapProjection()}): ${this.settings.mapSize}×${this.settings.mapSize} · ${this.settings.shadowMode === 'atlas-map' ? `${this.settings.atlasCandidates} candidates/window` : this.settings.shadowMode === 'raster-map' ? (this.settings.rasterBatch === 'hits' ? 'independent hits' : this.settings.rasterBatch === 'packets' ? '2×2 shared BVH frontier' : `${this.settings.rasterTeam}-triangle teams`) : `${this.settings.mapTriangleBatch} triangles/batch`} · ${this.settings.cameraSamples} camera samples × ${this.settings.shadowSamples} passes/hit · ${this.mapPreparation.reused ? 'cached' : `${this.mapPreparation.submissions} preparation submissions · ${this.mapPreparation.maxBatchChunks} max chunks/batch · ${this.mapPreparation.wallMs.toFixed(0)} ms setup`}`,
          ]
        : []),
      ...(this.mapPreparation.atlas
        ? [
            `Hardware atlas: ${this.mapPreparation.atlas.windows} windows/draws · ${this.mapPreparation.atlas.batches} readback batches · ${this.mapPreparation.atlas.maxBatchWindows} max windows/batch · ${this.mapPreparation.atlas.scheduledHits} scheduled hits · ${this.mapPreparation.atlas.candidates} candidates · ${this.mapPreparation.atlas.triangles} ${this.settings.atlasClipping === 'hardware' ? 'input triangles' : 'fan triangles'} · ${(this.maps.atlasActiveBytes / 1048576).toFixed(2)} MiB active / ${(this.maps.atlasBytes / 1048576).toFixed(2)} MiB resident`,
            `Atlas GPU: candidates/clipping ${this.mapPreparation.atlas.generationMs?.toFixed(2) ?? 'off'} ms · hardware raster ${this.mapPreparation.atlas.rasterMs?.toFixed(2) ?? 'off'} ms · reduction ${this.mapPreparation.atlas.reductionMs?.toFixed(2) ?? 'off'} ms`,
            `Atlas status wait ${this.mapPreparation.atlas.statusWaitMs.toFixed(2)} ms (includes GPU; max batch ${this.mapPreparation.atlas.maxBatchWaitMs.toFixed(2)} ms) · CPU readback ${this.mapPreparation.atlas.readbackMs.toFixed(2)} ms`,
          ]
        : []),
      ...(stats.enabled
        ? [
            summary('GPU trace', stats.compute, 'sample'),
            ...(this.mapPreparation.projection
              ? [
                  summary(
                    'GPU map projection/integration (setup)',
                    this.mapPreparation.projection,
                    'camera/shadow pass',
                  ),
                ]
              : []),
            ...(this.mapPreparation.captureMs !== null
              ? [`GPU primary capture (setup): ${this.mapPreparation.captureMs.toFixed(3)} ms`]
              : []),
            ...(stats.mapCombine
              ? [summary('GPU cached direct-light accumulation', stats.mapCombine, 'sample')]
              : []),
            summary('GPU presentation + display conversion', stats.presentation, 'refresh'),
            summary('GPU span', stats.gpuSpan, 'batch'),
          ]
        : []),
      summary('CPU encode/submit', stats.cpuEncode, 'batch'),
      summary('Submit → completion (overlaps GPU)', stats.queueWait, 'batch'),
      `Scheduler yield: ${(stats.schedulerYield?.totalMs ?? 0).toFixed(2)} ms · Timing readback: ${(stats.readback?.totalMs ?? 0).toFixed(2)} ms`,
    ].join('\n');
  }
}

async function start() {
  const gpu = navigator.gpu;
  if (!gpu) throw new Error('WebGPU unavailable. Use a supporting browser on localhost or HTTPS.');
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const query = new URLSearchParams(location.search);
  const loopMode = loopModeFromQuery(query);
  const bvhStrategy = bvhStrategyFromQuery(query);
  const timestamps = adapter.features.has('timestamp-query') && query.get('timing') !== 'off';
  const features: GPUFeatureName[] = timestamps ? ['timestamp-query'] : [];
  if (adapter.features.has('clip-distances') && query.get('clip') !== 'off')
    features.push('clip-distances');
  const device = await adapter.requestDevice({ requiredFeatures: features });
  try {
    const canvas = element<HTMLCanvasElement>('#canvas');
    const width = Number(query.get('width') ?? 512);
    canvas.width = width;
    canvas.height = resolutionHeight(width);
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas unavailable');
    const format = gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: loopSource(traceShader, loopMode) });
    const compilation = await module.getCompilationInfo();
    const errors = compilation.messages.filter((message) => message.type === 'error');
    if (errors.length) throw new Error(errors.map((error) => error.message).join('\n'));
    const layout = tracingLayout(device);
    const compute = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint: 'main' },
    });
    const maps = await OcclusionMaps.create(device, layout, module, traceShader, loopMode);
    const displayModule = device.createShaderModule({ code: displayShader });
    const present = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: displayModule, entryPoint: 'vs' },
      fragment: { module: displayModule, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
    context.configure({ device, format, alphaMode: 'opaque' });
    const experiment = new TracingExperiment(
      canvas,
      device,
      context,
      compute,
      present,
      maps,
      {
        denoise: false,
        probeBudget: 64,
        probeSimplified: true,
        indirectMode: 'paths',
        proxyAngle: 0.2,
        proxySamples: 4,
        samples: 32,
        shadowSamples: 1,
        mapSize: 8,
        mapTriangleBatch: 8,
        cameraSamples: 4,
        bounces: 3,
        shadows: true,
        seed: 0,
        lightRadius: 0.5,
        traversal: 'bvh',
        shadowTraversal: 'any-hit',
        shadowMode: 'rays',
        rasterBatch: 'triangles',
        rasterTeam: DEFAULT_RASTER_TEAM,
        atlasCandidates: 64,
        atlasCompaction: false,
        atlasClipping: 'compute',
        gpuTiming: timestamps,
        batching: true,
        mapBatching: true,
      },
      loopMode,
      bvhStrategy,
    );
    element<HTMLInputElement>('#gpu-timing').checked = timestamps;
    element<HTMLInputElement>('#gpu-timing').disabled = !timestamps;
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
    const resetCamera = () => {
      view.resetCamera();
      const preset: ScenePreset = SCENES[desiredScene];
      if (preset.cameraOrbit) view.orbit(...preset.cameraOrbit);
    };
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
        resetCamera();
        loadedScene = desiredScene;
      }
      view.resize(desiredWidth, resolutionHeight(desiredWidth), 1);
      element<HTMLSelectElement>('#scene').value = desiredScene;
      element<HTMLSelectElement>('#resolution').value = String(desiredWidth);
      const stats = experiment.stats();
      element<HTMLSelectElement>('#traversal').value = stats.traversal;
      element<HTMLOptionElement>('#brute-option').disabled =
        stats.shadowMode !== 'rays' || stats.indirectMode !== 'paths' || stats.triangles > 20000;
      element('#scene-info').textContent =
        `${SCENES[desiredScene].label} · ${stats.triangles.toLocaleString()} triangles${stats.mirrorTriangles ? ` · ${stats.mirrorTriangles} mirror triangles` : ''} · ${stats.bvhStrategy} BVH · ${stats.bvhNodes.toLocaleString()} BVH nodes · ${stats.bvhBuildMs.toFixed(0)} ms CPU BVH build · ${stats.loopMode} traversal loops`;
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
    element('#probe-budget').addEventListener('change', () =>
      experiment.configure({
        probeBudget: Number(element<HTMLSelectElement>('#probe-budget').value),
      }),
    );
    element('#probe-simplified').addEventListener('change', () =>
      experiment.configure({
        probeSimplified: element<HTMLInputElement>('#probe-simplified').checked,
      }),
    );
    element('#denoise').addEventListener('change', () =>
      experiment.configure({ denoise: element<HTMLInputElement>('#denoise').checked }),
    );
    element('#indirect-mode').addEventListener('change', () =>
      experiment.configure({
        indirectMode: element<HTMLSelectElement>('#indirect-mode').value as IndirectMode,
        traversal: 'bvh',
      }),
    );
    element('#proxy-angle').addEventListener('change', () =>
      experiment.configure({
        proxyAngle: Number(element<HTMLSelectElement>('#proxy-angle').value),
      }),
    );
    element('#proxy-samples').addEventListener('change', () =>
      experiment.configure({
        proxySamples: Number(element<HTMLSelectElement>('#proxy-samples').value),
      }),
    );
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
    element('#shadow-mode').addEventListener('change', () => {
      const shadowMode = element<HTMLSelectElement>('#shadow-mode').value as Settings['shadowMode'];
      experiment.configure({
        shadowMode,
        ...(shadowMode !== 'rays' ? { traversal: 'bvh' as const } : {}),
      });
      element<HTMLSelectElement>('#traversal').value = experiment.stats().traversal;
    });
    element('#camera-samples').addEventListener('change', () =>
      experiment.configure({
        cameraSamples: Number(element<HTMLSelectElement>('#camera-samples').value),
      }),
    );
    element('#map-size').addEventListener('change', () =>
      experiment.configure({
        mapSize: Number(element<HTMLSelectElement>('#map-size').value) as MapSize,
      }),
    );
    element('#map-triangle-batch').addEventListener('change', () =>
      experiment.configure({
        mapTriangleBatch: Number(
          element<HTMLSelectElement>('#map-triangle-batch').value,
        ) as MapTriangleBatch,
      }),
    );
    element('#atlas-clipping').addEventListener('change', () =>
      experiment.configure({
        atlasClipping: element<HTMLSelectElement>('#atlas-clipping').value as AtlasClipping,
      }),
    );
    element('#atlas-compaction').addEventListener('change', () =>
      experiment.configure({
        atlasCompaction: element<HTMLInputElement>('#atlas-compaction').checked,
      }),
    );
    element('#atlas-candidates').addEventListener('change', () =>
      experiment.configure({
        atlasCandidates: Number(
          element<HTMLSelectElement>('#atlas-candidates').value,
        ) as AtlasCandidates,
      }),
    );
    element('#raster-team').addEventListener('change', () =>
      experiment.configure({
        rasterTeam: Number(element<HTMLSelectElement>('#raster-team').value) as RasterTeam,
      }),
    );
    element('#raster-batch').addEventListener('change', () =>
      experiment.configure({
        rasterBatch: element<HTMLSelectElement>('#raster-batch').value as Settings['rasterBatch'],
      }),
    );
    element('#shadow-samples').addEventListener('change', () =>
      experiment.configure({
        shadowSamples: Number(element<HTMLSelectElement>('#shadow-samples').value),
      }),
    );
    element('#shadow-traversal').addEventListener('change', () =>
      experiment.configure({
        shadowTraversal: element<HTMLSelectElement>('#shadow-traversal')
          .value as Settings['shadowTraversal'],
      }),
    );
    element('#light-radius').addEventListener('input', () => {
      const lightRadius = Number(element<HTMLInputElement>('#light-radius').value);
      element('#light-radius-value').textContent = lightRadius.toFixed(2);
      experiment.configure({ lightRadius });
    });
    element('#restart').addEventListener('click', () => experiment.configure({}));
    element('#gpu-timing').addEventListener('change', () =>
      experiment.configure({ gpuTiming: element<HTMLInputElement>('#gpu-timing').checked }),
    );
    element('#map-batching').addEventListener('change', () =>
      experiment.configure({ mapBatching: element<HTMLInputElement>('#map-batching').checked }),
    );
    element('#batching').addEventListener('change', () =>
      experiment.configure({ batching: element<HTMLInputElement>('#batching').checked }),
    );
    element('#reset').addEventListener('click', resetCamera);
    element<HTMLFieldSetElement>('#controls').disabled = false;
    const api = {
      stats: () => experiment.stats(),
      render: async (settings: Partial<Settings>) => {
        experiment.configure(settings);
        await experiment.idle();
        return experiment.stats();
      },
      idle: () => experiment.idle(),
      readRadiance: (filtered = false) => experiment.readRadiance(filtered),
      readDenoiseGuides: () => experiment.readDenoiseGuides(),
      readSurfaceProbes: () => experiment.readSurfaceProbes(),
      readMapWork: async () => {
        await experiment.idle();
        if (!experiment.stats().mapActive) throw new Error('Occlusion maps inactive');
        return await maps.work();
      },
      readOcclusionMap: (x: number, y: number, camera = 0) =>
        experiment.readOcclusionMap(x, y, camera),
      selectScene,
      setResolution,
      orbit: (dx: number, dy: number) => view.orbit(dx, dy),
      reset: resetCamera,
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
    const inspectMap = async (x: number, y: number) => {
      try {
        const result = await api.readOcclusionMap(
          x,
          y,
          Number(element<HTMLSelectElement>('#map-camera').value),
        );
        const preview = element<HTMLCanvasElement>('#map-canvas');
        const ctx = preview.getContext('2d');
        if (!ctx) throw new Error('Map preview unavailable');
        preview.width = preview.height = result.size;
        const cells = result.size * result.size;
        const pixels = ctx.createImageData(result.size, result.size);
        for (let i = 0; i < cells; i++) {
          const color = !result.active[i]
            ? [100, 110, 125]
            : !result.valid
              ? [80, 100, 130]
              : result.cells[i]
                ? [25, 30, 40]
                : [235, 240, 250];
          pixels.data.set([...color, 255], i * 4);
        }
        ctx.putImageData(pixels, 0, 0);
        element('#map-info').textContent = result.valid
          ? `Pixel (${x}, ${y}), camera ${result.cameraSample + 1}/${result.cameraSamples} at (${result.subpixel.join(', ')}), shadow pass ${result.shadowPass}, cache ${result.cacheGeneration}, revision ${result.revision}: ${result.blockedCells}/${result.activeCells} blocked cells (${result.size}×${result.size}, ${result.projection}, ${result.excludedCells} excluded); ${result.candidates} candidate triangles.`
          : `No active primary map at pixel (${x}, ${y}), camera ${result.cameraSample + 1} (${result.size}×${result.size}, revision ${result.revision}).`;
      } catch (error) {
        element('#map-info').textContent = String(error);
      }
    };
    element('#map-inspect').addEventListener('click', () => {
      void inspectMap(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2));
    });
    canvas.addEventListener('click', (event) => {
      if (!event.shiftKey || element('#map-inspector').hidden) return;
      const rect = canvas.getBoundingClientRect();
      const x = Math.min(
        canvas.width - 1,
        Math.max(0, Math.floor(((event.clientX - rect.left) * canvas.width) / rect.width)),
      );
      const y = Math.min(
        canvas.height - 1,
        Math.max(0, Math.floor(((event.clientY - rect.top) * canvas.height) / rect.height)),
      );
      void inspectMap(x, y);
    });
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
