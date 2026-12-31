import { closestPoint, firstIntersection } from '../animation/connect.js';
import {
  type Track,
  interpolateFrame,
  normalizedFrame,
  resolvedKeys,
  sampleTrack,
  validateTrackPose,
} from '../animation/tracks.js';
import { EvalFailure } from '../evaluator/errors.js';
import type { Frame, Vec3 } from '../ir/types.js';
import { ModelerError } from './errors.js';
import type { ModelTrack, TrackFrame } from './types.js';

export interface CollectedTrack {
  readonly track: Track;
  keys?: readonly Frame[];
}

function copy(source: Frame): TrackFrame {
  validateTrackPose(source);
  const f = normalizedFrame(source);
  return {
    position: [...f.position],
    orientation: [...f.orientation],
    scale: f.scale,
    color: [...f.color],
    weight: [...f.weight],
  };
}

function keys(entry: CollectedTrack) {
  entry.keys ??= resolvedKeys(entry.track);
  return entry.keys;
}

function read<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof EvalFailure) throw new ModelerError(error.diagnostic.code, error.message);
    throw error;
  }
}

// Look up by name on every call so a borrowed handle cannot pin the frames.
export function borrowTrack(name: string, lookup: () => CollectedTrack): ModelTrack {
  function search(center: Vec3, radius: number | null) {
    const entry = lookup();
    if (!Array.isArray(center) || center.length !== 3 || !Array.from(center).every(Number.isFinite))
      throw new ModelerError('API-E004', 'Expected a finite 3D point');
    if (radius !== null && (!Number.isFinite(radius) || radius < 0))
      throw new ModelerError('API-E004', 'Invalid radius');
    return read(() => {
      // Required links in the guide must succeed, even if the outer query misses.
      const guide = keys(entry);
      if (!guide.length) return null;
      let hit: ReturnType<typeof closestPoint>;
      try {
        hit =
          radius === null
            ? closestPoint(center, guide, name)
            : firstIntersection(center, guide, radius, name);
      } catch (error) {
        if (error instanceof EvalFailure && error.diagnostic.code === 'ANIM-E008') return null;
        throw error;
      }
      const { a, b, fraction } = hit;
      return copy(fraction === 0 ? a : fraction === 1 ? b : interpolateFrame(a, b, fraction));
    });
  }
  return {
    keys: () => read(() => keys(lookup()).map(copy)),
    sampleTime(seconds) {
      const { track } = lookup();
      if (!Number.isFinite(seconds) || seconds < 0)
        throw new ModelerError('API-E004', 'Expected finite nonnegative seconds');
      return read(() => {
        const pose = sampleTrack(track, seconds);
        return pose && copy(pose);
      });
    },
    closestPoint: (center) => search(center, null),
    firstIntersection: (center, radius) => search(center, radius ?? Number.NaN),
  };
}
