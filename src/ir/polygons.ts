import type { LineProfileContour } from './types.js';

/** Each exterior begins one polygon, followed by its holes. */
export function validPolygonStarts(
  value: unknown,
  contours: readonly LineProfileContour[] | undefined,
  cap: boolean,
): value is readonly number[] {
  if (!Array.isArray(value) || !contours) return false;
  if (!contours.length) return !value.length && !cap;
  if (value[0] !== 0) return false;
  let previous = -1;
  for (const start of value) {
    if (!Number.isInteger(start) || start <= previous || start >= contours.length) return false;
    previous = start;
  }
  let count = 0;
  for (const contour of contours) {
    if (!contour.closed || contour.points.length < 3) return false;
    count += contour.points.length;
  }
  return count <= 8192;
}
