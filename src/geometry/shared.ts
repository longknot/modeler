import type { LineProfile } from '../ir/index.js';

/** The two triangles for each edge bind to the start and end rings.
 * Repeating this strip avoids a segment-count times point-count index table. */
export interface SweepTemplate {
  readonly profile: LineProfile;
  readonly segments: number;
  readonly strips: readonly (readonly [number, number, number, number])[];
}

export function createSweepTemplate(profile: LineProfile, segments: number): SweepTemplate {
  const count = profile.points.length;
  const strips = Array.from({ length: profile.closed ? count : count - 1 }, (_, i) => {
    const next = (i + 1) % count;
    // start[i], end[i], end[next], start[next]
    return [i, i, next, next] as const;
  });
  return { profile, segments, strips };
}
