import { checkProjectedMaps } from './map-fixtures.js';
import type { MapSize } from './occlusion-maps.js';
import { rasterGrid } from './raster-grid.js';

export async function checkRasterMaps(size: MapSize = 8) {
  const expected = { 4: 12, 6: 32, 8: 52 }[size];
  const disk = rasterGrid(size);
  if (disk.count !== expected) throw new Error('Wrong circular footprint');
  const hits = await checkProjectedMaps(size, 1, 'raster-hits');
  const teams = await checkProjectedMaps(size, 1, 'raster-triangles');
  for (let i = 0; i < hits.length; i++) {
    const a = hits[i];
    const b = teams[i];
    if (!a || !b || a.blocked !== b.blocked) throw new Error('Raster strategies disagree');
    if (b.candidates < a.candidates || b.candidates > a.candidates + 7)
      throw new Error('Unbounded triangle-team work');
  }
  if (
    !teams.some(
      (row, i) => row.fixture === 'early exit batch' && row.candidates > (hits[i]?.candidates ?? 0),
    )
  )
    throw new Error('No actual triangle-team batching witness');
  return [...hits, ...teams];
}
