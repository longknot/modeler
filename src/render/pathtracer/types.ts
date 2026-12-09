export interface PathTracerPhotonMappingOptions {
  readonly mode: 'off' | 'caustics';
  readonly photons?: number;
  readonly radius?: number;
  readonly maxReflections?: number;
}
export interface PathTracerPhotonMappingStats {
  readonly mode: 'off' | 'caustics';
  readonly builds: number;
  readonly preparing: boolean;
  readonly targets: number;
  readonly launches: number;
  readonly deposits: number;
  readonly depthDeposits: readonly [number, number, number, number];
  readonly cacheBytes: number;
  readonly preparationMs: number;
}
import type { Scheduler } from '../../animation/types.js';
import type { EnvironmentMap } from '../../environment/index.js';
import type { BackendOptions, DescribedRenderBackend } from '../types.js';
export interface PathTracerReflectionSamplingOptions {
  readonly mode: 'ordinary' | 'targeted-replacement';
  readonly candidates?: 0 | 1 | 2 | 4 | 8;
  readonly suppressUntargeted?: boolean;
  readonly suppressChains?: boolean;
}
export interface PathTracerIndirectLightingOptions {
  readonly mode: 'stochastic' | 'bvh-normal-maps';
  readonly resolution?: 4 | 8;
  readonly isolate?: boolean;
}
export interface PathTracerIndirectLightingStats {
  readonly mode: 'stochastic' | 'bvh-normal-maps';
  readonly builds: number;
  readonly preparationMs: number;
  readonly cacheBytes: number;
  readonly clusters: number;
  readonly occupiedBins: number;
  readonly reflectionTargets: number;
  readonly reflectionCacheBytes: number;
  readonly reflectionPreparationMs: number;
  readonly reflectionBuilds: number;
}
export interface WebGPUPathTracerOptions extends BackendOptions {
  readonly photonMapping?: PathTracerPhotonMappingOptions;
  readonly reflectionSampling?: PathTracerReflectionSamplingOptions;
  readonly indirectLighting?: PathTracerIndirectLightingOptions;
  readonly previewSamples?: number;
  readonly captureSamples?: number;
  readonly maxSurfaceInteractions?: number;
  readonly seed?: number;
  readonly exposure?: number;
  readonly suppressFresnel?: boolean;
  readonly environment?: readonly [number, number, number];
  readonly environmentMap?: EnvironmentMap;
  readonly scheduler?: Scheduler;
}
export interface PathTracerProgress {
  readonly revision: number;
  readonly samples: number;
  readonly targetSamples: number;
  readonly refining: boolean;
}
export interface WebGPUPathTracerBackend extends DescribedRenderBackend {
  getIndirectLightingStats(): PathTracerIndirectLightingStats;
  getProgress(): PathTracerProgress;
  getPhotonMappingStats(): PathTracerPhotonMappingStats;
}
