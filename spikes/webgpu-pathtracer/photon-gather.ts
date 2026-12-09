import prefix from './first-diffuse.wgsl?raw';
import type { LoopMode } from './loop-source.js';
import cache from './photon-cache.wgsl?raw';
import { photonSource } from './photon-source.js';
import trace from './trace.wgsl?raw';
import { ViewIrradianceCache } from './view-irradiance-cache.js';
/** Original photon profile; cache storage/lifecycle is shared with other light solvers. */
export class PhotonGatherCache extends ViewIrradianceCache {
  private mode = { mesh: false };
  setMesh(mesh: boolean) {
    this.mode.mesh = mesh;
  }
  constructor(
    device: GPUDevice,
    base: GPUBindGroupLayout,
    empty: GPUBindGroupLayout,
    emptyGroup: GPUBindGroup,
    photons: GPUBindGroupLayout,
    loops: LoopMode,
  ) {
    const mode = { mesh: false };
    super(device, base, empty, emptyGroup, photons, loops, {
      source: () => `${photonSource(trace)}\n${prefix}\n${cache}`,
      constants: (indexed, cached) => ({
        MESH_PHOTONS: Number(mode.mesh),
        INDEXED_GATHER: Number(indexed),
        CACHE_PRIMARY_GATHER: Number(cached),
        FIXED_PHOTON_CAMERA: Number(cached),
      }),
      viewKey: (data) => (mode.mesh ? new Uint32Array(data.slice().buffer)[28] : null),
      captureEntry: 'cachePrimaryPhotons',
      tile: { width: 64, height: 8 },
      profileEntry: 'profilePhotonGather',
    });
    this.mode = mode;
  }
}
