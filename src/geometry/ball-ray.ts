import type { Vec3 } from '../ir/index.js';
export interface BallRayHit {
  /** Parameter t in origin+t*direction; Euclidean distance only for unit directions. */
  readonly distance: number;
  readonly position: Vec3;
  readonly geometricNormal: Vec3;
  readonly normal: Vec3;
  readonly frontFacing: boolean;
}
export function intersectBallRay(
  ball: { readonly center: Vec3; readonly radius: number },
  origin: Vec3,
  direction: Vec3,
  min = 0.0001,
  max = Number.POSITIVE_INFINITY,
): BallRayHit | null {
  if (
    ![...ball.center, ball.radius, ...origin, ...direction, min].every(Number.isFinite) ||
    ball.radius <= 0 ||
    min < 0 ||
    !(max > min)
  )
    return null;
  const o: Vec3 = [
    origin[0] - ball.center[0],
    origin[1] - ball.center[1],
    origin[2] - ball.center[2],
  ];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(direction, direction);
  if (!(a > 0)) return null;
  const h = dot(o, direction);
  const p: Vec3 = [
    o[1] * direction[2] - o[2] * direction[1],
    o[2] * direction[0] - o[0] * direction[2],
    o[0] * direction[1] - o[1] * direction[0],
  ];
  const discriminant = ball.radius * ball.radius * a - dot(p, p);
  if (!(discriminant >= 0)) return null;
  const root = Math.sqrt(discriminant);
  const q = -h - (h >= 0 ? root : -root);
  const roots = q === 0 ? [-h / a] : [q / a, (dot(o, o) - ball.radius * ball.radius) / q];
  const distance = Math.min(...roots.filter((t) => t > min && t < max));
  if (!Number.isFinite(distance)) return null;
  const position = origin.map((v, i) => v + (direction[i] ?? 0) * distance) as unknown as Vec3;
  const n = position.map((v, i) => (v - (ball.center[i] ?? 0)) / ball.radius) as unknown as Vec3;
  const length = Math.hypot(...n);
  if (!(length > 0)) return null;
  const geometricNormal = n.map((v) => v / length) as unknown as Vec3;
  const frontFacing = dot(geometricNormal, direction) < 0;
  const normal = geometricNormal.map((v) => (frontFacing ? v : -v)) as unknown as Vec3;
  return { distance, position, geometricNormal, normal, frontFacing };
}
