import { rotateVector } from '../math/quaternions.js';
import { cross, subtract } from '../math/vectors.js';
import { segmentNormMin } from './analysis.js';
import type { Track } from './tracks.js';
import { angularSpeedBound, sampleTrack } from './tracks.js';

/** Certify look-at validity between keys using a derivative bound, not sampling alone. */
export function cameraTargetIsSafe(camera: Track, target: Track): boolean {
  // A different first intersection can appear discontinuously.
  if (camera.connections || target.connections) return false;
  // The merged key schedule below does not prove subsequent wrapped intervals.
  if (camera.cyclic || target.cyclic) return false;
  const times = new Set([0]);
  for (const track of [camera, target]) {
    for (let i = 0; i < track.frames.length; i++) {
      const key = i / track.rate;
      if (!Number.isFinite(key)) return false;
      times.add(key);
    }
  }
  const keys = [...times].sort((a, b) => a - b);
  const interval = (a: number, b: number, depth: number): boolean => {
    const midpoint = a + (b - a) / 2;
    if (!Number.isFinite(midpoint)) return false;
    const left = sampleTrack(camera, a);
    const right = sampleTrack(camera, b);
    const ta = sampleTrack(target, a);
    const tb = sampleTrack(target, b);
    if (left === null || right === null || ta === null || tb === null) return false;
    const ra = subtract(ta.position, left.position);
    const rb = subtract(tb.position, right.position);
    // Subtracting/interpolating nearby positions far from the origin can erase
    // a valid-looking separation. Include floating-point roundoff in the proof.
    const roundoff =
      32 *
      Number.EPSILON *
      Math.max(
        1,
        Math.hypot(...left.position),
        Math.hypot(...right.position),
        Math.hypot(...ta.position),
        Math.hypot(...tb.position),
      );
    if (segmentNormMin(ra, rb) < roundoff + 1e-8) return false;
    const middle = sampleTrack(camera, midpoint);
    const tm = sampleTrack(target, midpoint);
    if (middle === null || tm === null) return false;
    const r = subtract(tm.position, middle.position);
    const up = rotateVector(middle.orientation, [0, 1, 0]);
    const rd = Math.hypot(...subtract(rb, ra));
    // |d(r cross up)| <= |dr| + max|r| * angularSpeed.
    // The bound uses original track keys, not subdivision endpoint chords.
    const turn = angularSpeedBound(camera, midpoint) * (b - a);
    const variation = (rd + Math.max(Math.hypot(...ra), Math.hypot(...rb)) * turn) / 2;
    if (Math.hypot(...cross(r, up)) > variation + roundoff + 1e-8) return true;
    if (depth === 0 || midpoint === a || midpoint === b) return false;
    return interval(a, midpoint, depth - 1) && interval(midpoint, b, depth - 1);
  };
  if (keys.length === 1) return interval(0, 0, 0);
  for (let i = 1; i < keys.length; i++)
    if (!interval(keys[i - 1] ?? 0, keys[i] ?? 0, 12)) return false;
  return true;
}
