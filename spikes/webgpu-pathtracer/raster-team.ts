// Private circular-map cooperative team width, specialized at pipeline creation.
export type RasterTeam = 8 | 16 | 32 | 64;
export const DEFAULT_RASTER_TEAM: RasterTeam = 32;
export function validateRasterTeam(value: unknown): asserts value is RasterTeam {
  if (typeof value !== 'number' || ![8, 16, 32, 64].includes(value))
    throw Error('Raster team must be 8, 16, 32 or 64');
}
