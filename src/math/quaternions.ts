import type { Quat, Vec3 } from '../ir/index.js';

export function axisAngle(
  axis: 'x' | 'y' | 'z',
  radians: number,
): [number, number, number, number] {
  const half = radians / 2;
  const sin = Math.sin(half);
  const cos = Math.cos(half);
  if (axis === 'x') return [sin, 0, 0, cos];
  if (axis === 'y') return [0, sin, 0, cos];
  return [0, 0, sin, cos];
}

export function multiply(a: Quat, b: Quat): [number, number, number, number] {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function fromBasis(right: Vec3, up: Vec3, forward: Vec3): [number, number, number, number] {
  const m00 = right[0];
  const m01 = up[0];
  const m02 = forward[0];
  const m10 = right[1];
  const m11 = up[1];
  const m12 = forward[1];
  const m20 = right[2];
  const m21 = up[2];
  const m22 = forward[2];
  const trace = m00 + m11 + m22;

  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

export const ORIENTATION_EPSILON = 1e-12;

/** Snapshot host tuples before normalization. Sparse arrays are invalid. */
export function readQuaternion(value: unknown): [number, number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  for (let i = 0; i < 4; i++) if (!Object.hasOwn(value, i)) return null;
  return normalizeQuat([value[0], value[1], value[2], value[3]]);
}

/** Normalize on use; magnitude carries no scale. Safe even for huge finite tuples. */
export function normalizeQuat(q: Quat): [number, number, number, number] | null {
  const [x, y, z, w] = q;
  if (x === 0 && y === 0 && z === 0 && (w === 1 || w === -1)) return [x, y, z, w];
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w))
    return null;
  const norm = Math.hypot(x, y, z, w);
  if (norm <= ORIENTATION_EPSILON) return null;
  if (Math.abs(norm - 1) <= 2 * Number.EPSILON) return [x, y, z, w];
  const largest = Math.max(...q.map(Math.abs));
  const scaled = q.map((v) => v / largest) as [number, number, number, number];
  const size = Math.hypot(...scaled);
  return scaled.map((v) => v / size) as [number, number, number, number];
}

function rotationArc(a: Quat, b: Quat) {
  const left = normalizeQuat(a);
  const right = normalizeQuat(b);
  if (!left || !right) return null;
  let dot = left.reduce((sum, v, i) => sum + v * (right[i] ?? 0), 0);
  if (dot < 0) {
    for (let i = 0; i < 4; i++) right[i] = -(right[i] ?? 0);
    dot = -dot;
  }
  return { left, right, dot: Math.min(1, Math.max(0, dot)) };
}

/** Shortest path; exact 180-degree ties retain the supplied endpoint sign. */
export function slerpQuat(a: Quat, b: Quat, t: number): [number, number, number, number] | null {
  const arc = rotationArc(a, b);
  if (!arc) return null;
  const { left, right, dot } = arc;
  let x = 1 - t;
  let y = t;
  if (dot <= 0.9995) {
    const angle = Math.acos(dot);
    const sine = Math.sin(angle);
    x = Math.sin((1 - t) * angle) / sine;
    y = Math.sin(t * angle) / sine;
  }
  return normalizeQuat(
    left.map((v, i) => x * v + y * (right[i] ?? 0)) as [number, number, number, number],
  );
}

/** Physical radians per interpolation fraction; bounds SLERP and close-key NLERP. */
export function rotationSpeedBound(a: Quat, b: Quat): number | null {
  const arc = rotationArc(a, b);
  if (!arc) return null;
  const difference = Math.hypot(...arc.left.map((v, i) => v - (arc.right[i] ?? 0)));
  const sum = Math.hypot(...arc.left.map((v, i) => v + (arc.right[i] ?? 0)));
  return ((4 * difference) / sum) * (1 + 32 * Number.EPSILON) + 32 * Number.EPSILON;
}

/** Unit quaternion rotation; frame and external-input boundaries establish the invariant. */
export function rotateVector(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q;
  const tx = 2 * (qy * v[2] - qz * v[1]);
  const ty = 2 * (qz * v[0] - qx * v[2]);
  const tz = 2 * (qx * v[1] - qy * v[0]);
  return [
    v[0] + qw * tx + (qy * tz - qz * ty),
    v[1] + qw * ty + (qz * tx - qx * tz),
    v[2] + qw * tz + (qx * ty - qy * tx),
  ];
}
