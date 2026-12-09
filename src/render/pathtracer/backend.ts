import type { Scheduler } from '../../animation/types.js';
import { snapshotEnvironmentMap } from '../../environment/index.js';
/// <reference types="@webgpu/types" />
import type { GeometryBuffers } from '../../geometry/types.js';
import { packedBones, storageBoneCapacity } from '../bones.js';
import { RenderError, type RenderFrame } from '../types.js';
import { assertMaterialSupport } from '../validation.js';
import { snapshotFrame, snapshotGeometry } from '../validation.js';
import { PRESENT_SHADER } from '../webgpu-shaders.js';
import { attributeBoneTable } from './bone-table.js';
import { validateGlass } from './dielectric.js';
import { type NormalMapCache, buildNormalMaps } from './normal-maps.js';
import { type PhotonCache, type PhotonTargets, buildPhotonTargets } from './photon-data.js';
import { type PhotonJob, PhotonMapper } from './photons.js';
import { type ReflectionTargetCache, buildReflectionTargets } from './reflection-targets.js';
import { type Scene, bones, inverse, packScene, refit } from './scene.js';
import { createTraceShader } from './shaders.js';
import type { WebGPUPathTracerBackend, WebGPUPathTracerOptions } from './types.js';
export type {
  WebGPUPathTracerBackend,
  WebGPUPathTracerOptions,
  PathTracerProgress,
  PathTracerPhotonMappingOptions,
  PathTracerPhotonMappingStats,
  PathTracerReflectionSamplingOptions,
  PathTracerIndirectLightingOptions,
  PathTracerIndirectLightingStats,
} from './types.js';
const U = { COPY_SRC: 4, COPY_DST: 8, UNIFORM: 64, STORAGE: 128, MAP_READ: 1 };
interface Target {
  width: number;
  height: number;
  sum: GPUBuffer;
  state: GPUBuffer;
  image: GPUTexture;
  group: GPUBindGroup;
  display: GPUBindGroup;
  present: GPUBindGroup;
  destroy(): void;
}
interface Accepted {
  geometry: GeometryBuffers;
  scene: Scene;
  buffers: GPUBuffer[];
  frame: RenderFrame | null;
  boneKey: string;
  bounds: ArrayBuffer;
  maps: NormalMapCache | null;
  targets: ReflectionTargetCache | null;
  emission: PhotonTargets | null;
}
export function validateTracerOptions(input: WebGPUPathTracerOptions = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new RenderError('RND-E008', 'Invalid tracer options');
  if (Object.values(input).some((v) => v === null))
    throw new RenderError('RND-E008', 'Null tracer option');
  const allowed = [
    'mode',
    'features',
    'previewSamples',
    'captureSamples',
    'maxSurfaceInteractions',
    'seed',
    'exposure',
    'suppressFresnel',
    'environment',
    'environmentMap',
    'scheduler',
    'indirectLighting',
    'reflectionSampling',
    'photonMapping',
  ];
  for (const key of Object.keys(input))
    if (!allowed.includes(key))
      throw new RenderError(
        ['shader', 'shaders', 'shaderLanguage'].includes(key) ? 'RND-E006' : 'RND-E008',
        `Unsupported tracer option ${key}`,
      );
  if (input.mode !== undefined && input.mode !== 'path-traced')
    throw new RenderError('RND-E006', 'Tracer requires path-traced mode');
  const features = input.features ?? [];
  if (!Array.isArray(features) || !Array.from(features).every((v) => typeof v === 'string'))
    throw new RenderError('RND-E008', 'Invalid features');
  if (features.some((v) => !['shadows', 'progressive'].includes(v)))
    throw new RenderError('RND-E006', 'Unsupported tracer feature');
  const indirect = input.indirectLighting;
  if (
    indirect !== undefined &&
    (!indirect ||
      typeof indirect !== 'object' ||
      Array.isArray(indirect) ||
      !['stochastic', 'bvh-normal-maps'].includes(indirect.mode) ||
      Object.keys(indirect).some((k) => !['mode', 'resolution', 'isolate'].includes(k)) ||
      (indirect.resolution !== undefined &&
        (indirect.mode !== 'bvh-normal-maps' || ![4, 8].includes(indirect.resolution))) ||
      (indirect.isolate !== undefined && typeof indirect.isolate !== 'boolean'))
  )
    throw new RenderError('RND-E008', 'Invalid indirect lighting options');
  const indirectLighting = {
    mode: indirect?.mode ?? 'stochastic',
    isolate: indirect?.isolate ?? false,
    ...(indirect?.mode === 'bvh-normal-maps' ? { resolution: indirect.resolution ?? 8 } : {}),
  };
  const reflection = input.reflectionSampling;
  if (
    reflection !== undefined &&
    (!reflection ||
      typeof reflection !== 'object' ||
      Array.isArray(reflection) ||
      !['ordinary', 'targeted-replacement'].includes(reflection.mode) ||
      Object.keys(reflection).some(
        (k) => !['mode', 'candidates', 'suppressUntargeted', 'suppressChains'].includes(k),
      ) ||
      (reflection.mode === 'ordinary' && Object.keys(reflection).some((k) => k !== 'mode')) ||
      (reflection.candidates !== undefined && ![0, 1, 2, 4, 8].includes(reflection.candidates)) ||
      (reflection.suppressUntargeted !== undefined &&
        typeof reflection.suppressUntargeted !== 'boolean') ||
      (reflection.suppressChains !== undefined && typeof reflection.suppressChains !== 'boolean'))
  )
    throw new RenderError('RND-E008', 'Invalid reflection sampling options');
  const enabled = reflection?.mode === 'targeted-replacement';
  const reflectionSampling = {
    mode: reflection?.mode ?? 'ordinary',
    candidates: enabled ? (reflection.candidates ?? 1) : 0,
    suppressUntargeted: enabled ? (reflection.suppressUntargeted ?? true) : false,
    suppressChains: enabled ? (reflection.suppressChains ?? true) : false,
  };
  const photon = input.photonMapping;
  if (
    photon !== undefined &&
    (!photon ||
      typeof photon !== 'object' ||
      Array.isArray(photon) ||
      !['off', 'caustics'].includes(photon.mode) ||
      Object.keys(photon).some(
        (k) => !['mode', 'photons', 'radius', 'maxReflections'].includes(k),
      ) ||
      (photon.mode === 'off' && Object.keys(photon).some((k) => k !== 'mode')) ||
      (photon.photons !== undefined &&
        (!Number.isInteger(photon.photons) || photon.photons < 1 || photon.photons > 262144)) ||
      (photon.radius !== undefined &&
        (!Number.isFinite(photon.radius) || photon.radius < 0.0001 || photon.radius > 1000)) ||
      (photon.maxReflections !== undefined &&
        (!Number.isInteger(photon.maxReflections) ||
          photon.maxReflections < 1 ||
          photon.maxReflections > 4)) ||
      (photon.mode === 'caustics' && reflection?.mode === 'targeted-replacement'))
  )
    throw new RenderError('RND-E008', 'Invalid photon mapping options');
  const photonMapping = {
    mode: photon?.mode ?? 'off',
    photons: photon?.photons ?? 65536,
    radius: photon?.radius ?? 0.2,
    maxReflections: photon?.maxReflections ?? 4,
  };
  if (input.suppressFresnel !== undefined && typeof input.suppressFresnel !== 'boolean')
    throw new RenderError('RND-E008', 'Invalid Fresnel suppression option');
  const suppressFresnel = input.suppressFresnel ?? false;
  const preview = input.previewSamples ?? 64;
  const capture = input.captureSamples ?? 64;
  const bounces = input.maxSurfaceInteractions ?? 3;
  const seed = input.seed ?? 0;
  const exposure = input.exposure ?? 1;
  const environment = input.environment ?? [0, 0, 0];
  let environmentMap: ReturnType<typeof snapshotEnvironmentMap> | undefined;
  if (input.environmentMap !== undefined) {
    try {
      environmentMap = snapshotEnvironmentMap(input.environmentMap);
    } catch (error) {
      throw new RenderError('RND-E008', String(error));
    }
  }
  for (const [v, max] of [
    [preview, 4096],
    [capture, 4096],
    [bounces, 8],
  ])
    if (!Number.isInteger(v) || !v || v < 1 || v > (max ?? 0))
      throw new RenderError('RND-E008', 'Invalid sample budget');
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isFinite(Math.fround(exposure)) ||
    exposure <= 0 ||
    exposure > 1000 ||
    !Array.isArray(environment) ||
    environment.length !== 3 ||
    !Array.from(environment).every(
      (v) => typeof v === 'number' && Number.isFinite(Math.fround(v)) && v >= 0 && v <= 1000,
    )
  )
    throw new RenderError('RND-E008', 'Invalid tracer radiometry');
  if (
    input.scheduler !== undefined &&
    (typeof input.scheduler !== 'object' || input.scheduler === null)
  )
    throw new RenderError('RND-E008', 'Invalid scheduler');
  if (
    input.scheduler !== undefined &&
    !['now', 'request', 'cancel'].every(
      (k) => typeof input.scheduler?.[k as keyof Scheduler] === 'function',
    )
  )
    throw new RenderError('RND-E008', 'Invalid scheduler');
  return {
    photonMapping,
    indirectLighting,
    reflectionSampling,
    preview,
    capture,
    bounces,
    seed,
    exposure,
    suppressFresnel,
    environment: [...environment],
    environmentMap,
    features: [...new Set(features)],
    scheduler: input.scheduler,
  };
}
class Backend implements WebGPUPathTracerBackend {
  private accepted: Accepted | null = null;
  private lastFrame: RenderFrame | null = null;
  private target: Target | null = null;
  private available = true;
  private revision = 0;
  private samples = 0;
  private photonMapper: PhotonMapper;
  private photonJob: PhotonJob | null = null;
  private photonCache: PhotonCache | null = null;
  private photonKey = '';
  private photonBuilds = 0;
  private geometryEpoch = 0;
  private photonError: unknown;
  private mapBuilds = 0;
  private reflectionBuilds = 0;
  private inFlight = false;
  private disposed = false;
  private callback: number | undefined;
  private pending = new Set<Target>();
  constructor(
    private canvas: HTMLCanvasElement,
    private context: GPUCanvasContext,
    private device: GPUDevice,
    private trace: GPUComputePipeline,
    private display: GPUComputePipeline,
    private present: GPURenderPipeline,
    private options: ReturnType<typeof validateTracerOptions>,
    private scheduler: Scheduler | undefined,
    private environmentTexture: GPUTexture | null,
  ) {
    this.photonMapper = new PhotonMapper(
      device,
      options.photonMapping.maxReflections,
      options.suppressFresnel,
    );
    device.lost.then(() => this.fail());
    device.addEventListener('uncapturederror', () => this.fail());
  }
  getCapabilities() {
    return {
      maxBones: storageBoneCapacity(this.device.limits, 128),
      contractVersion: 1 as const,
      technology: 'webgpu' as const,
      mode: 'path-traced' as const,
      supportedFeatures: ['shadows', 'progressive'] as const,
      enabledFeatures: this.options.features.slice() as ('shadows' | 'progressive')[],
      supportedMaterialModels: ['surface-v1'],
    };
  }
  getIndirectLightingStats() {
    const maps = this.accepted?.maps;
    return {
      mode: this.options.indirectLighting.mode,
      builds: this.mapBuilds,
      preparationMs: maps?.preparationMs ?? 0,
      cacheBytes: maps?.data.byteLength ?? 0,
      clusters: maps?.clusters ?? 0,
      occupiedBins: maps?.occupiedBins ?? 0,
      reflectionTargets: this.accepted?.targets?.targets ?? 0,
      reflectionCacheBytes: this.accepted?.targets?.data.byteLength ?? 0,
      reflectionPreparationMs: this.accepted?.targets?.preparationMs ?? 0,
      reflectionBuilds: this.reflectionBuilds,
    };
  }
  getPhotonMappingStats() {
    const cache = this.photonCache;
    return {
      mode: this.options.photonMapping.mode,
      builds: this.photonBuilds,
      preparing: this.photonJob?.pending ?? false,
      targets: cache?.targets ?? this.accepted?.emission?.count ?? 0,
      launches: cache?.launches ?? 0,
      deposits: cache?.deposits ?? 0,
      depthDeposits:
        (cache?.depthDeposits.slice() as [number, number, number, number]) ??
        ([0, 0, 0, 0] as [number, number, number, number]),
      cacheBytes: cache?.data.byteLength ?? 0,
      preparationMs: cache?.preparationMs ?? 0,
    };
  }
  private prepareEmission(
    scene: Scene,
    geometry: GeometryBuffers,
    matrices: readonly Float32Array[],
  ) {
    return this.options.photonMapping.mode === 'caustics'
      ? buildPhotonTargets(
          scene,
          geometry,
          matrices,
          this.options.photonMapping.radius,
          this.options.photonMapping.photons,
        )
      : null;
  }
  private ensurePhotons() {
    const accepted = this.accepted;
    if (!accepted?.emission || !accepted.frame) return;
    const key = JSON.stringify([this.geometryEpoch, accepted.boneKey, accepted.frame.lights ?? []]);
    if (key === this.photonKey) return;
    this.photonKey = key;
    this.photonCache = null;
    this.photonError = undefined;
    const state = this.stateData(
      1,
      1,
      accepted.frame,
      0,
      accepted.scene.packed.length / 36,
      accepted.scene.bvh?.nodeCount ?? 0,
    );
    const job = this.photonMapper.start(
      accepted.emission,
      [
        accepted.scene.packed,
        accepted.bounds,
        accepted.scene.bvh?.indices ?? new Uint32Array(4),
        attributeBoneTable(
          accepted.scene.attributes,
          accepted.frame,
          this.getCapabilities().maxBones,
        ),
        accepted.scene.shading,
      ],
      state,
      this.options.photonMapping.radius,
      () =>
        this.available &&
        this.photonJob === job &&
        this.photonKey === key &&
        this.accepted === accepted,
    );
    this.photonJob = job;
    void job.promise
      .then((cache) => {
        if (
          !this.available ||
          this.photonJob !== job ||
          this.photonKey !== key ||
          this.accepted !== accepted
        )
          return;
        let buffer: GPUBuffer | undefined;
        let target: Target | null = null;
        try {
          if (cache.data.byteLength > this.device.limits.maxStorageBufferBindingSize)
            throw new RenderError('RND-E008', 'Photon cache exceeds device limit');
          buffer = this.buffer(cache.data, U.STORAGE);
          const buffers = accepted.buffers.slice();
          buffers[6] = buffer;
          if (this.target) target = this.makeTarget(this.target.width, this.target.height, buffers);
          accepted.buffers[6]?.destroy();
          accepted.buffers = buffers;
          this.target?.destroy();
          this.target = target;
          this.photonCache = cache;
          this.photonBuilds++;
          this.reset();
          void this.step();
        } catch (error) {
          target?.destroy();
          buffer?.destroy();
          this.photonError =
            error instanceof RenderError
              ? error
              : new RenderError('RND-E008', `Photon publication failed: ${String(error)}`);
          this.fail();
        }
      })
      .catch((error) => {
        if (
          this.photonJob === job &&
          this.photonKey === key &&
          this.accepted === accepted &&
          this.available
        ) {
          this.photonError = error;
          this.fail();
        }
      });
  }
  private prepareMaps(scene: Scene, geometry: GeometryBuffers, matrices: readonly Float32Array[]) {
    if (this.options.indirectLighting.mode !== 'bvh-normal-maps') return null;
    const start = performance.now();
    const maps = buildNormalMaps(
      scene,
      geometry,
      matrices,
      this.options.indirectLighting.resolution ?? 8,
    );
    maps.preparationMs = performance.now() - start;
    return maps;
  }
  private prepareTargets(
    scene: Scene,
    geometry: GeometryBuffers,
    matrices: readonly Float32Array[],
    scale: number,
  ) {
    if (this.options.reflectionSampling.candidates === 0) return null;
    const start = performance.now();
    const targets = buildReflectionTargets(scene, geometry, matrices, scale);
    targets.preparationMs = performance.now() - start;
    return targets;
  }
  private cacheData(
    maps: NormalMapCache | null,
    targets: ReflectionTargetCache | null,
    photons: PhotonCache | null = null,
  ) {
    if (this.options.photonMapping.mode === 'caustics')
      return [maps?.data ?? new Float32Array(4), photons?.data ?? new Float32Array(8)];
    return targets ? [maps?.data ?? new Float32Array(4), targets.data] : maps ? [maps.data] : [];
  }
  getProgress() {
    return {
      revision: this.revision,
      samples: this.samples,
      targetSamples:
        this.options.features.includes('progressive') &&
        (this.accepted?.scene.packed.length ?? 0) > 0
          ? this.options.preview
          : 1,
      refining:
        this.available &&
        (this.callback !== undefined || this.inFlight || (this.photonJob?.pending ?? false)),
    };
  }
  isAvailable() {
    return this.available;
  }
  private fail() {
    this.available = false;
    this.environmentTexture?.destroy();
    this.environmentTexture = null;
    this.photonMapper.dispose();
    this.inFlight = false;
    this.cancel();
    for (const t of this.pending) t.destroy();
    this.pending.clear();
  }
  private cancel() {
    if (this.callback !== undefined) this.scheduler?.cancel(this.callback);
    this.callback = undefined;
  }
  private reset() {
    this.cancel();
    this.revision++;
    this.samples = 0;
    this.inFlight = false;
  }
  private buffer(data: ArrayBuffer | ArrayBufferView, usage: number) {
    const size = Math.max(144, data.byteLength);
    if (
      size > this.device.limits.maxBufferSize ||
      ((usage & U.STORAGE) !== 0 && size > this.device.limits.maxStorageBufferBindingSize)
    )
      throw new RenderError('RND-E008', 'Scene exceeds GPU buffer limit');
    const b = this.device.createBuffer({
      size,
      usage: usage | U.COPY_DST,
    });
    try {
      this.device.queue.writeBuffer(b, 0, data as ArrayBuffer);
      return b;
    } catch (e) {
      b.destroy();
      throw e;
    }
  }
  upload(input: GeometryBuffers) {
    if (!this.available) return;
    const geometry = snapshotGeometry(
      input,
      this.accepted?.geometry ?? null,
      this.getCapabilities().maxBones,
    );
    assertMaterialSupport(geometry, this.getCapabilities());
    if (geometry === this.accepted?.geometry) return;
    validateGlass(
      geometry.materials ?? [],
      this.options.photonMapping.mode !== 'off'
        ? 'photon'
        : this.options.indirectLighting.mode !== 'stochastic'
          ? 'normal-maps'
          : this.options.reflectionSampling.mode !== 'ordinary'
            ? 'targets'
            : 'ordinary',
    );
    const scene = packScene(geometry, this.accepted?.scene);
    const frame = this.lastFrame;
    const extent = { scale: 1 };
    const bounds = refit(
      scene,
      bones(frame ?? { viewProjection: new Float32Array(16) }),
      this.options.reflectionSampling.candidates > 0 ? extent : undefined,
    );
    const maps = this.prepareMaps(
      scene,
      geometry,
      bones(frame ?? { viewProjection: new Float32Array(16) }),
    );
    const targets = this.prepareTargets(
      scene,
      geometry,
      bones(frame ?? { viewProjection: new Float32Array(16) }),
      extent.scale,
    );
    const emission = this.prepareEmission(
      scene,
      geometry,
      bones(frame ?? { viewProjection: new Float32Array(16) }),
    );
    const data = [
      scene.packed,
      new Uint32Array(bounds),
      scene.bvh?.indices ?? new Uint32Array(4),
      attributeBoneTable(
        scene.attributes,
        frame ?? { viewProjection: new Float32Array(16) },
        this.getCapabilities().maxBones,
      ),
      scene.shading,
      ...this.cacheData(maps, targets),
    ];
    const buffers: GPUBuffer[] = [];
    try {
      for (const value of data) {
        if (Math.max(16, value.byteLength) > this.device.limits.maxStorageBufferBindingSize)
          throw new RenderError('RND-E008', 'Scene exceeds GPU buffer limit');
        buffers.push(this.buffer(value, U.STORAGE));
      }
    } catch (e) {
      for (const b of buffers) b.destroy();
      throw e;
    }
    const old = this.accepted;
    this.accepted = {
      geometry,
      scene,
      buffers,
      frame,
      boneKey:
        maps || targets || emission
          ? JSON.stringify(bones(frame ?? { viewProjection: new Float32Array(16) }))
          : '',
      bounds,
      maps,
      targets,
      emission,
    };
    try {
      const next = this.target ? this.makeTarget(this.target.width, this.target.height) : null;
      this.target?.destroy();
      this.target = next;
    } catch (e) {
      this.accepted = old;
      for (const b of buffers) b.destroy();
      throw e;
    }
    this.geometryEpoch++;
    this.photonKey = '';
    this.photonJob = null;
    this.photonCache = null;
    for (const b of old?.buffers ?? []) b.destroy();
    if (maps) this.mapBuilds++;
    if (targets) this.reflectionBuilds++;
    this.reset();
  }
  resize(width: number, height: number, dpr: number) {
    if (!this.available) return;
    if (![width, height, dpr].every(Number.isFinite) || width <= 0 || height <= 0 || dpr <= 0)
      return;
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (w < 1 || h < 1) return;
    if (
      w > this.device.limits.maxTextureDimension2D ||
      h > this.device.limits.maxTextureDimension2D
    )
      throw new RenderError('RND-E008', 'Size exceeds device limits');
    if (this.target?.width === w && this.target.height === h) return;
    const target = this.makeTarget(w, h);
    const oldWidth = this.canvas.width;
    const oldHeight = this.canvas.height;
    try {
      this.canvas.width = w;
      this.canvas.height = h;
    } catch (e) {
      target.destroy();
      try {
        this.canvas.width = oldWidth;
        this.canvas.height = oldHeight;
      } catch {
        /* preserve original failure */
      }
      throw new RenderError('RND-E008', `Resize failed: ${String(e)}`);
    }
    this.target?.destroy();
    this.target = target;
    this.reset();
  }
  render(input: RenderFrame) {
    if (!this.available) return;
    const frame = snapshotFrame(input, this.getCapabilities().maxBones);
    if (
      frame.lights?.some((l) =>
        [...l.position, ...l.color, l.radius ?? 0].some((v) => Math.abs(v) > 1e6),
      )
    )
      throw new RenderError('RND-E008', 'Tracer light limit exceeded');
    inverse(frame.viewProjection);
    const matrices = bones(frame);
    const accepted = this.accepted;
    if (!accepted) {
      this.lastFrame = frame;
      return;
    }
    let paletteWritten = false;
    const writePalette = () => {
      if (paletteWritten) return;
      try {
        this.device.queue.writeBuffer(
          accepted.buffers[3] as GPUBuffer,
          Math.max(16, accepted.scene.attributes.byteLength),
          packedBones(matrices),
        );
        paletteWritten = true;
      } catch (error) {
        // A queue write may have partially changed shared storage. Stop preview
        // rather than keep rendering a mixture of accepted and attempted state.
        this.fail();
        throw new RenderError('RND-E008', `Bone submission failed: ${String(error)}`);
      }
    };
    const key = JSON.stringify([
      Array.from(frame.viewProjection),
      matrices.map((m) => Array.from(m)),
      frame.lights ?? [],
    ]);
    if (
      JSON.stringify(
        accepted.frame && [
          Array.from(accepted.frame.viewProjection),
          bones(accepted.frame).map((m) => Array.from(m)),
          accepted.frame.lights ?? [],
        ],
      ) !== key
    ) {
      const boneKey = JSON.stringify(matrices);
      if (boneKey !== accepted.boneKey) {
        const extent = { scale: 1 };
        const bounds = refit(
          accepted.scene,
          matrices,
          this.options.reflectionSampling.candidates > 0 ? extent : undefined,
        );
        const maps = this.prepareMaps(accepted.scene, accepted.geometry, matrices);
        const targets = this.prepareTargets(
          accepted.scene,
          accepted.geometry,
          matrices,
          extent.scale,
        );
        const emission = this.prepareEmission(accepted.scene, accepted.geometry, matrices);
        if (maps || targets || emission) {
          const owned: GPUBuffer[] = [];
          let target: Target | null = null;
          try {
            const boundsBuffer = this.buffer(bounds, U.STORAGE);
            owned.push(boundsBuffer);
            const buffers = accepted.buffers.slice(0, 5);
            buffers[1] = boundsBuffer;
            for (const data of this.cacheData(maps, targets)) {
              const buffer = this.buffer(data, U.STORAGE);
              owned.push(buffer);
              buffers.push(buffer);
            }
            if (this.target)
              target = this.makeTarget(this.target.width, this.target.height, buffers);
            writePalette();
            accepted.buffers[1]?.destroy();
            for (const buffer of accepted.buffers.slice(5)) buffer.destroy();
            accepted.buffers = buffers;
            accepted.maps = maps;
            accepted.targets = targets;
            accepted.emission = emission;
            if (maps) this.mapBuilds++;
            if (targets) this.reflectionBuilds++;
            this.target?.destroy();
            this.target = target;
          } catch (error) {
            target?.destroy();
            for (const buffer of owned) buffer.destroy();
            throw error;
          }
        } else {
          try {
            writePalette();
            this.device.queue.writeBuffer(accepted.buffers[1] as GPUBuffer, 0, bounds);
          } catch (error) {
            this.fail();
            throw new RenderError('RND-E008', `Pose submission failed: ${String(error)}`);
          }
        }
        accepted.bounds = bounds;
        accepted.boneKey = boneKey;
      }
      writePalette();
      accepted.frame = frame;
      this.lastFrame = frame;
      this.reset();
    }
    writePalette();
    if (!this.target) this.resize(this.canvas.width || 1, this.canvas.height || 1, 1);
    this.ensurePhotons();
    if (this.samples === 0) this.step();
  }
  private makeTarget(width: number, height: number, captureBuffers?: GPUBuffer[]): Target {
    if (width * height * 16 > this.device.limits.maxStorageBufferBindingSize)
      throw new RenderError('RND-E008', 'Image exceeds storage limit');
    const owned: (GPUBuffer | GPUTexture)[] = [];
    try {
      const sum = this.device.createBuffer({
        size: width * height * 16,
        usage: U.STORAGE | U.COPY_DST,
      });
      owned.push(sum);
      const state = this.device.createBuffer({ size: 288, usage: U.UNIFORM | U.COPY_DST });
      owned.push(state);
      const image = this.device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage: 1 | 4 | 8,
      });
      owned.push(image);
      const resources = captureBuffers ?? this.accepted?.buffers ?? [];
      const dummy: GPUBuffer[] = [];
      while (resources.length + dummy.length < 7) {
        const b = this.buffer(new Uint32Array(4), U.STORAGE);
        dummy.push(b);
        owned.push(b);
      }
      const all = [...resources, ...dummy];
      const entries: GPUBindGroupEntry[] = [
        { binding: 0, resource: { buffer: all[0] as GPUBuffer } },
        { binding: 1, resource: { buffer: sum } },
        { binding: 3, resource: { buffer: state } },
        { binding: 4, resource: { buffer: all[1] as GPUBuffer } },
        { binding: 5, resource: { buffer: all[2] as GPUBuffer } },
        { binding: 6, resource: { buffer: all[3] as GPUBuffer } },
        { binding: 7, resource: { buffer: all[4] as GPUBuffer } },
      ];
      entries.push({ binding: 9, resource: { buffer: all[5] as GPUBuffer } });
      entries.push({ binding: 10, resource: { buffer: all[6] as GPUBuffer } });
      if (this.environmentTexture)
        entries.push({ binding: 11, resource: this.environmentTexture.createView() });
      const group = this.device.createBindGroup({
        layout: this.trace.getBindGroupLayout(0),
        entries,
      });
      const display = this.device.createBindGroup({
        layout: this.display.getBindGroupLayout(0),
        entries: [
          { binding: 1, resource: { buffer: sum } },
          { binding: 3, resource: { buffer: state } },
          { binding: 8, resource: image.createView() },
        ],
      });
      const present = this.device.createBindGroup({
        layout: this.present.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: image.createView() }],
      });
      return {
        width,
        height,
        sum,
        state,
        image,
        group,
        display,
        present,
        destroy() {
          for (const r of owned) r.destroy();
        },
      };
    } catch (e) {
      for (const r of owned) r.destroy();
      throw e;
    }
  }
  private stateData(
    width: number,
    height: number,
    frame: RenderFrame,
    sample: number,
    primitiveCount: number,
    nodeCount: number,
  ) {
    const state = new Float32Array(72);
    const ints = new Uint32Array(state.buffer);
    state.set(inverse(frame.viewProjection));
    state[23] = this.options.exposure;
    ints.set([width, height, primitiveCount, sample], 24);
    ints.set(
      [
        this.options.bounces,
        +this.options.features.includes('shadows'),
        this.options.seed,
        3 | (nodeCount << 2),
      ],
      28,
    );
    frame.lights?.forEach((l, i) => {
      state.set(l.position, 32 + i * 4);
      state[35 + i * 4] = l.radius ?? 0;
      state.set(l.color, 48 + i * 4);
    });
    state.set(this.options.environment, 64);
    state[67] = frame.lights?.length ?? 0;
    ints[68] = Math.max(1, primitiveCount);
    ints[69] = bones(frame).length;
    return state;
  }
  private submit(
    target: Target,
    frame: RenderFrame,
    sample: number,
    show: boolean,
    primitiveCount = (this.accepted?.scene.packed.length ?? 0) / 36,
    nodeCount = this.accepted?.scene.bvh?.nodeCount ?? 0,
  ) {
    const state = this.stateData(
      target.width,
      target.height,
      frame,
      sample,
      primitiveCount,
      nodeCount,
    );
    this.device.queue.writeBuffer(target.state, 0, state);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this.trace);
    pass.setBindGroup(0, target.group);
    pass.dispatchWorkgroups(Math.ceil(target.width / 8), Math.ceil(target.height / 8));
    pass.setPipeline(this.display);
    pass.setBindGroup(0, target.display);
    pass.dispatchWorkgroups(Math.ceil(target.width / 8), Math.ceil(target.height / 8));
    pass.end();
    if (show) {
      const render = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: this.context.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      render.setPipeline(this.present);
      render.setBindGroup(0, target.present);
      render.draw(3);
      render.end();
    }
    this.device.queue.submit([encoder.finish()]);
  }
  private async step() {
    if (
      !this.available ||
      !this.target ||
      !this.accepted?.frame ||
      this.inFlight ||
      (this.photonJob?.pending ?? false)
    )
      return;
    const revision = this.revision;
    this.inFlight = true;
    try {
      this.submit(this.target, this.accepted.frame, this.samples, true);
      await this.device.queue.onSubmittedWorkDone();
      if (!this.available || revision !== this.revision) return;
      this.inFlight = false;
      this.samples++;
      if (this.samples < this.getProgress().targetSamples && this.scheduler)
        this.callback = this.scheduler.request(() => {
          if (revision !== this.revision || !this.available) return;
          this.callback = undefined;
          void this.step();
        });
    } catch {
      if (revision === this.revision) this.fail();
    }
  }
  async capturePixels(width: number, height: number) {
    if (this.photonError) throw this.photonError;
    if (!this.available) throw new RenderError('RND-E005', 'Tracer unavailable');
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width * height * 16 > this.device.limits.maxStorageBufferBindingSize ||
      width > this.device.limits.maxTextureDimension2D ||
      height > this.device.limits.maxTextureDimension2D
    )
      throw new RenderError('RND-E005', 'Invalid capture size');
    if (!this.accepted?.frame) {
      const black = new Uint8Array(width * height * 4);
      for (let i = 3; i < black.length; i += 4) black[i] = 255;
      return black;
    }
    this.ensurePhotons();
    const frame = snapshotFrame(this.accepted.frame);
    const saved = { ...this.accepted };
    const job = this.photonJob;
    let photons = this.photonCache;
    if (job) {
      job.readers++;
      try {
        photons = await job.promise;
      } finally {
        job.readers--;
      }
    }
    if (this.photonError) throw this.photonError;
    if (!this.available) throw new RenderError('RND-E005', 'Tracer unavailable');
    const buffers: GPUBuffer[] = [];
    let target: Target | undefined;
    let read: GPUBuffer | undefined;
    try {
      for (const data of [
        saved.scene.packed,
        new Uint32Array(saved.bounds),
        saved.scene.bvh?.indices ?? new Uint32Array(4),
        attributeBoneTable(saved.scene.attributes, frame, this.getCapabilities().maxBones),
        saved.scene.shading,
        ...this.cacheData(saved.maps, saved.targets, photons),
      ])
        buffers.push(this.buffer(data, U.STORAGE));
      target = this.makeTarget(width, height, buffers);
      this.pending.add(target);
      for (let i = 0; i < this.options.capture; i++) {
        if (!this.available) throw new Error('Capture cancelled');
        this.submit(
          target,
          frame,
          i,
          false,
          saved.scene.packed.length / 36,
          saved.scene.bvh?.nodeCount ?? 0,
        );
        if (i % 16 === 15) await this.device.queue.onSubmittedWorkDone();
      }
      const stride = Math.ceil((width * 4) / 256) * 256;
      read = this.device.createBuffer({ size: stride * height, usage: U.MAP_READ | U.COPY_DST });
      const encoder = this.device.createCommandEncoder();
      encoder.copyTextureToBuffer(
        { texture: target.image },
        { buffer: read, bytesPerRow: stride },
        [width, height],
      );
      this.device.queue.submit([encoder.finish()]);
      await read.mapAsync(1);
      if (!this.available) throw new Error('Device lost');
      const mapped = new Uint8Array(read.getMappedRange());
      const pixels = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++)
        pixels.set(mapped.subarray(y * stride, y * stride + width * 4), y * width * 4);
      read.unmap();
      return pixels;
    } catch (e) {
      throw new RenderError('RND-E005', `Capture failed: ${String(e)}`);
    } finally {
      read?.destroy();
      target?.destroy();
      if (target) this.pending.delete(target);
      for (const b of buffers) b.destroy();
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.fail();
    this.target?.destroy();
    this.target = null;
    for (const b of this.accepted?.buffers ?? []) b.destroy();
    this.accepted = null;
    try {
      this.context.unconfigure();
    } finally {
      this.device.destroy();
    }
  }
}
export async function createWebGPUPathTracerBackend(
  canvas: HTMLCanvasElement,
  input: WebGPUPathTracerOptions = {},
): Promise<WebGPUPathTracerBackend> {
  const options = validateTracerOptions(input);
  let scheduler = options.scheduler;
  if (options.features.includes('progressive') && !scheduler) {
    if (typeof globalThis.requestAnimationFrame !== 'function')
      throw new RenderError('RND-E007', 'A refinement scheduler is required');
    scheduler = {
      now: () => performance.now(),
      request: (cb) => requestAnimationFrame(cb),
      cancel: (id) => cancelAnimationFrame(id),
    };
  }
  let device: GPUDevice | undefined;
  let environmentTexture: GPUTexture | null = null;
  try {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter();
    if (!adapter) throw new Error('No WebGPU adapter');
    device = await adapter.requestDevice();
    let lost = false;
    void device.lost.then(() => {
      lost = true;
    });
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    const map = options.environmentMap;
    if (map) {
      if (
        map.width > device.limits.maxTextureDimension2D ||
        map.height > device.limits.maxTextureDimension2D
      )
        throw new RenderError('RND-E008', 'Environment exceeds device texture dimensions');
      environmentTexture = device.createTexture({
        label: 'modeler-environment',
        size: [map.width, map.height],
        format: 'rgba32uint',
        usage: 2 | 4,
      });
      const rgba = new Float32Array(map.width * map.height * 4);
      for (let i = 0; i < map.width * map.height; i++) {
        rgba[i * 4] = map.pixels[i * 3] as number;
        rgba[i * 4 + 1] = map.pixels[i * 3 + 1] as number;
        rgba[i * 4 + 2] = map.pixels[i * 3 + 2] as number;
      }
      device.queue.writeTexture(
        { texture: environmentTexture },
        rgba,
        { bytesPerRow: map.width * 16 },
        [map.width, map.height],
      );
    }
    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('No WebGPU canvas');
    const module = device.createShaderModule({ code: createTraceShader(!!map) });
    const info = await module.getCompilationInfo();
    if (info.messages.some((m) => m.type === 'error'))
      throw new RenderError('RND-E002', info.messages.map((m) => m.message).join('\n'));
    const trace = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: {
        module,
        entryPoint: 'main',
        constants: {
          ...(map
            ? { ENVIRONMENT_INTENSITY: map.intensity, ENVIRONMENT_ROTATION: map.rotation }
            : {}),
          SUPPRESS_FRESNEL: +options.suppressFresnel,
          PHOTON_MAPPING: +(options.photonMapping.mode === 'caustics'),
          PHOTON_DEPTH: options.photonMapping.maxReflections,
          TARGET_CANDIDATES: options.reflectionSampling.candidates,
          SUPPRESS_UNTARGETED: +options.reflectionSampling.suppressUntargeted,
          SUPPRESS_CHAINS: +options.reflectionSampling.suppressChains,
          NORMAL_MAPS: +(options.indirectLighting.mode === 'bvh-normal-maps'),
          ISOLATE_INDIRECT: +options.indirectLighting.isolate,
        },
      },
    });
    const display = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'display' },
    });
    const present = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: device.createShaderModule({ code: PRESENT_SHADER }), entryPoint: 'vs' },
      fragment: {
        module: device.createShaderModule({ code: PRESENT_SHADER }),
        entryPoint: 'fs',
        targets: [{ format: globalThis.navigator.gpu.getPreferredCanvasFormat() }],
      },
      primitive: { topology: 'triangle-list' },
    });
    context.configure({
      device,
      format: globalThis.navigator.gpu.getPreferredCanvasFormat(),
      alphaMode: 'opaque',
    });
    const errors = await Promise.all([device.popErrorScope(), device.popErrorScope()]);
    if (errors.some(Boolean))
      throw new RenderError(
        'RND-E007',
        errors
          .filter(Boolean)
          .map((e) => e?.message)
          .join('\n'),
      );
    if (lost) throw new RenderError('RND-E007', 'Device lost during initialization');
    return new Backend(
      canvas,
      context,
      device,
      trace,
      display,
      present,
      options,
      scheduler,
      environmentTexture,
    );
  } catch (e) {
    environmentTexture?.destroy();
    device?.destroy();
    if (e instanceof RenderError) throw e;
    throw new RenderError('RND-E007', String(e));
  }
}
