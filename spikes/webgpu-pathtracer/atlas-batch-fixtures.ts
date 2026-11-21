// Browser-test-only shader/clock injection; never imported by the renderer.
import { checkProjectedMaps } from './map-fixtures.js';
import type { AtlasClipping } from './raster-atlas.js';
export async function checkAtlasBatchFaults(clipping: AtlasClipping = 'compute') {
  const gpu = navigator.gpu;
  const requestAdapter = gpu.requestAdapter;
  const now = performance.now;
  const results: string[] = [];
  try {
    for (const fault of ['overflow', 'stall'] as const) {
      let clock = 0;
      performance.now = () => {
        clock += 0.01;
        return clock;
      };
      gpu.requestAdapter = async (options) => {
        const adapter = await requestAdapter.call(gpu, options);
        if (!adapter) return null;
        const requestDevice = adapter.requestDevice;
        adapter.requestDevice = async (descriptor) => {
          const device = await requestDevice.call(adapter, descriptor);
          const createModule = device.createShaderModule;
          device.createShaderModule = (descriptor) => {
            const marker = 'cursor.prepared+=cursor.emitted;';
            let module = descriptor;
            if (descriptor.code.includes(marker)) {
              const injected =
                fault === 'overflow'
                  ? 'atomicStore(&atlasState.overflow,1u);'
                  : 'cursor.emitted=0u;';
              module = {
                ...descriptor,
                code: descriptor.code.replace(
                  marker,
                  `${marker}\nif (cursor.prepared==32u) { ${injected} }`,
                ),
              };
            }
            return createModule.call(device, module);
          };
          return device;
        };
        return adapter;
      };
      let message = '';
      try {
        await checkProjectedMaps(8, 1, 'raster-atlas', 16, true, true, clipping);
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      const expected =
        fault === 'overflow' ? 'capacity invariant failed' : 'stopped making progress';
      if (!message.includes(expected) || !message.includes('batch window 1/2'))
        throw new Error(`Early ${fault} was hidden by a later header: ${message}`);
      results.push(message);
    }
  } finally {
    gpu.requestAdapter = requestAdapter;
    performance.now = now;
  }
  return results;
}

export async function checkAtlasCompletionTail(clipping: AtlasClipping = 'compute') {
  const now = performance.now;
  let clock = 0;
  try {
    performance.now = () => {
      clock += 0.01;
      return clock;
    };
    let result: Awaited<ReturnType<typeof checkProjectedMaps>> = [];
    for (const compact of [false, true]) {
      const rows = await checkProjectedMaps(8, 1, 'raster-atlas', 64, true, compact, clipping);
      const tails = rows.filter((r) => r.fixture === 'streaming tail');
      for (const row of tails)
        if (
          row.atlas?.windows !== 3 ||
          row.atlas.batches !== 2 ||
          row.atlas.candidates !== 200 ||
          row.atlas.scheduledHits !== (compact ? 4 : 6)
        )
          throw new Error('Completion-tail/zero-work windows were not exercised exactly');
      result = tails;
    }
    return result;
  } finally {
    performance.now = now;
  }
}
