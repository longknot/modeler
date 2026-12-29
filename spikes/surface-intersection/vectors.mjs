export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mul = (a, t) => [a[0] * t, a[1] * t, a[2] * t];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a) => Math.sqrt(dot(a, a));
export const unit = (a) => mul(a, 1 / (norm(a) || 1));
export const mix = (a, b, t) => add(a, mul(sub(b, a), t));
export const distance = (a, b) => norm(sub(a, b));
export const rad = Math.PI / 180;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
