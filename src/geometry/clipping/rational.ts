// Homogeneous coordinates (x/w, y/w), w positive. Only input vertices and
// proper intersections are interned, so every node needs a canonical triple.
export interface Point {
  x: bigint;
  y: bigint;
  w: bigint;
}
export type Pair = [number, number];

const abs = (n: bigint) => (n < 0n ? -n : n);
export const sign = (n: bigint) => (n < 0n ? -1 : n > 0n ? 1 : 0);
export function gcd(a: bigint, b: bigint) {
  let x = abs(a);
  let y = abs(b);
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}
function reduced(x: bigint, y: bigint, w: bigint): Point {
  if (!w) throw Error('Undefined intersection');
  const divisor = gcd(gcd(x, y), w) * BigInt(sign(w));
  return { x: x / divisor, y: y / divisor, w: w / divisor };
}

const bits = new DataView(new ArrayBuffer(8));
export function dyadic(value: number): [bigint, number] {
  if (!Number.isFinite(value)) throw Error('Nonfinite profile coordinate');
  if (Number.isInteger(value)) return [BigInt(value), 0];
  bits.setFloat64(0, Math.abs(value));
  const exponent = bits.getUint32(0) >>> 20;
  const fraction = bits.getBigUint64(0) & ((1n << 52n) - 1n);
  const significand = exponent ? (1n << 52n) | fraction : fraction;
  return [value < 0 ? -significand : significand, 1075 - Math.max(exponent, 1)];
}

export function exact([x, y]: Pair): Point {
  const [a, u] = dyadic(x);
  const [b, v] = dyadic(y);
  const shift = Math.max(u, v);
  if (!shift) return { x: a, y: b, w: 1n };
  return reduced(a << BigInt(shift - u), b << BigInt(shift - v), 1n << BigInt(shift));
}

// Scale before division to round once, including subnormal and halfway cases.
export function rounded(value: bigint, w: bigint) {
  if (!value) return 0;
  let n = abs(value);
  let d = w;
  let log = n.toString(2).length - d.toString(2).length;
  if (n << BigInt(Math.max(0, -log)) < d << BigInt(Math.max(0, log))) log--;
  const unit = Math.max(log - 52, -1074);
  if (unit < 0) n <<= BigInt(-unit);
  else d <<= BigInt(unit);
  const q = n / d;
  const twice = 2n * (n % d);
  const roundUp = twice > d || (twice === d && q % 2n === 1n);
  return sign(value) * Number(roundUp ? q + 1n : q) * 2 ** unit;
}
export function binary64(p: Point): Pair {
  return [rounded(p.x, p.w), rounded(p.y, p.w)];
}

export function compare(a: Point, b: Point) {
  return sign(a.x * b.w - b.x * a.w) || sign(a.y * b.w - b.y * a.w);
}
export function midpoint(a: Point, b: Point): Point {
  return { x: a.x * b.w + b.x * a.w, y: a.y * b.w + b.y * a.w, w: 2n * a.w * b.w };
}

// A cross product gives the line through two points. The dual construction
// gives the point at which two nonparallel lines meet.
export function cross(a: Point, b: Point): Point {
  return { x: a.y * b.w - a.w * b.y, y: a.w * b.x - a.x * b.w, w: a.x * b.y - a.y * b.x };
}
// Error bound for the difference of two products of coordinate differences.
// Include an absolute floor for subnormal products.
export function determinantError(x: number, y: number) {
  return 32 * (Number.EPSILON * (Math.abs(x) + Math.abs(y)) + Number.MIN_VALUE);
}

export function lineSide(line: Point, c: Point) {
  return sign(line.x * c.x + line.y * c.y + line.w * c.w);
}
export function turn(a: Point, b: Point, c: Point) {
  return lineSide(cross(a, b), c);
}
export function intersection(a: Point, b: Point, c: Point, d: Point) {
  const { x, y, w } = cross(cross(a, b), cross(c, d));
  return reduced(x, y, w);
}
export function crosses(a: Point, b: Point, p: Point) {
  const up = b.y * p.w > p.y * b.w;
  return a.y * p.w > p.y * a.w !== up && turn(a, b, p) > 0 === up;
}
