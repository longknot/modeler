import { RenderError } from './types.js';

export function inverse(m: Float32Array): Float32Array {
  const rows = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => (c < 4 ? (m[c * 4 + r] ?? 0) : +(c - 4 === r))),
  );
  for (let c = 0; c < 4; c++) {
    let pivot = c;
    for (let r = c + 1; r < 4; r++)
      if (Math.abs(rows[r]?.[c] ?? 0) > Math.abs(rows[pivot]?.[c] ?? 0)) pivot = r;
    const row = rows[pivot];
    if (!row || Math.abs(row[c] ?? 0) < 1e-30)
      throw new RenderError('RND-E008', 'Projection must be invertible');
    [rows[c], rows[pivot]] = [row, rows[c] as number[]];
    const d = row[c] as number;
    for (let j = 0; j < 8; j++) row[j] = (row[j] as number) / d;
    for (let r = 0; r < 4; r++)
      if (r !== c) {
        const other = rows[r] as number[];
        const f = other[c] as number;
        for (let j = 0; j < 8; j++) other[j] = (other[j] as number) - f * (row[j] as number);
      }
  }
  const components = Array.from(
    { length: 16 },
    (_, i) => rows[i % 4]?.[4 + Math.floor(i / 4)] ?? 0,
  );
  const magnitude = Math.max(...components.map(Math.abs));
  const out = Float32Array.from(components.map((v) => v / magnitude));
  for (const z of [-1, 1]) {
    let sign = 0;
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        const w = (out[3] ?? 0) * x + (out[7] ?? 0) * y + (out[11] ?? 0) * z + (out[15] ?? 0);
        if (!Number.isFinite(w) || Math.abs(w) < 1e-12 || (sign && Math.sign(w) !== sign))
          throw new RenderError('RND-E008', 'Projection crosses infinity');
        sign = Math.sign(w);
        for (let a = 0; a < 3; a++) {
          const p =
            ((out[a] ?? 0) * x +
              (out[4 + a] ?? 0) * y +
              (out[8 + a] ?? 0) * z +
              (out[12 + a] ?? 0)) /
            w;
          if (!Number.isFinite(p) || Math.abs(p) > 1e6)
            throw new RenderError('RND-E008', 'Projection coordinate limit exceeded');
        }
      }
  }
  if (!out.every(Number.isFinite))
    throw new RenderError('RND-E008', 'Projection inverse overflows');
  return out;
}
