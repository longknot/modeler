import { createModeler } from '../../src/api/index.js';
import { attachOrbitControls } from '../../src/camera/index.js';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import type { RenderBackend, RenderFrame } from '../../src/render/types.js';
import { packRayScene } from './ball-geometry.js';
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
import { type HemisphereGeometry, validateHemisphere } from './hemisphere-data.js';
import {
  HEMISPHERE_PROJECTIONS,
  type HemisphereProjection,
  type HemisphereVisibility,
} from './hemisphere-projection.js';
import { Hemispheres } from './hemispheres.js';
import { type LoopMode, loopModeFromQuery, loopSource } from './loop-source.js';
import {
  MIRROR_SOURCES,
  MIRROR_VIEWS,
  type MirrorSource,
  type MirrorView,
  validateMirrorDiagnostic,
} from './mirror-diagnostic-data.js';
import { appendMirrorPanels } from './mirror-geometry.js';
import { type GuidedEstimator, validateGuidedEstimator } from './mirror-replacement-data.js';
import { validateGuidedBalance, validateGuidedBudget } from './normal-guided-data.js';
import {
  type NormalLighting,
  validateNormalLighting,
  validateNormalMaps,
} from './normal-map-data.js';
import { NormalMaps } from './normal-maps.js';
import { type NormalStorage, validateNormalStorage } from './normal-storage.js';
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
  type CausticMode,
  type PhotonGather,
  meshPhotons,
  photonEstimate,
  unifiedPhotons,
  validateCaustics,
  validatePhotonGather,
} from './photon-data.js';
import { PhotonCaustics } from './photons.js';
import { PlanarLighting } from './planar-lighting.js';
import { validatePlanarSamples } from './planar-mirrors.js';
import {
  type AtlasCandidates,
  type AtlasClipping,
  validateAtlasCandidates,
  validateAtlasClipping,
} from './raster-atlas.js';
import { rasterGrid } from './raster-grid.js';
import { DEFAULT_RASTER_TEAM, type RasterTeam, validateRasterTeam } from './raster-team.js';
import { applyReflectiveModel } from './scene-materials.js';
import { SCENES, type SceneName, type ScenePreset, prepareStudio } from './scenes.js';
import { MAX_BATCH_SAMPLES, batchSize, shouldPresent } from './scheduling.js';
import { appendStudioMirrorBall } from './studio-ball.js';
import { validateProbeSettings } from './surface-probe-data.js';
import { SurfaceProbes } from './surface-probes.js';
import { GpuTimer, TIMING_BATCH_SIZE, TimingRun } from './timing.js';
import traceShader from './trace.wgsl?raw';

