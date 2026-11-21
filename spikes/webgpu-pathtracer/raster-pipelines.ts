import type { MapSize } from './occlusion-maps.js';
import { rasterGrid } from './raster-grid.js';
import type { RasterTeam } from './raster-team.js';

// Share lazy pipelines across camera layers; existing modes pay no compilation cost.
export class RasterPipelines {
  private module: Promise<GPUShaderModule> | undefined;
  private pending = new Map<string, Promise<GPUComputePipeline>>();
  private ready = new Map<string, GPUComputePipeline>();
  constructor(
    private device: GPUDevice,
    private layout: GPUPipelineLayout,
    private source: string,
  ) {}
  private shader(): Promise<GPUShaderModule> {
    this.module ??= (async () => {
      const module = this.device.createShaderModule({ code: this.source });
      const info = await module.getCompilationInfo();
      const errors = info.messages.filter((m) => m.type === 'error');
      if (errors.length) throw new Error(errors.map((m) => m.message).join('\n'));
      return module;
    })();
    return this.module;
  }
  ensure(
    size: MapSize,
    teams: boolean,
    packets = false,
    team: RasterTeam = 8,
  ): Promise<GPUComputePipeline> {
    const key = `${size}:${teams}:${packets}:${team}`;
    let task = this.pending.get(key);
    if (!task) {
      task = (async () => {
        const module = await this.shader();
        const disk = rasterGrid(size);
        const pipeline = await this.device.createComputePipelineAsync({
          layout: this.layout,
          compute: {
            module,
            entryPoint: teams ? 'rasterTeams' : 'rasterHits',
            constants: {
              RASTER_EDGE: size,
              RASTER_TEAM: team,
              RASTER_PACKET: packets ? 4 : 1,
              DISK_LOW: disk.bits[0] as number,
              DISK_HIGH: disk.bits[1] as number,
              DISK_CELLS: disk.count,
            },
          },
        });
        this.ready.set(key, pipeline);
        return pipeline;
      })();
      this.pending.set(key, task);
    }
    return task;
  }
  get(size: MapSize, teams: boolean, packets = false, team: RasterTeam = 8): GPUComputePipeline {
    const pipeline = this.ready.get(`${size}:${teams}:${packets}:${team}`);
    if (!pipeline) throw new Error('Initialize the raster projection before encoding');
    return pipeline;
  }
}
