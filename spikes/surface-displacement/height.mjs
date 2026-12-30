// Grayscale samples in linear units. First row is north. A periodic grid
// stores the meridian once, so longitude i is i / width, not i / (width-1).
export function grid(width, height, fn, periodic = false) {
  for (const n of [width, height])
    if (!Number.isInteger(n) || n < 2 || n > 257) throw Error('Expected 2–257 samples per axis');
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const value = fn(x / (periodic ? width : width - 1), 1 - y / (height - 1));
      if (!(value >= 0 && value <= 1)) throw Error('Expected a normalized measurement');
      data[y * width + x] = value;
    }
  return { width, height, data, periodic };
}
const clamp = (t) => Math.max(0, Math.min(1, t));
function cubic(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
export function sampler(image, method, chart = 'plane') {
  const { width: w, height: h, data, periodic } = image;
  if (!['bilinear', 'spline'].includes(method)) throw Error('Unknown filter');
  const spline = method === 'spline';
  const mean = (y) => data.subarray(y * w, (y + 1) * w).reduce((a, b) => a + b, 0) / w;
  const north = mean(0);
  const south = mean(h - 1);
  function row(y, i, t) {
    if (chart === 'sphere' && (y === 0 || y === h - 1)) return y === 0 ? north : south;
    const k = y * w;
    const b = data[k + i];
    const c = data[k + ((i + 1) % w)];
    if (!spline) return b + t * (c - b);
    const a = i === 0 && !periodic ? 2 * b - c : data[k + ((i + w - 1) % w)];
    const d = i + 2 >= w && !periodic ? 2 * c - b : data[k + ((i + 2) % w)];
    return cubic(a, b, c, d, t);
  }
  return (u, v) => {
    const x = periodic ? (u - Math.floor(u)) * w : clamp(u) * (w - 1);
    const y = (1 - clamp(v)) * (h - 1);
    const i = Math.min(Math.floor(x), periodic ? w - 1 : w - 2);
    const j = Math.min(Math.floor(y), h - 2);
    const b = row(j, i, x - i);
    const c = row(j + 1, i, x - i);
    if (!spline) return b + (y - j) * (c - b);
    return cubic(
      j === 0 ? 2 * b - c : row(j - 1, i, x - i),
      b,
      c,
      j + 2 === h ? 2 * c - b : row(j + 2, i, x - i),
      y - j,
    );
  };
}