interface Settings {
  causticMode: CausticMode;
  photonGather: PhotonGather;
  planarSamples: number;
  photonBudget: number;
  photonRadius: number;
  denoise: boolean;
  probeBudget: number;
  probeSimplified: boolean;
  indirectMode: IndirectMode;
  hemisphereProjection: HemisphereProjection;
  hemisphereVisibility: HemisphereVisibility;
  hemisphereBatching: boolean;
  hemisphereIsolate: boolean;
  hemisphereOriginalNormals: boolean;
  hemisphereMirrors: boolean;
  hemisphereSize: number;
  hemisphereGeometry: HemisphereGeometry;
  hemisphereExtent: number;
  normalMapLighting: NormalLighting;
  normalMapStorage: NormalStorage;
  normalMapSize: number;
  normalMapExtent: number;
  normalMapAngle: number;
  normalMapSamples: number;
  guidedBudget: number;
  guidedEstimator: GuidedEstimator;
  suppressMirrorChains: boolean;
  suppressUntargetedMirrors: boolean;
  guidedBalance: number;
  mirrorView: MirrorView;
  mirrorSource: MirrorSource;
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
  private mirrorModelTriangles = 0;
  private balls = 0;
  private meshTriangles = 0;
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
  private frequencyDisplay = false;
  private readonly uniformStride: number;
  private groups: GPUBindGroup[] = [];
  private readonly timer: GpuTimer | null;
  private readonly diffuse: BvhDiffuse;
  private readonly normalMaps: NormalMaps;
  private readonly denoiser: DiffuseDenoiser;
  private readonly probes: SurfaceProbes;
  private readonly hemispheres: Hemispheres;
  private readonly photons: PhotonCaustics;
  private readonly planar: PlanarLighting;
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
    this.planar = new PlanarLighting(
      device,
      compute.getBindGroupLayout(0),
      this.denoiser.layout,
      loopMode,
    );
    this.photons = new PhotonCaustics(
      device,
      compute.getBindGroupLayout(0),
      this.denoiser.layout,
      loopMode,
    );
    this.hemispheres = new Hemispheres(device, compute.getBindGroupLayout(0), loopMode);
    this.probes = new SurfaceProbes(
      device,
      compute.getBindGroupLayout(0),
      this.denoiser.layout,
      loopMode,
    );
    this.normalMaps = new NormalMaps(
      device,
      compute.getBindGroupLayout(0),
      loopMode,
      this.denoiser.layout,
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
    // slot holds presentation dimensions and the diagnostic display flag.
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
    this.validateHemisphereDimensions(backingWidth, backingHeight);
    if (
      ['planar', 'planar-only'].includes(this.settings.causticMode) &&
      backingWidth * backingHeight > 128 * 96
    )
      throw Error(
        'Per-hit planar comparison requires128×96 or less; select cached planar lighting',
      );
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

  private validateHemisphereDimensions(width: number, height: number, settings = this.settings) {
    if (
      settings.indirectMode === 'hemisphere-maps' &&
      width * height * 48 >
        Math.min(this.device.limits.maxBufferSize, this.device.limits.maxStorageBufferBindingSize)
    )
      throw Error('Hemisphere receiver scratch exceeds device limits; select a lower resolution');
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
      this.frequencyDisplay = false;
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

  syncControls() {
    this.syncMapControls();
  }
  private syncMapControls(): void {
    const nativeBalls = (SCENES[this.sceneName] as ScenePreset).nativeBalls === true;
    const mirrorTendrils = (SCENES[this.sceneName] as ScenePreset).mirrorTendrils === true;
    element<HTMLSelectElement>('#bounces').value = String(this.settings.bounces);
    element('#reflective-tendrils-note').hidden = !mirrorTendrils;
    const photonScene = (SCENES[this.sceneName] as ScenePreset).mirrorBalls === true;
    element<HTMLSelectElement>('#photon-gather').value = this.settings.photonGather;
    const planarScene = (SCENES[this.sceneName] as ScenePreset).mirrors === true;
    element<HTMLSelectElement>('#photon-gather').disabled =
      !(photonScene || planarScene) ||
      (mirrorTendrils && !meshPhotons(this.settings.causticMode)) ||
      this.settings.causticMode.startsWith('planar') ||
      this.settings.indirectMode === 'hemisphere-maps';
    element('#photon-gather-note').hidden =
      this.settings.photonGather !== 'cached' || this.settings.indirectMode === 'hemisphere-maps';
    element<HTMLSelectElement>('#caustic-mode').value = this.settings.causticMode;
    element<HTMLSelectElement>('#caustic-mode').disabled = !(photonScene || planarScene);
    const perHit = ['planar', 'planar-only'].includes(this.settings.causticMode);
    for (const option of element<HTMLSelectElement>('#caustic-mode').options) {
      const planar = option.value.startsWith('planar');
      option.hidden = planar
        ? !planarScene
        : unifiedPhotons(option.value)
          ? !(photonScene || planarScene)
          : option.value !== 'paths' && !photonScene;
      option.disabled =
        option.hidden ||
        (['normal-maps', 'normal-guided'].includes(this.settings.indirectMode) &&
          option.value !== 'paths') ||
        (this.settings.indirectMode === 'hemisphere-maps' &&
          this.settings.hemisphereMirrors &&
          option.value === 'paths') ||
        (this.settings.indirectMode === 'hemisphere-maps' &&
          !['paths', 'mesh-photons'].includes(option.value)) ||
        (mirrorTendrils && photonEstimate(option.value) && !meshPhotons(option.value)) ||
        (['planar', 'planar-only'].includes(option.value) &&
          (this.canvas.width * this.canvas.height > 128 * 96 || this.settings.planarSamples > 16));
    }
    element<HTMLSelectElement>('#planar-samples').value = String(this.settings.planarSamples);
    element<HTMLSelectElement>('#planar-samples').disabled =
      !this.settings.causticMode.startsWith('planar') ||
      ['planar-paths', 'planar-reference-only'].includes(this.settings.causticMode);
    element<HTMLOptionElement>('#planar-samples option[value="64"]').disabled = perHit;
    element('#planar-note').hidden = !this.settings.causticMode.startsWith('planar');
    for (const option of element<HTMLSelectElement>('#resolution').options)
      option.disabled =
        (perHit && Number(option.value) > 128) ||
        (this.settings.indirectMode === 'hemisphere-maps' &&
          Number(option.value) * resolutionHeight(Number(option.value)) * 48 >
            Math.min(
              this.device.limits.maxBufferSize,
              this.device.limits.maxStorageBufferBindingSize,
            ));
    for (const [id, value] of [
      ['#photon-budget', this.settings.photonBudget],
      ['#photon-radius', this.settings.photonRadius],
    ] as const) {
      const select = element<HTMLSelectElement>(id);
      if (!Array.from(select.options).some((o) => o.value === String(value))) {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = String(value);
        select.append(option);
      }
      select.value = String(value);
      select.disabled = !photonEstimate(this.settings.causticMode);
    }
    element('#photon-note').hidden =
      this.settings.causticMode === 'paths' ||
      this.settings.causticMode.startsWith('planar') ||
      unifiedPhotons(this.settings.causticMode);
    element('#unified-photon-note').hidden =
      !unifiedPhotons(this.settings.causticMode) || meshPhotons(this.settings.causticMode);
    element('#mesh-photon-note').hidden =
      !meshPhotons(this.settings.causticMode) || this.settings.indirectMode === 'hemisphere-maps';
    const hemisphere = this.settings.indirectMode === 'hemisphere-maps';
    element<HTMLInputElement>('#denoise').disabled =
      this.settings.causticMode.endsWith('only') ||
      hemisphere ||
      (this.settings.indirectMode === 'normal-guided' && this.settings.mirrorView !== 'render');
    element('#hemisphere-note').hidden = !hemisphere;
    element<HTMLInputElement>('#hemisphere-batching').checked = this.settings.hemisphereBatching;
    element<HTMLInputElement>('#hemisphere-batching').disabled = !hemisphere;
    element<HTMLInputElement>('#hemisphere-isolate').checked = this.settings.hemisphereIsolate;
    element<HTMLInputElement>('#hemisphere-isolate').disabled = !hemisphere;
    element<HTMLInputElement>('#hemisphere-original-normals').checked =
      this.settings.hemisphereOriginalNormals;
    element<HTMLInputElement>('#hemisphere-original-normals').disabled = !hemisphere;
    element<HTMLInputElement>('#hemisphere-mirrors').checked = this.settings.hemisphereMirrors;
    element<HTMLInputElement>('#hemisphere-mirrors').disabled =
      !hemisphere || !planarScene || mirrorTendrils;
    for (const [id, value] of [
      ['#hemisphere-projection', this.settings.hemisphereProjection],
      ['#hemisphere-size', this.settings.hemisphereSize],
      ['#hemisphere-geometry', this.settings.hemisphereGeometry],
      ['#hemisphere-extent', this.settings.hemisphereExtent],
    ] as const) {
      const select = element<HTMLSelectElement>(id);
      select.value = String(value);
      select.disabled =
        !hemisphere ||
        (id === '#hemisphere-extent' && this.settings.hemisphereGeometry === 'source');
    }
    const visibility = element<HTMLSelectElement>('#hemisphere-visibility');
    visibility.value = this.settings.hemisphereVisibility;
    visibility.disabled = !hemisphere || this.settings.hemisphereProjection !== 'pyramid';
    element<HTMLOptionElement>('#hemisphere-visibility option[value="raster"]').disabled =
      !this.device.features.has('clip-distances');
    for (const option of element<HTMLSelectElement>('#hemisphere-projection').options)
      option.disabled = !this.device.features.has('clip-distances') && option.value !== 'pyramid';
    for (const option of element<HTMLSelectElement>('#shadow-mode').options)
      option.disabled =
        (nativeBalls ||
          mirrorTendrils ||
          hemisphere ||
          this.settings.indirectMode === 'normal-guided') &&
        option.value !== 'rays';
    for (const option of element<HTMLSelectElement>('#indirect-mode').options)
      option.disabled =
        (nativeBalls &&
          !['paths', 'one-bounce', 'hemisphere-maps', 'normal-guided'].includes(option.value)) ||
        (mirrorTendrils &&
          !['paths', 'one-bounce', 'hemisphere-maps', 'normal-maps', 'normal-guided'].includes(
            option.value,
          ));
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
    for (const [id, value] of [
      ['normal-map-size', this.settings.normalMapSize],
      ['normal-map-extent', this.settings.normalMapExtent],
      ['normal-map-angle', this.settings.normalMapAngle],
      ['normal-map-samples', this.settings.normalMapSamples],
    ] as const) {
      const control = element<HTMLSelectElement>(`#${id}`);
      control.value = String(value);
      control.disabled = !['normal-maps', 'normal-guided'].includes(this.settings.indirectMode);
    }
    element<HTMLSelectElement>('#normal-map-lighting').value = this.settings.normalMapLighting;
    element<HTMLSelectElement>('#normal-map-lighting').disabled = ![
      'normal-maps',
      'normal-guided',
    ].includes(this.settings.indirectMode);
    element<HTMLSelectElement>('#normal-map-samples').disabled =
      !['normal-maps', 'normal-guided'].includes(this.settings.indirectMode) ||
      this.settings.normalMapLighting === 'material';
    element<HTMLSelectElement>('#normal-map-storage').value = this.settings.normalMapStorage;
    element<HTMLSelectElement>('#normal-map-storage').disabled = ![
      'normal-maps',
      'normal-guided',
    ].includes(this.settings.indirectMode);
    element('#normal-map-note').hidden = this.settings.indirectMode !== 'normal-maps';
    const guided = this.settings.indirectMode === 'normal-guided';
    element<HTMLSelectElement>('#guided-budget').value = String(this.settings.guidedBudget);
    element<HTMLSelectElement>('#guided-budget').disabled = !guided;
    element('#guided-note').hidden = !guided;
    element<HTMLSelectElement>('#guided-estimator').value = this.settings.guidedEstimator;
    element<HTMLSelectElement>('#guided-estimator').disabled = !guided;
    element<HTMLOptionElement>('#guided-estimator option[value="replacement"]').disabled =
      nativeBalls;
    element<HTMLInputElement>('#suppress-mirror-chains').checked =
      this.settings.suppressMirrorChains;
    element<HTMLInputElement>('#suppress-mirror-chains').disabled =
      !guided || this.settings.guidedEstimator === 'additive';
    element<HTMLInputElement>('#suppress-untargeted-mirrors').checked =
      this.settings.suppressUntargetedMirrors;
    element<HTMLInputElement>('#suppress-untargeted-mirrors').disabled =
      !guided || this.settings.guidedEstimator === 'additive';
    element('#replacement-note').hidden = !guided || this.settings.guidedEstimator === 'additive';
    if (guided && this.settings.guidedEstimator !== 'additive')
      for (const id of ['normal-map-size', 'normal-map-extent', 'normal-map-storage'])
        element<HTMLSelectElement>(`#${id}`).disabled = true;
    element<HTMLSelectElement>('#mirror-view').value = this.settings.mirrorView;
    element<HTMLSelectElement>('#mirror-view').disabled = !guided;
    element<HTMLSelectElement>('#mirror-source').value = this.settings.mirrorSource;
    element<HTMLSelectElement>('#mirror-source').disabled =
      !guided || this.settings.mirrorView === 'render';
    element('#mirror-diagnostic-note').hidden = !guided || this.settings.mirrorView === 'render';
    element<HTMLSelectElement>('#guided-balance').value = String(this.settings.guidedBalance);
    element<HTMLSelectElement>('#guided-balance').disabled =
      !guided || this.settings.guidedEstimator !== 'additive';
    for (const id of ['normal-map-lighting', 'normal-map-samples', 'normal-map-angle'])
      if (guided) element<HTMLSelectElement>(`#${id}`).disabled = true;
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
    if (input.bones.some((bone) => bone !== 0) || input.primitives?.some((p) => p.bone !== 0))
      throw new Error('This experiment accepts static bone-zero geometry only');
    const preset: ScenePreset = SCENES[this.sceneName];
    const prepared = prepareStudio(input, preset.studio, preset.mirrorTendrils);
    const base = preset.studioMirrorBall
      ? appendStudioMirrorBall(prepared.buffers)
      : prepared.buffers;
    const mirror = preset.mirrors ? appendMirrorPanels(base, prepared.wall) : null;
    const buffers = mirror?.buffers ?? base;
    this.mirrorTriangles = mirror ? buffers.positions.length / 12 - mirror.firstMirror : 0;
    this.scale = prepared.scale;
    this.offset = prepared.offset;
    const scene = packRayScene(buffers, mirror?.firstMirror, preset.mirrorBalls);
    this.mirrorModelTriangles = preset.mirrorTendrils ? input.positions.length / 12 : 0;
    if (preset.mirrorTendrils) {
      if (scene.balls) throw Error('Reflective tendrils require triangle-only model geometry');
      applyReflectiveModel(scene.packed, this.mirrorModelTriangles);
    }
    this.balls = scene.balls;
    this.meshTriangles = scene.meshTriangles;
    const start = performance.now();
    const bvh = buildBvh(scene.positions, this.bvhStrategy);
    this.buildMs = performance.now() - start;
    this.nodeCount = bvh.nodeCount;
    this.builds++;
    this.geometry?.destroy();
    this.bvhNodes?.destroy();
    this.bvhIndices?.destroy();
    this.triangles = scene.positions.length / 12;
    if (!this.triangles) throw new Error('The experiment needs at least one triangle');
    const packed = scene.packed;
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
    this.normalMaps.setGeometry(packed, bvh);
    this.probes.setGeometry(packed, bvh);
    this.hemispheres.setGeometry(
      packed,
      bvh,
      preset.mirrors && !preset.mirrorTendrils
        ? this.triangles - this.mirrorTriangles
        : Number.POSITIVE_INFINITY,
    );
    this.photons.setGeometry(packed);
    this.planar.setGeometry(
      packed,
      preset.mirrorTendrils ? this.triangles - this.mirrorTriangles : 0,
    );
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
    if ((SCENES[this.sceneName] as ScenePreset).mirrorTendrils) {
      if (
        next.shadowMode !== 'rays' ||
        !['paths', 'one-bounce', 'hemisphere-maps', 'normal-maps', 'normal-guided'].includes(
          next.indirectMode,
        )
      )
        throw Error(
          'Reflective tendrils require shadow rays and paths, one-bounce, normal maps or hemisphere maps',
        );
      if (photonEstimate(next.causticMode) && !meshPhotons(next.causticMode))
        throw Error(
          'Reflective tendrils exceed the256 photon mirror target limit; use Mesh photon mode, path tracing or planar virtual light',
        );
    }
    if (
      this.balls &&
      (next.shadowMode !== 'rays' ||
        !['paths', 'one-bounce', 'hemisphere-maps', 'normal-guided'].includes(next.indirectMode))
    )
      throw Error(
        'Native BALL scenes require shadow rays and paths, one-bounce, hemisphere maps or additive normal guides',
      );
    validateCaustics(next.causticMode, next.photonBudget, next.photonRadius);
    validatePhotonGather(next.photonGather);
    validatePlanarSamples(next.planarSamples);
    if (next.causticMode.startsWith('planar')) {
      if (
        !(SCENES[this.sceneName] as ScenePreset).mirrors ||
        next.shadowMode !== 'rays' ||
        !['paths', 'one-bounce'].includes(next.indirectMode)
      )
        throw Error(
          'Planar lighting requires a planar mirror scene, shadow rays and paths/one-bounce',
        );
      if (
        ['planar', 'planar-only'].includes(next.causticMode) &&
        (this.canvas.width * this.canvas.height > 128 * 96 || next.planarSamples > 16)
      )
        throw Error(
          'Per-hit planar comparison requires128×96 or less and <=16 strata; select cached mode',
        );
    } else if (next.causticMode !== 'paths' || ['cached', 'fixed'].includes(next.photonGather)) {
      if (
        !(
          (SCENES[this.sceneName] as ScenePreset).mirrorBalls ||
          ((unifiedPhotons(next.causticMode) || next.causticMode === 'paths') &&
            (SCENES[this.sceneName] as ScenePreset).mirrors)
        ) ||
        next.shadowMode !== 'rays' ||
        !['paths', 'one-bounce', 'hemisphere-maps', 'normal-guided'].includes(next.indirectMode)
      )
        throw Error(
          'Caustics experiment requires supported mirrors, shadow rays and paths/one-bounce',
        );
    }
    if (next.causticMode.endsWith('only') && next.denoise)
      throw Error('Disable denoise for isolated caustics');
    if (
      next.indirectMode === 'hemisphere-maps' &&
      next.hemisphereVisibility !== 'rays' &&
      !this.device.features.has('clip-distances')
    )
      throw Error('Hemisphere maps require WebGPU clip-distances');
    if (typeof next.hemisphereBatching !== 'boolean')
      throw Error('Hemisphere batching must be boolean');
    if (typeof next.hemisphereIsolate !== 'boolean')
      throw Error('Hemisphere isolate must be boolean');
    if (typeof next.hemisphereOriginalNormals !== 'boolean')
      throw Error('Original source normals must be boolean');
    if (typeof next.hemisphereMirrors !== 'boolean')
      throw Error('Hemisphere mirror lighting must be boolean');
    if (
      next.indirectMode === 'hemisphere-maps' &&
      next.hemisphereMirrors &&
      (!(SCENES[this.sceneName] as ScenePreset).mirrors ||
        (SCENES[this.sceneName] as ScenePreset).mirrorTendrils ||
        next.causticMode !== 'mesh-photons')
    )
      throw Error('Secondary map lighting requires planar panels and Mesh photons');
    if (!['raster', 'rays'].includes(next.hemisphereVisibility))
      throw Error('Unknown hemisphere visibility');
    if (next.hemisphereVisibility === 'rays' && next.hemisphereProjection !== 'pyramid')
      throw Error('Ray hemisphere visibility requires pyramid projection');
    if (!HEMISPHERE_PROJECTIONS.includes(next.hemisphereProjection))
      throw Error('Unknown hemisphere projection');
    validateHemisphere(next.hemisphereSize, next.hemisphereGeometry, next.hemisphereExtent);
    if (
      next.indirectMode === 'hemisphere-maps' &&
      (next.shadowMode !== 'rays' ||
        next.denoise ||
        !['paths', 'mesh-photons'].includes(next.causticMode))
    )
      throw Error('Hemisphere maps require shadow rays, denoise off and paths or Mesh photons');
    this.validateHemisphereDimensions(this.canvas.width, this.canvas.height, next);
    validateDenoise(next.denoise);
    validateProbeSettings(next.probeBudget, next.probeSimplified);
    validateIndirect(next.indirectMode, next.proxyAngle, next.proxySamples);
    validateNormalLighting(next.normalMapLighting);
    validateGuidedBudget(next.guidedBudget);
    validateGuidedEstimator(next.guidedEstimator);
    if (
      this.balls &&
      next.indirectMode === 'normal-guided' &&
      next.guidedEstimator === 'replacement'
    )
      throw Error(
        'Use Additive or Specular connections for BALL; planar replacement does not handle spheres',
      );
    if (typeof next.suppressMirrorChains !== 'boolean')
      throw Error('Chained mirror suppression must be boolean');
    if (typeof next.suppressUntargetedMirrors !== 'boolean')
      throw Error('Untargeted mirror suppression must be boolean');
    validateGuidedBalance(next.guidedBalance);
    validateMirrorDiagnostic(next.mirrorView, next.mirrorSource);
    if (next.indirectMode === 'normal-guided' && next.mirrorView !== 'render' && next.denoise)
      throw Error('Disable denoise for mirror diagnostic views');
    if (next.indirectMode === 'normal-guided' && next.shadowMode !== 'rays')
      throw Error('Guided mirrors require shadow rays');
    validateNormalStorage(next.normalMapStorage);
    validateNormalMaps(
      next.normalMapSize,
      next.normalMapExtent,
      next.normalMapAngle,
      next.normalMapSamples,
    );
    if (
      ['normal-maps', 'normal-guided'].includes(next.indirectMode) &&
      (next.causticMode !== 'paths' || next.photonGather !== 'reference')
    )
      throw Error('Normal maps require path caustics and reference photon gathering');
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
      planarLighting: this.planar.stats(),
      photonCaustics: this.photons.stats(),
      denoising: this.denoiser.stats(),
      surfaceProbes: this.probes.stats(),
      hemispheres: this.hemispheres.stats(),
      normalMaps: this.normalMaps.stats(),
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
      balls: this.balls,
      meshTriangles: this.meshTriangles,
      mirrorTriangles: this.mirrorTriangles,
      mirrorModelTriangles: this.mirrorModelTriangles,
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
    this.settings = { ...this.settings, hemisphereMirrors: false };
    if (['hemisphere-maps', 'normal-maps', 'normal-guided'].includes(this.settings.indirectMode))
      this.settings = { ...this.settings, indirectMode: 'paths' };
    if (this.settings.causticMode.startsWith('planar'))
      this.settings = { ...this.settings, causticMode: 'paths' };
    this.sceneName = name;
    this.frame = null;
    this.key = '';
    this.settings = {
      ...this.settings,
      traversal: 'bvh',
      ...(!(
        (SCENES[name] as ScenePreset).mirrorBalls ||
        ((SCENES[name] as ScenePreset).mirrors && unifiedPhotons(this.settings.causticMode))
      )
        ? { causticMode: 'paths' as const, photonGather: 'indexed' as const }
        : {}),
      ...((SCENES[name] as ScenePreset).nativeBalls
        ? ({ shadowMode: 'rays', indirectMode: 'paths' } as const)
        : {}),
      ...((SCENES[name] as ScenePreset).mirrorTendrils
        ? ({
            shadowMode: 'rays',
            indirectMode: 'paths',
            bounces: 8,
            causticMode: 'paths',
            photonGather: 'indexed',
          } as const)
        : {}),
    };
    this.syncMapControls();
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

  async readPlanarLighting() {
    await this.idle();
    if (!['planar-cached', 'planar-cached-only'].includes(this.settings.causticMode))
      throw Error('Enable cached planar lighting');
    const revision = this.revision;
    const data = await this.planar.read();
    if (!this.available || revision !== this.revision) throw Error('View changed');
    return Array.from(data);
  }
  async profilePhotonGather() {
    await this.idle();
    if (!photonEstimate(this.settings.causticMode))
      throw Error('Enable photon caustics before profiling');
    const revision = this.revision;
    return await this.photons.profileGather(
      this.resources(),
      this.settings.photonGather !== 'reference',
      () => this.available && revision === this.revision,
    );
  }
  async readGatheredPhotons() {
    await this.idle();
    if (this.settings.photonGather !== 'cached' || !photonEstimate(this.settings.causticMode))
      throw Error('Enable cached photon gathering first');
    const revision = this.revision;
    const data = await this.photons.readGathered();
    if (!this.available || revision !== this.revision)
      throw Error('View changed during gather readback');
    return Array.from(data);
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
    this.normalMaps.dispose();
    this.denoiser.dispose();
    this.probes.dispose();
    this.hemispheres.dispose();
    this.photons.dispose();
    this.planar.dispose();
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

  async profileNormalMaps(pattern: 'coherent' | 'random', queries: number) {
    await this.idle();
    if (this.settings.indirectMode !== 'normal-maps') throw Error('Enable normal maps first');
    const revision = this.revision;
    const result = await this.normalMaps.profile(pattern, queries);
    if (!this.available || revision !== this.revision)
      throw Error('Normal lookup benchmark changed');
    return result;
  }

  private photonPipeline() {
    return (
      this.settings.causticMode !== 'paths' ||
      ['cached', 'fixed'].includes(this.settings.photonGather)
    );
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
        if (first === 0 && ['normal-maps', 'normal-guided'].includes(this.settings.indirectMode))
          element('#status').textContent =
            this.settings.normalMapLighting === 'material'
              ? 'Preparing normal-map materials…'
              : 'Preparing BVH normal-map lighting…';
        const indirect =
          this.settings.indirectMode === 'hemisphere-maps'
            ? await this.prepareHemispheres(
                new Uint8Array(data, 0, 128),
                timer !== null,
                current,
                first === 0,
              )
            : this.settings.causticMode.startsWith('planar')
              ? await this.planar.prepare(
                  this.settings.causticMode,
                  this.settings.planarSamples,
                  this.settings.indirectMode === 'one-bounce',
                  this.settings.denoise,
                  this.resources(),
                  new Uint8Array(data, 0, 128),
                  timer !== null,
                  current,
                  first === 0,
                )
              : this.photonPipeline()
                ? await this.photons.prepare(
                    this.settings.causticMode,
                    this.settings.photonBudget,
                    this.settings.photonRadius,
                    this.settings.indirectMode === 'one-bounce',
                    this.settings.denoise,
                    this.resources(),
                    new Uint8Array(data, 0, 128),
                    timer !== null,
                    current,
                    first === 0,
                    this.settings.photonGather,
                  )
                : this.settings.indirectMode === 'paths'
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
                    : ['normal-maps', 'normal-guided'].includes(this.settings.indirectMode)
                      ? await this.normalMaps.prepare(
                          this.settings.normalMapSize,
                          this.settings.normalMapExtent,
                          this.settings.normalMapAngle,
                          this.settings.normalMapSamples,
                          mapped,
                          this.resources(),
                          new Uint8Array(data, 0, 128),
                          timer !== null,
                          current,
                          this.settings.denoise,
                          first === 0,
                          this.settings.normalMapStorage,
                          this.settings.normalMapLighting,
                          this.settings.indirectMode === 'normal-guided'
                            ? this.settings.guidedBudget
                            : null,
                          this.settings.guidedBalance,
                          this.settings.indirectMode === 'normal-guided'
                            ? MIRROR_VIEWS.indexOf(this.settings.mirrorView)
                            : 0,
                          MIRROR_SOURCES.indexOf(this.settings.mirrorSource),
                          this.settings.indirectMode === 'normal-guided' &&
                            this.settings.guidedEstimator !== 'additive',
                          this.settings.indirectMode === 'normal-guided' &&
                            this.settings.guidedEstimator !== 'additive' &&
                            this.settings.suppressMirrorChains,
                          this.settings.indirectMode === 'normal-guided' &&
                            this.settings.guidedEstimator === 'connections',
                          this.settings.indirectMode === 'normal-guided' &&
                            this.settings.guidedEstimator !== 'additive' &&
                            this.settings.suppressUntargetedMirrors,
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
        const groups = mapped
          ? this.maps.groups
          : indirect && 'primaryMaps' in indirect && indirect.primaryMaps
            ? (this.settings.indirectMode === 'hemisphere-maps'
                ? this.hemispheres
                : this.settings.causticMode.startsWith('planar')
                  ? this.planar
                  : this.photons
              ).viewGroups(this.resources(), this.uniformStride, UNIFORM_SLOTS)
            : this.groups;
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
                  this.settings.indirectMode === 'hemisphere-maps'
                    ? this.hemispheres.emptyGroup
                    : this.settings.causticMode.startsWith('planar')
                      ? this.planar.emptyGroup
                      : this.photonPipeline()
                        ? this.photons.emptyGroup
                        : this.settings.indirectMode === 'surface-probes'
                          ? this.probes.emptyGroup
                          : ['normal-maps', 'normal-guided'].includes(this.settings.indirectMode)
                            ? this.normalMaps.emptyGroup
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
          const frequency =
            this.settings.indirectMode === 'normal-guided' &&
            this.settings.mirrorView === 'frequency';
          if (frequency !== this.frequencyDisplay) {
            this.device.queue.writeBuffer(
              this.uniform,
              this.uniformStride * UNIFORM_SLOTS + 8,
              new Uint32Array([+frequency]),
            );
            this.frequencyDisplay = frequency;
          }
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

  private async prepareHemispheres(
    data: Uint8Array,
    profiling: boolean,
    current: () => boolean,
    first: boolean,
  ) {
    let world = null;
    if (this.settings.causticMode === 'mesh-photons') {
      const ready = await this.photons.prepare(
        'mesh-photons',
        this.settings.photonBudget,
        this.settings.photonRadius,
        false,
        false,
        this.resources(),
        data,
        profiling,
        current,
        first,
        'indexed',
      );
      if (!ready || !current()) return null;
      world = this.photons.worldState();
    }
    return this.hemispheres.prepare(
      this.settings.hemisphereSize,
      this.settings.hemisphereGeometry,
      this.settings.hemisphereExtent,
      world,
      this.resources(),
      data,
      profiling,
      current,
      first,
      this.settings.hemisphereProjection,
      this.settings.hemisphereMirrors,
      this.settings.hemisphereOriginalNormals,
      this.settings.hemisphereIsolate,
      this.settings.hemisphereVisibility,
      this.settings.hemisphereBatching,
    );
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
      ...(this.settings.causticMode.startsWith('planar')
        ? [
            `Planar reflected light: ${this.planar.stats().planes} mirrors · ${this.planar.stats().active ? `${this.settings.planarSamples} strata · ${this.planar.stats().builds} view builds · ${this.planar.stats().submissions} tiles · ${this.planar.stats().gpuMs?.toFixed(2) ?? 'off'} ms GPU setup · ${(this.planar.stats().bytes / 1048576).toFixed(2)} MiB · ${this.planar.stats().reused ? 'reused' : 'prepared'}` : ['planar', 'planar-only'].includes(this.settings.causticMode) ? `${this.settings.planarSamples} strata per hit` : 'fixed-camera path reference or inactive bounce budget'}`,
          ]
        : []),
      ...(photonEstimate(this.settings.causticMode)
        ? [
            `Photon caustics: ${this.photons.stats().deposits.toLocaleString()} deposits / ${this.photons.stats().emitted.toLocaleString()} launches · ${this.photons.stats().targets} targets (${this.photons.stats().sphereTargets} spheres / ${this.photons.stats().planarTargets} mirror triangles) · ${this.photons.stats().reused ? 'cached' : `${this.photons.stats().wallMs.toFixed(0)} ms setup`} · ${(this.photons.stats().cacheBytes / 1048576).toFixed(2)} MiB cache · ${(this.photons.stats().scratchPeakBytes / 1048576).toFixed(2)} MiB scratch`,
            `Target table: ${(this.photons.stats().targetBytes / 1048576).toFixed(2)} MiB · ${this.photons.stats().targetReused ? 'reused' : `${this.photons.stats().targetBuildMs.toFixed(0)} ms build`} · deposit depths1–4: ${this.photons.stats().depthDeposits.join(' / ')}`,
            `Photon bake GPU ${this.photons.stats().bakeGpuMs?.toFixed(2) ?? 'off'} ms · readback incl. GPU wait ${this.photons.stats().readbackMs.toFixed(0)} ms · CPU index ${this.photons.stats().indexMs.toFixed(0)} ms`,
          ]
        : []),
      ...(this.settings.indirectMode !== 'hemisphere-maps' &&
      this.settings.photonGather === 'cached' &&
      photonEstimate(this.settings.causticMode)
        ? [
            `Photon gather: fixed2×2 camera cycle · ${this.photons.stats().gathered.builds} view builds · ${(this.photons.stats().gathered.bytes / 1048576).toFixed(2)} MiB · ${this.photons.stats().gathered.reused ? 'reused' : `${this.photons.stats().gathered.gpuMs?.toFixed(2) ?? 'off'} ms GPU setup`}`,
          ]
        : []),
      ...(this.settings.indirectMode === 'hemisphere-maps'
        ? [
            `Hemisphere maps: ${this.settings.hemisphereVisibility} · ${this.settings.hemisphereProjection} · ${this.settings.hemisphereSize}×${this.settings.hemisphereSize} · ${this.settings.hemisphereGeometry} · ${this.hemispheres.stats().dispatches} dispatches / ${this.hemispheres.stats().submissions} submissions / ${this.hemispheres.stats().readbacks} timing readbacks · ${this.hemispheres.stats().diffusePatches} diffuse patches / ${this.hemispheres.stats().mirrorProxies} mirror proxy triangles (from ${this.triangles})`,
            `Source lighting: ${this.hemispheres.stats().sourceReused ? 'reused' : `${this.hemispheres.stats().sourceWallMs.toFixed(0)} ms setup / ${this.hemispheres.stats().sourceGpuMs?.toFixed(1) ?? 'off'} ms GPU`} · view ${this.hemispheres.stats().viewReused ? 'reused' : `${this.hemispheres.stats().mapWallMs.toFixed(0)} ms setup / ${this.hemispheres.stats().mapGpuMs?.toFixed(1) ?? 'off'} ms GPU`} · ${this.hemispheres.stats().submissions} batches · ${((this.hemispheres.stats().sourceBytes + this.hemispheres.stats().viewBytes) / 1048576).toFixed(2)} MiB cache / ${(this.hemispheres.stats().scratchPeakBytes / 1048576).toFixed(2)} MiB peak scratch`,
          ]
        : []),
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
      ...(['normal-maps', 'normal-guided'].includes(this.settings.indirectMode)
        ? [
            `Normal maps: ${this.settings.indirectMode === 'normal-guided' ? `guided mirrors · ${this.settings.guidedEstimator} · ${this.normalMaps.stats().replacementPlanes} supported targets · budget ${this.settings.guidedBudget} · area balance ${this.settings.guidedBalance} · ${this.settings.mirrorView}/${this.settings.mirrorSource}` : this.settings.normalMapLighting} · ${this.settings.normalMapStorage} · ${this.normalMaps.stats().occupiedBins}/${this.normalMaps.stats().totalBins} occupied bins · 2 × ${this.settings.normalMapSize}×${this.settings.normalMapSize} · ${this.normalMaps.stats().clusters} clusters / ${this.normalMaps.stats().mappedTriangles} triangles · ${this.normalMaps.stats().reused ? 'cached summary' : `${this.normalMaps.stats().wallMs.toFixed(1)} ms bake / ${this.normalMaps.stats().gpuMs?.toFixed(2) ?? 'off'} ms GPU`} · ${(this.normalMaps.stats().persistentBytes / 1048576).toFixed(2)} MiB cache · ${(this.normalMaps.stats().scratchPeakBytes / 1048576).toFixed(2)} MiB peak scratch`,
          ]
        : []),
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

export async function start() {
  const gpu = navigator.gpu;
  if (!gpu) throw new Error('WebGPU unavailable. Use a supporting browser on localhost or HTTPS.');
  element('#status').textContent = 'Requesting WebGPU adapter…';
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const query = new URLSearchParams(location.search);
  const loopMode = loopModeFromQuery(query);
  const bvhStrategy = bvhStrategyFromQuery(query);
  const timestamps = adapter.features.has('timestamp-query') && query.get('timing') !== 'off';
  const features: GPUFeatureName[] = timestamps ? ['timestamp-query'] : [];
  if (adapter.features.has('clip-distances') && query.get('clip') !== 'off')
    features.push('clip-distances');
  element('#status').textContent = 'Creating WebGPU device…';
  const device = await adapter.requestDevice({ requiredFeatures: features });
  try {
    const canvas = element<HTMLCanvasElement>('#canvas');
    const width = Number(query.get('width') ?? 512);
    canvas.width = width;
    canvas.height = resolutionHeight(width);
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas unavailable');
    const format = gpu.getPreferredCanvasFormat();
    element('#status').textContent = 'Compiling WebGPU shaders…';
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
        planarSamples: 4,
        causticMode: 'paths',
        photonGather: 'indexed',
        photonBudget: 65536,
        photonRadius: 0.2,
        denoise: false,
        probeBudget: 64,
        probeSimplified: true,
        indirectMode: 'paths',
        hemisphereIsolate: false,
        hemisphereOriginalNormals: false,
        hemisphereMirrors: false,
        hemisphereProjection: 'fisheye',
        hemisphereVisibility: 'raster',
        hemisphereBatching: true,
        hemisphereSize: 8,
        hemisphereGeometry: 'patches',
        hemisphereExtent: 0.4,
        normalMapLighting: 'material',
        normalMapStorage: 'rgb8',
        normalMapSize: 8,
        normalMapExtent: 0.4,
        normalMapAngle: 0.8,
        normalMapSamples: 4,
        guidedBudget: 1,
        guidedEstimator: 'additive',
        suppressMirrorChains: false,
        suppressUntargetedMirrors: false,
        guidedBalance: 0.5,
        mirrorView: 'render',
        mirrorSource: 'both',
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
      experiment.syncControls();
      const stats = experiment.stats();
      element<HTMLSelectElement>('#traversal').value = stats.traversal;
      element<HTMLOptionElement>('#brute-option').disabled =
        stats.shadowMode !== 'rays' || stats.indirectMode !== 'paths' || stats.triangles > 20000;
      element('#scene-info').textContent =
        `${SCENES[desiredScene].label} · ${stats.meshTriangles.toLocaleString()} triangles${stats.balls ? ` · ${stats.balls} native BALL` : ''}${stats.mirrorTriangles ? ` · ${stats.mirrorTriangles} mirror panel triangles` : ''}${stats.mirrorModelTriangles ? ` · ${stats.mirrorModelTriangles.toLocaleString()} reflective model triangles` : ''} · ${stats.bvhStrategy} BVH · ${stats.bvhNodes.toLocaleString()} BVH nodes · ${stats.bvhBuildMs.toFixed(0)} ms CPU BVH build · ${stats.loopMode} traversal loops`;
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
      if (
        experiment.stats().indirectMode === 'hemisphere-maps' &&
        nextWidth * resolutionHeight(nextWidth) * 48 >
          Math.min(device.limits.maxBufferSize, device.limits.maxStorageBufferBindingSize)
      )
        throw Error('Hemisphere receiver scratch exceeds device limits; select a lower resolution');
      if (['planar', 'planar-only'].includes(experiment.stats().causticMode) && nextWidth > 128)
        throw Error('Select cached planar lighting for larger resolutions');
      desiredWidth = nextWidth;
      await applySelection();
    };
    await applySelection();
    const detach = attachOrbitControls(view, canvas, { invertY: true });
    element('#planar-samples').addEventListener('change', () =>
      experiment.configure({
        planarSamples: Number(element<HTMLSelectElement>('#planar-samples').value),
      }),
    );
    element('#photon-gather').addEventListener('change', () =>
      experiment.configure({
        photonGather: element<HTMLSelectElement>('#photon-gather').value as PhotonGather,
      }),
    );
    element('#caustic-mode').addEventListener('change', () => {
      const mode = element<HTMLSelectElement>('#caustic-mode').value as CausticMode;
      experiment.configure({
        causticMode: mode,
        ...(mode.endsWith('only') ? { denoise: false } : {}),
      });
    });
    for (const [id, key] of [
      ['#photon-budget', 'photonBudget'],
      ['#photon-radius', 'photonRadius'],
    ] as const)
      element(id).addEventListener('change', () =>
        experiment.configure({ [key]: Number(element<HTMLSelectElement>(id).value) }),
      );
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
        ...(['normal-maps', 'normal-guided'].includes(
          element<HTMLSelectElement>('#indirect-mode').value,
        )
          ? { causticMode: 'paths' as const, photonGather: 'reference' as const }
          : {}),
        ...(element<HTMLSelectElement>('#indirect-mode').value === 'normal-guided'
          ? {
              shadowMode: 'rays' as const,
              ...(experiment.stats().mirrorView !== 'render' ? { denoise: false } : {}),
              ...(experiment.stats().balls ? { guidedEstimator: 'additive' as const } : {}),
            }
          : {}),
        ...(element<HTMLSelectElement>('#indirect-mode').value === 'hemisphere-maps'
          ? {
              shadowMode: 'rays' as const,
              ...(!device.features.has('clip-distances')
                ? {
                    hemisphereProjection: 'pyramid' as const,
                    hemisphereVisibility: 'rays' as const,
                  }
                : {}),
              denoise: false,
              causticMode: ((SCENES[desiredScene] as ScenePreset).mirrors ||
              (SCENES[desiredScene] as ScenePreset).mirrorBalls
                ? 'mesh-photons'
                : 'paths') as CausticMode,
            }
          : {}),
      }),
    );
    element('#mirror-view').addEventListener('change', () =>
      experiment.configure({
        mirrorView: element<HTMLSelectElement>('#mirror-view').value as MirrorView,
        ...(element<HTMLSelectElement>('#mirror-view').value !== 'render'
          ? { denoise: false }
          : {}),
      }),
    );
    element('#mirror-source').addEventListener('change', () =>
      experiment.configure({
        mirrorSource: element<HTMLSelectElement>('#mirror-source').value as MirrorSource,
      }),
    );
    element('#suppress-untargeted-mirrors').addEventListener('change', () =>
      experiment.configure({
        suppressUntargetedMirrors: element<HTMLInputElement>('#suppress-untargeted-mirrors')
          .checked,
      }),
    );
    element('#suppress-mirror-chains').addEventListener('change', () =>
      experiment.configure({
        suppressMirrorChains: element<HTMLInputElement>('#suppress-mirror-chains').checked,
      }),
    );
    element('#guided-estimator').addEventListener('change', () =>
      experiment.configure({
        guidedEstimator: element<HTMLSelectElement>('#guided-estimator').value as GuidedEstimator,
      }),
    );
    element('#guided-balance').addEventListener('change', () =>
      experiment.configure({
        guidedBalance: Number(element<HTMLSelectElement>('#guided-balance').value),
      }),
    );
    element('#guided-budget').addEventListener('change', () =>
      experiment.configure({
        guidedBudget: Number(element<HTMLSelectElement>('#guided-budget').value),
      }),
    );
    element('#normal-map-lighting').addEventListener('change', () =>
      experiment.configure({
        normalMapLighting: element<HTMLSelectElement>('#normal-map-lighting')
          .value as NormalLighting,
      }),
    );
    element('#normal-map-storage').addEventListener('change', () =>
      experiment.configure({
        normalMapStorage: element<HTMLSelectElement>('#normal-map-storage').value as NormalStorage,
      }),
    );
    for (const id of [
      'normal-map-size',
      'normal-map-extent',
      'normal-map-angle',
      'normal-map-samples',
    ])
      element(`#${id}`).addEventListener('change', () =>
        experiment.configure({
          normalMapSize: Number(element<HTMLSelectElement>('#normal-map-size').value),
          normalMapExtent: Number(element<HTMLSelectElement>('#normal-map-extent').value),
          normalMapAngle: Number(element<HTMLSelectElement>('#normal-map-angle').value),
          normalMapSamples: Number(element<HTMLSelectElement>('#normal-map-samples').value),
        }),
      );
    element('#hemisphere-batching').addEventListener('change', () =>
      experiment.configure({
        hemisphereBatching: element<HTMLInputElement>('#hemisphere-batching').checked,
      }),
    );
    element('#hemisphere-visibility').addEventListener('change', () =>
      experiment.configure({
        hemisphereVisibility: element<HTMLSelectElement>('#hemisphere-visibility')
          .value as HemisphereVisibility,
      }),
    );
    element('#hemisphere-isolate').addEventListener('change', () =>
      experiment.configure({
        hemisphereIsolate: element<HTMLInputElement>('#hemisphere-isolate').checked,
      }),
    );
    element('#hemisphere-original-normals').addEventListener('change', () =>
      experiment.configure({
        hemisphereOriginalNormals: element<HTMLInputElement>('#hemisphere-original-normals')
          .checked,
      }),
    );
    element('#hemisphere-mirrors').addEventListener('change', () =>
      experiment.configure({
        hemisphereMirrors: element<HTMLInputElement>('#hemisphere-mirrors').checked,
        causticMode: 'mesh-photons',
      }),
    );
    for (const id of [
      '#hemisphere-projection',
      '#hemisphere-size',
      '#hemisphere-geometry',
      '#hemisphere-extent',
    ])
      element(id).addEventListener('change', () =>
        experiment.configure({
          hemisphereProjection: element<HTMLSelectElement>('#hemisphere-projection')
            .value as HemisphereProjection,
          hemisphereVisibility:
            element<HTMLSelectElement>('#hemisphere-projection').value === 'pyramid'
              ? (element<HTMLSelectElement>('#hemisphere-visibility').value as HemisphereVisibility)
              : 'raster',
          hemisphereSize: Number(element<HTMLSelectElement>('#hemisphere-size').value),
          hemisphereGeometry: element<HTMLSelectElement>('#hemisphere-geometry')
            .value as HemisphereGeometry,
          hemisphereExtent: Number(element<HTMLSelectElement>('#hemisphere-extent').value),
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
      profileNormalMaps: (pattern: 'coherent' | 'random' = 'random', queries = 65536) =>
        experiment.profileNormalMaps(pattern, queries),
      profilePhotonGather: () => experiment.profilePhotonGather(),
      readGatheredPhotons: () => experiment.readGatheredPhotons(),
      readPlanarLighting: () => experiment.readPlanarLighting(),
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
