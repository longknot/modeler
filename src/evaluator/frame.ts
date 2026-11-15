import type { Frame, Quat, Transform, Vec3, Vec4 } from '../ir/index.js';

export interface MutableFrame {
  position: [number, number, number];
  orientation: [number, number, number, number];
  scale: number;
  color: [number, number, number, number];
  weight: [number, number, number, number];
}

export function rootFrame(): MutableFrame {
  return {
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    scale: 1,
    color: [0, 0, 0, 0],
    weight: [0, 0, 0, 0],
  };
}

export function cloneFrame(frame: MutableFrame): MutableFrame {
  return {
    position: [...frame.position],
    orientation: [...frame.orientation],
    scale: frame.scale,
    color: [...frame.color],
    weight: [...frame.weight],
  };
}

export function freezeFrame(frame: MutableFrame): Frame {
  return {
    position: [...frame.position] as unknown as Vec3,
    orientation: [...frame.orientation] as unknown as Quat,
    scale: frame.scale,
    color: [...frame.color] as unknown as Vec4,
    weight: [...frame.weight] as unknown as Vec4,
  };
}

export function applyTransform(frame: MutableFrame, transform: Transform): void {
  const { key, value } = transform;
  switch (key) {
    case 'x':
      translate(frame, [value, 0, 0]);
      return;
    case 'y':
      translate(frame, [0, value, 0]);
      return;
    case 'z':
      translate(frame, [0, 0, value]);
      return;
    case 'rx':
      frame.orientation = multiply(frame.orientation, axisAngle('x', value));
      return;
    case 'ry':
      frame.orientation = multiply(frame.orientation, axisAngle('y', value));
      return;
    case 'rz':
      frame.orientation = multiply(frame.orientation, axisAngle('z', value));
      return;
    case 's':
      frame.scale *= value;
      return;
    case 'R':
      frame.color[0] += value;
      return;
    case 'G':
      frame.color[1] += value;
      return;
    case 'B':
      frame.color[2] += value;
      return;
    case 'A':
      frame.color[3] += value;
      return;
    case 'u':
      frame.weight[0] += value;
      return;
    case 'v':
      frame.weight[1] += value;
      return;
    case 'H':
      frame.weight[2] += value;
      return;
    case 'L':
      frame.weight[3] += value;
      return;
    default:
      return;
  }
}

function translate(frame: MutableFrame, local: Vec3): void {
  const offset = rotateVector(frame.orientation, local);
  frame.position[0] += offset[0];
  frame.position[1] += offset[1];
  frame.position[2] += offset[2];
}

function axisAngle(axis: 'x' | 'y' | 'z', radians: number): [number, number, number, number] {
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
