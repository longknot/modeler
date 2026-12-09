import type { LineProfile, LineProfilePoint, Vec3 } from '../ir/index.js';

export function bevelRings(
  profile: LineProfile,
  length: number,
): readonly (readonly LineProfilePoint[])[] {
  const b = profile.bevel;
  if (
    !b ||
    !Number.isFinite(length) ||
    !profile.closed ||
    !profile.cap ||
    profile.contours ||
    profile.points.length < 3 ||
    length <= 2 * b.depth
  )
    throw Error('BEVEL requires a convex capped profile and sufficient depth');
  const p = profile.points;
  const count = p.length;
  if (p.some((v) => Math.abs(v.position[2]) > 1e-9)) throw Error('BEVEL requires XY points');
  let area = 0;
  for (let i = 0; i < count; i++) {
    const a = item(p, i).position;
    const c = item(p, (i + 1) % count).position;
    area += a[0] * c[1] - c[0] * a[1];
  }
  if (!Number.isFinite(area) || Math.abs(area) < 1e-12) throw Error('Degenerate bevel profile');
  const sign = Math.sign(area);
  const edges = p.map((v, i) => {
    const c = item(p, (i + 1) % count).position;
    const dx = c[0] - v.position[0];
    const dy = c[1] - v.position[1];
    const l = Math.hypot(dx, dy);
    if (!Number.isFinite(l) || l < 1e-10) throw Error('Degenerate bevel edge');
    return [(sign * dy) / l, (-sign * dx) / l] as const;
  });
  const offsets = p.map((v, i) => {
    const a = item(edges, (i + count - 1) % count);
    const c = item(edges, i);
    const denom = 1 + a[0] * c[0] + a[1] * c[1];
    const prev = item(p, (i + count - 1) % count).position;
    const next = item(p, (i + 1) % count).position;
    if (
      sign *
        ((v.position[0] - prev[0]) * (next[1] - v.position[1]) -
          (v.position[1] - prev[1]) * (next[0] - v.position[0])) <=
        1e-12 ||
      denom < 1e-10
    )
      throw Error('BEVEL requires strict convexity');
    return [(a[0] + c[0]) / denom, (a[1] + c[1]) / denom] as const;
  });
  const inset = p.map(
    (v, i) =>
      [
        v.position[0] - b.width * item(offsets, i)[0],
        v.position[1] - b.width * item(offsets, i)[1],
      ] as const,
  );
  if (inset.some((p) => !p.every(Number.isFinite))) throw Error('Non-finite bevel inset');
  for (let i = 0; i < count; i++) {
    const a = item(p, i).position;
    const e = item(edges, i);
    const j = (i + 1) % count;
    const dx = item(inset, j)[0] - item(inset, i)[0];
    const dy = item(inset, j)[1] - item(inset, i)[1];
    const ox = item(p, j).position[0] - a[0];
    const oy = item(p, j).position[1] - a[1];
    if (dx * ox + dy * oy <= 1e-12) throw Error('Collapsed bevel inset');
    for (let k = 0; k < count; k++)
      if (
        (item(inset, k)[0] - a[0]) * e[0] + (item(inset, k)[1] - a[1]) * e[1] > -b.width + 1e-8 ||
        (item(p, k).position[0] - a[0]) * e[0] + (item(p, k).position[1] - a[1]) * e[1] > 1e-8
      )
        throw Error('Invalid bevel inset');
  }
  const ring = (k: number, top: boolean) =>
    p.map((v, i) => {
      const theta = (k * Math.PI) / (2 * b.segments);
      const offset = b.width * (1 - Math.sin(theta));
      const o = item(offsets, i);
      const l = Math.hypot(...o);
      const radial = [o[0] / l, o[1] / l];
      const nr = b.segments === 1 ? b.depth : Math.sin(theta);
      const nz = (top ? 1 : -1) * (b.segments === 1 ? b.width : Math.cos(theta));
      const nl = Math.hypot(nr, nz);
      const z = top ? length - b.depth * (1 - Math.cos(theta)) : b.depth * (1 - Math.cos(theta));
      return {
        ...v,
        position: [v.position[0] - offset * o[0], v.position[1] - offset * o[1], z] as Vec3,
        normal: [(nr * (radial[0] ?? 0)) / nl, (nr * (radial[1] ?? 0)) / nl, nz / nl] as Vec3,
      };
    });
  return [
    ...Array.from({ length: b.segments + 1 }, (_, k) => ring(k, false)),
    ...Array.from({ length: b.segments + 1 }, (_, k) => ring(b.segments - k, true)),
  ];
}

function item<T>(values: readonly T[], i: number): T {
  const v = values[i];
  if (v === undefined) throw Error('Missing bevel vertex');
  return v;
}
