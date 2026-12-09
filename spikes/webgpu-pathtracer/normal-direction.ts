/** Signed octahedral 12+12 bits; coordinate axes are exact. -2048 is reserved. */
export function encodeNormal24(n: readonly number[]): number {
  let [x = 0, y = 0, z = 0] = n;
  const length = Math.hypot(x, y, z);
  if (length < 1e-6) return 0x800800;
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z);
  x /= sum;
  y /= sum;
  z /= sum;
  if (z < 0) {
    const previous = x;
    x = (1 - Math.abs(y)) * (Math.sign(x) || 1);
    y = (1 - Math.abs(previous)) * (Math.sign(y) || 1);
  }
  return (Math.round(x * 2047) & 4095) | ((Math.round(y * 2047) & 4095) << 12);
}
export function decodeNormal24(code: number): number[] {
  if ((code & 0xffffff) === 0x800800) return [0, 0, 0];
  let x = ((code << 20) >> 20) / 2047;
  let y = ((code << 8) >> 20) / 2047;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const previous = x;
    x = (1 - Math.abs(y)) * (Math.sign(x) || 1);
    y = (1 - Math.abs(previous)) * (Math.sign(y) || 1);
  }
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length].map((v) => (v === 0 ? 0 : v));
}
