import { checkProjectedMaps } from './map-fixtures.js';
import type { MapSize } from './occlusion-maps.js';
import type { AtlasCandidates, AtlasClipping } from './raster-atlas.js';
export async function checkAtlasMaps(
  size: MapSize = 8,
  quota: AtlasCandidates = 64,
  batching = true,
  compact = true,
  clipping: AtlasClipping = 'compute',
) {
  const rows = await checkProjectedMaps(
    size,
    1,
    'raster-atlas',
    quota,
    batching,
    compact,
    clipping,
  );
  for (const row of rows) {
    if (!row.atlas || row.atlas.windows < 1) throw new Error('No actual atlas window');
    if (row.fixture === 'streaming tail' && row.atlas.windows < Math.ceil(100 / quota))
      throw new Error('Candidates silently truncated');
    if (
      clipping === 'compute' &&
      (row.fixture === 'full' || row.fixture === 'near apex') &&
      row.atlas.triangles <= row.atlas.candidates
    )
      throw new Error('Clipping did not emit a multi-triangle hardware fan');
  }
  return rows;
}
