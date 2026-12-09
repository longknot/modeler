import type { LineProfile, LineProfileContour, LineProfilePoint } from '../ir/index.js';
import { validateMovingContours } from './compound-bevel.js';
import { compoundProfile } from './compound-profile.js';
import {
  type OffsetFront,
  type Point2,
  type SupportEdge,
  frontItem,
  planOffsetFront,
  sampleOffsetFront,
} from './offset-front.js';

/** An interval uses one support-edge set at both endpoints, including its
 * zero-length edges at a collapse. The next interval uses surviving edges.
 */
export function edgeCollapseBevel(profile: LineProfile, length: number) {
  const b = profile.bevel;
  if (
    !b ||
    !b.edgecollapse ||
    b.permissive ||
    b.miterlimit !== undefined ||
    !profile.cap ||
    !Number.isFinite(length) ||
    length <= 2 * b.depth
  )
    throw Error('Invalid edge-collapse bevel');
  if (!profile.contours && !profile.closed) throw Error('BEVEL requires closed contours');
  const source = profile.contours ?? [{ closed: true, points: profile.points }];
  if (
    source.reduce((n, c) => n + c.points.length, 0) > 2048 ||
    source.some((c) => c.points.length > 512)
  )
    throw Error('Offset resource limit');
  const classified = compoundProfile(source);
  if (!classified.contours.length) throw Error('Empty offset material');
  const fronts = classified.contours.map((c) => {
    const first = frontItem(c.points, 0);
    if (
      c.points.some(
        (p) =>
          p.color.some((v, i) => v !== first.color[i]) ||
          p.weight.some((v, i) => v !== first.weight[i]),
      )
    )
      throw Error('Offset requires uniform contour attributes');
    return planOffsetFront(
      c.points.map((p) => [p.position[0], p.position[1]]),
      b.width,
    );
  });
  const ordinary = Array.from(
    { length: b.segments + 1 },
    (_, k) => b.width * (1 - Math.sin((k * Math.PI) / (2 * b.segments))),
  );
  // Deduplicate exact values only: tiny intervals can contain real contacts.
  const cuts = [...new Set([0, b.width, ...ordinary, ...fronts.flatMap((f) => f.events)])].sort(
    (a, c) => a - c,
  );
  const patches: (readonly (readonly LineProfilePoint[])[])[] = [];
  const active = (f: OffsetFront, d: number): readonly SupportEdge[] | undefined => {
    if (f.terminal !== undefined && d >= f.terminal) return undefined;
    for (let i = f.stages.length - 1; i >= 0; i--) {
      const stage = frontItem(f.stages, i);
      if (d >= stage.start && d <= stage.end) return stage.edges;
    }
    return undefined;
  };
  const ring = (
    edges: readonly SupportEdge[],
    d: number,
    ci: number,
    top: boolean,
    wallZ?: number,
  ): LineProfilePoint[] => {
    const theta = Math.asin(Math.max(0, Math.min(1, 1 - d / b.width)));
    const bottom = b.segments === 1 ? b.depth * (1 - d / b.width) : b.depth * (1 - Math.cos(theta));
    const z = wallZ ?? (top ? length - bottom : bottom);
    const nr = wallZ !== undefined ? 1 : b.segments === 1 ? b.depth : Math.sin(theta);
    const nz =
      wallZ !== undefined ? 0 : (top ? 1 : -1) * (b.segments === 1 ? b.width : Math.cos(theta));
    const normalSize = Math.hypot(nr, nz);
    const attrs = frontItem(frontItem(classified.contours, ci).points, 0);
    return sampleOffsetFront(frontItem(fronts, ci), edges, d).map((p, i) => {
      const a = frontItem(edges, (i + edges.length - 1) % edges.length).n;
      const c = frontItem(edges, i).n;
      const x = a[0] + c[0];
      const y = a[1] + c[1];
      const size = Math.hypot(x, y);
      if (size < 1e-12) throw Error('Reversing offset normal');
      return {
        ...attrs,
        position: [p[0], p[1], z],
        normal: [(nr * x) / size / normalSize, (nr * y) / size / normalSize, nz / normalSize],
      };
    });
  };
  for (let k = 0; k < cuts.length - 1; k++) {
    const lo = frontItem(cuts, k);
    const hi = frontItem(cuts, k + 1);
    const start: Point2[][] = [];
    const end: Point2[][] = [];
    for (const [ci, f] of fronts.entries()) {
      const edges = active(f, (lo + hi) / 2);
      if (!edges) continue;
      start.push(sampleOffsetFront(f, edges, lo));
      end.push(sampleOffsetFront(f, edges, hi));
      patches.push([ring(edges, hi, ci, false), ring(edges, lo, ci, false)]);
      patches.push([ring(edges, lo, ci, true), ring(edges, hi, ci, true)]);
    }
    validateMovingContours(start, end, true);
  }
  const inset: LineProfileContour[] = [];
  for (const [ci, f] of fronts.entries()) {
    const edges = active(f, 0);
    if (!edges) throw Error('Empty original offset front');
    patches.push([ring(edges, 0, ci, false, b.depth), ring(edges, 0, ci, true, length - b.depth)]);
    const last = active(f, b.width);
    if (last) inset.push({ closed: true, points: ring(last, b.width, ci, false) });
  }
  const caps = inset.length ? compoundProfile(inset) : { contours: [], points: [], triangles: [] };
  return { patches, caps, fronts };
}
