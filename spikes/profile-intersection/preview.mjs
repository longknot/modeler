// Orthographic software preview of the actual MDG extrusion triangles.
// A small depth buffer keeps cavities and separate shells visible offline.
export function preview(canvas, positions, sites, radius, depth, view) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!positions) return;
  const image = ctx.createImageData(w, h);
  const pixels = image.data;
  const buffer = new Float32Array(w * h).fill(Number.NEGATIVE_INFINITY);
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < positions.length; i += 4) {
    const x = positions[i];
    const y = positions[i + 1];
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    y0 = Math.min(y, y0);
    y1 = Math.max(y, y1);
  }
  const k = Math.min(w * 0.82, h * 0.82) / Math.hypot(x1 - x0, y1 - y0, depth);
  const s = Math.sin(view.yaw);
  const c = Math.cos(view.yaw);
  const a = Math.sin(view.pitch);
  const b = Math.cos(view.pitch);
  function project(x, y, z) {
    const u = x - (x0 + x1) / 2;
    const v = y - (y0 + y1) / 2;
    const t = -s * u + c * v;
    const d = z - depth / 2;
    return [w / 2 + k * (c * u + s * v), h / 2 - k * (b * t + a * d), k * (-a * t + b * d)];
  }
  function put(i, z, r, g, b) {
    if (z <= buffer[i]) return;
    buffer[i] = z;
    pixels[i * 4] = r;
    pixels[i * 4 + 1] = g;
    pixels[i * 4 + 2] = b;
    pixels[i * 4 + 3] = 255;
  }
  function fill(A, B, C) {
    const [x, y, z] = A;
    const u = B[0] - x;
    const v = B[1] - y;
    const q = B[2] - z;
    const m = C[0] - x;
    const n = C[1] - y;
    const p = C[2] - z;
    const det = u * n - v * m;
    if (Math.abs(det) < 1e-8) return;
    const nx = (v * p - q * n) / det;
    const ny = (q * m - u * p) / det;
    const len = Math.hypot(nx, ny, 1);
    const light = Math.max(0, (-0.52 * nx - 0.74 * ny + 0.43) / len);
    const shine = 65 * Math.max(0, (0.72 * nx - 0.14 * ny + 0.68) / len) ** 14;
    const rim = 22 * (1 - 1 / len) ** 2;
    const left = Math.max(0, Math.ceil(Math.min(x, B[0], C[0])));
    const right = Math.min(w - 1, Math.floor(Math.max(x, B[0], C[0])));
    const top = Math.max(0, Math.ceil(Math.min(y, B[1], C[1])));
    const bottom = Math.min(h - 1, Math.floor(Math.max(y, B[1], C[1])));
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const alpha = ((i - x) * n - (j - y) * m) / det;
        const beta = ((j - y) * u - (i - x) * v) / det;
        if (alpha < -1e-7 || beta < -1e-7 || alpha + beta > 1.0000001) continue;
        const shade = shine + rim + 22 * (1 - j / h);
        put(
          j * w + i,
          z + alpha * q + beta * p,
          10 + light * 82 + shade,
          73 + light * 171 + shade,
          81 + light * 161 + shade,
        );
      }
  }
  const vertex = (i) => project(positions[i], positions[i + 1], positions[i + 2]);
  for (let i = 0; i < positions.length; i += 12) fill(vertex(i), vertex(i + 4), vertex(i + 8));
  const r = k * radius;
  for (const site of sites) {
    const [x, y, z] = project(...site.p, depth);
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, y + r); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + r); i++) {
        const u = (i - x) / r;
        const v = (j - y) / r;
        if (u * u + v * v > 1) continue;
        const d = Math.sqrt(1 - u * u - v * v);
        const l = Math.max(0, -0.48 * u - 0.61 * v + 0.63 * d);
        put(j * w + i, z + r * d, 137 + 180 * l, 73 + 161 * l, 16 + 114 * l + 90 * l ** 12);
      }
  }
  ctx.putImageData(image, 0, 0);
}
