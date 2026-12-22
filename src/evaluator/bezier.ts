import { validBezierSegments } from '../ir/bezier.js';
import type { CommandInvocation, LineProfilePoint, Vec3 } from '../ir/index.js';
import { normalizeQuat, rotateVector } from '../math/quaternions.js';
import { add, lerpVec3, lerpVec4 } from '../math/vectors.js';
import { fail } from './errors.js';
import type { MutableFrame } from './frame.js';

const MAX_SAMPLES = 8192;
const EPSILON = 1e-12;

function cubic(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const a = lerpVec3(p0, p1, t);
  const b = lerpVec3(p1, p2, t);
  const c = lerpVec3(p2, p3, t);
  return lerpVec3(lerpVec3(a, b, t), lerpVec3(b, c, t), t);
}

function direction(a: Vec3, b: Vec3): Vec3 {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= EPSILON)
    fail('GEO-E005', 'Degenerate edge beside BEZIERTO');
  return [x / length, y / length, 0];
}

function clockwise(points: readonly LineProfilePoint[], origin: Vec3): boolean {
  // Compute signed area relative to one vertex to avoid cancellation far from the origin.
  let area = 0;
  let previousX = 0;
  let previousY = 0;
  for (const { position } of points) {
    const x = position[0] - origin[0];
    const y = position[1] - origin[1];
    area += previousX * y - previousY * x;
    previousX = x;
    previousY = y;
  }
  return area < 0;
}

/** One budget for the entire profile, including helper rules and isolated rail passes.
 * Keep sample provenance private so downstream consumers see ordinary profile points. */
export class BezierSamples {
  private readonly generated = new Set<LineProfilePoint>();

  append(points: LineProfilePoint[], args: CommandInvocation['bezier'], frame: MutableFrame): void {
    const start = points.at(-1);
    if (!start) fail('GEO-E005', 'BEZIERTO requires a preceding profile point');
    if (!args || !validBezierSegments(args[6])) fail('GEO-E005', 'Invalid BEZIERTO arguments');
    const [x1, y1, x2, y2, x3, y3, n] = args;
    if (this.generated.size + n > MAX_SAMPLES)
      fail('GEO-E005', 'BEZIERTO exceeds 8192 samples per profile');
    const orientation = normalizeQuat(frame.orientation);
    if (!orientation) fail('GEO-E005', 'Invalid BEZIERTO orientation');
    const local = (x: number, y: number) =>
      add(frame.position, rotateVector(orientation, [x * frame.scale, y * frame.scale, 0]));
    const p0 = start.position;
    const p1 = local(x1, y1);
    const p2 = local(x2, y2);
    const p3 = local(x3, y3);
    for (const p of [p0, p1, p2, p3]) {
      if (!p.every(Number.isFinite) || Math.abs(p[2]) > 1e-9)
        fail('GEO-E005', 'BEZIERTO requires finite points in the profile XY plane');
    }
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const point: LineProfilePoint = {
        position: i === n ? p3 : cubic(p0, p1, p2, p3, t),
        normal: [0, 0, 1],
        color: i === n ? [...frame.color] : lerpVec4(start.color, frame.color, t),
        weight: i === n ? [...frame.weight] : lerpVec4(start.weight, frame.weight, t),
      };
      if (
        !point.position.every(Number.isFinite) ||
        !point.color.every(Number.isFinite) ||
        !point.weight.every(Number.isFinite)
      )
        fail('GEO-E005', 'Nonfinite BEZIERTO sample');
      points.push(point);
      this.generated.add(point);
    }
  }

  // Wait for the next edge and the optional CLOSE before computing side normals.
  finish(points: LineProfilePoint[], closed: boolean, compound: boolean): void {
    const first = points[0];
    const last = points.at(-1);
    if (!first || !last || !points.some((p) => this.generated.has(p))) return;
    if (
      closed &&
      this.generated.has(last) &&
      Math.hypot(
        last.position[0] - first.position[0],
        last.position[1] - first.position[1],
        last.position[2] - first.position[2],
      ) <= 1e-9
    )
      points.pop();
    if (points.length < 2) fail('GEO-E005', 'BEZIERTO collapsed to a single point');
    const sign = closed && !compound && clockwise(points, first.position) ? -1 : 1;
    for (const [i, p] of points.entries()) {
      const next = points[i + 1];
      // The removed endpoint still identifies the start of a one-segment closing curve.
      const startsCurve = this.generated.has(next ?? last);
      const defaultNormal = p.normal[0] === 0 && p.normal[1] === 0 && p.normal[2] === 1;
      if (!this.generated.has(p) && !(startsCurve && defaultNormal)) continue;
      const before = points[i - 1] ?? (closed ? points.at(-1) : undefined);
      const after = next ?? (closed ? first : undefined);
      const incoming = before && direction(before.position, p.position);
      const outgoing = after && direction(p.position, after.position);
      let tangent = outgoing ?? incoming;
      if (!tangent) fail('GEO-E005', 'Missing BEZIERTO edge');
      if (incoming && outgoing) {
        const [x, y] = add(incoming, outgoing);
        const length = Math.hypot(x, y);
        if (length > EPSILON) tangent = [x / length, y / length, 0];
      }
      points[i] = { ...p, normal: [sign * tangent[1], -sign * tangent[0], 0] };
    }
  }
}
