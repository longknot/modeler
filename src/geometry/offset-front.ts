/** Local supporting-line offset events. Distances are in profile units.
 * EPS=1e-9 groups local event times only; contacts at/below EPS are not skipped.
 * A contact is local only through a chain of zero edges (length <=1e-12).
 */
export type Point2 = readonly [number, number];
export interface SupportEdge {
  readonly id: number;
  readonly t: Point2;
  readonly n: Point2;
  readonly c: number;
}
interface Motion {
  readonly p: Point2;
  readonly v: Point2;
}
export interface OffsetStage {
  readonly start: number;
  readonly end: number;
  readonly edges: readonly SupportEdge[];
}
export interface OffsetFront {
  readonly stages: readonly OffsetStage[];
  readonly events: readonly number[];
  readonly terminal?: number;
  readonly critical: ReadonlyMap<number, ReadonlyMap<string, Point2>>;
}
const EPS = 1e-9;
const dot = (a: Point2, b: Point2) => a[0] * b[0] + a[1] * b[1];
const sub = (a: Point2, b: Point2): Point2 => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Point2, b: Point2) => a[0] * b[1] - a[1] * b[0];
export function frontItem<T>(a: readonly T[], i: number): T {
  const value = a[i];
  if (value === undefined) throw Error('Missing offset front element');
  return value;
}
function supports(points: readonly Point2[]): SupportEdge[] {
  if (points.length < 3 || points.length > 512) throw Error('Unsupported offset front size');
  return points
    .map((a, i): SupportEdge => {
      const delta = sub(frontItem(points, (i + 1) % points.length), a);
      const l = Math.hypot(...delta);
      if (l < 1e-12 || !Number.isFinite(l)) throw Error('Zero-length source edge');
      const t: Point2 = [delta[0] / l, delta[1] / l];
      const n: Point2 = [t[1], -t[0]];
      return { id: i, t, n, c: dot(n, a) };
    })
    .filter((e, i, edges) => {
      const prev = frontItem(edges, (i + edges.length - 1) % edges.length);
      return Math.abs(cross(e.n, prev.n)) > 1e-12 || dot(e.n, prev.n) < 0;
    });
}
function intersection(a: SupportEdge, b: SupportEdge, d: number): Point2 {
  const det = cross(a.n, b.n);
  if (Math.abs(det) < 1e-12) throw Error('Parallel surviving edges');
  const p: Point2 = [
    ((a.c - d) * b.n[1] - a.n[1] * (b.c - d)) / det,
    (a.n[0] * (b.c - d) - (a.c - d) * b.n[0]) / det,
  ];
  if (!p.every(Number.isFinite)) throw Error('Nonfinite offset intersection');
  return p;
}
export const frontVertices = (edges: readonly SupportEdge[], d: number): Point2[] =>
  edges.map((e, i) => intersection(frontItem(edges, (i + edges.length - 1) % edges.length), e, d));
function trajectories(edges: readonly SupportEdge[]): Motion[] {
  const zero = frontVertices(edges, 0);
  const one = frontVertices(edges, 1);
  return zero.map((p, i) => ({ p, v: sub(frontItem(one, i), p) }));
}
const sample = (a: Motion, d: number): Point2 => [a.p[0] + d * a.v[0], a.p[1] + d * a.v[1]];
function nextContact(
  edges: readonly SupportEdge[],
  motion: readonly Motion[],
  current: number,
  target: number,
): number {
  let earliest = Number.POSITIVE_INFINITY;
  const position = (i: number, d: number) => sample(frontItem(motion, i), d);
  const localCluster = (i: number, k: number, d: number): boolean => {
    const queue = [i];
    const seen = new Set(queue);
    for (let n = 0; n < queue.length; n++) {
      const a = frontItem(queue, n);
      if (a === k) return true;
      for (const b of [(a + 1) % edges.length, (a + edges.length - 1) % edges.length])
        if (!seen.has(b) && Math.hypot(...sub(position(a, d), position(b, d))) <= 1e-12) {
          seen.add(b);
          queue.push(b);
        }
    }
    return false;
  };
  for (let i = 0; i < edges.length; i++)
    for (let j = 0; j < edges.length; j++) {
      if (j === i || j === (i + edges.length - 1) % edges.length) continue;
      const e = frontItem(edges, j);
      const v = frontItem(motion, i);
      const slope = dot(e.n, v.v) + 1;
      const constant = dot(e.n, v.p) - e.c;
      const candidates: number[] = [];
      if (Math.abs(slope) > 1e-12) candidates.push(-constant / slope);
      else if (Math.abs(constant) < EPS) {
        for (const q of [frontItem(motion, j), frontItem(motion, (j + 1) % edges.length)])
          for (const axis of [0, 1] as const) {
            const delta = v.v[axis] - q.v[axis];
            if (Math.abs(delta) > 1e-12) candidates.push((q.p[axis] - v.p[axis]) / delta);
          }
      }
      for (const d of candidates) {
        if (!Number.isFinite(d) || d < current - EPS || d > target + EPS || d >= earliest) continue;
        const p = sample(v, d);
        const a = position(j, d);
        const b = position((j + 1) % edges.length, d);
        if (dot(sub(p, a), sub(p, b)) <= EPS * EPS) {
          if (localCluster(i, j, d) || localCluster(i, (j + 1) % edges.length, d)) continue;
          earliest = Math.max(current, d);
        }
      }
    }
  return earliest;
}
const vertexKey = (edges: readonly SupportEdge[], i: number): string =>
  `${frontItem(edges, (i + edges.length - 1) % edges.length).id}:${frontItem(edges, i).id}`;
/** Reuse exact event positions across both incident edge sets. */
export function sampleOffsetFront(
  front: OffsetFront,
  edges: readonly SupportEdge[],
  d: number,
): Point2[] {
  const canonical = front.critical.get(d);
  return frontVertices(edges, d).map((p, i) => canonical?.get(vertexKey(edges, i)) ?? p);
}
function canonicalEvent(
  before: readonly SupportEdge[],
  after: readonly SupportEdge[],
  distance: number,
  terminal: boolean,
): ReadonlyMap<string, Point2> {
  const points = frontVertices(before, distance);
  const parents = before.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (frontItem(parents, r) !== r) r = frontItem(parents, r);
    return r;
  };
  const surviving = new Set(after.map((e) => e.id));
  for (let i = 0; i < before.length; i++)
    if (terminal || !surviving.has(frontItem(before, i).id)) {
      const a = root(i);
      const b = root((i + 1) % before.length);
      parents[Math.max(a, b)] = Math.min(a, b);
    }
  const positions = new Map<string, Point2>();
  for (let i = 0; i < before.length; i++) {
    const p = frontItem(points, root(i));
    if (Math.hypot(...sub(frontItem(points, i), p)) > 1e-8)
      throw Error('Ambiguous grouped offset collapse');
    positions.set(vertexKey(before, i), p);
  }
  for (let i = 0; i < after.length; i++) {
    const oldIndex = before.findIndex((e) => e.id === frontItem(after, i).id);
    positions.set(vertexKey(after, i), frontItem(points, root(oldIndex)));
  }
  return positions;
}
/** Plans local collapses; refuses split/merge and nonpoint terminal fronts. */
export function planOffsetFront(points: readonly Point2[], target: number): OffsetFront {
  if (!Number.isFinite(target) || target <= 0) throw Error('Invalid offset');
  let edges = supports(points);
  let current = 0;
  const stages: OffsetStage[] = [];
  const events: number[] = [];
  const critical = new Map<number, ReadonlyMap<string, Point2>>();
  for (let iteration = 0; iteration <= points.length; iteration++) {
    const motion = trajectories(edges);
    const times = edges.map((e, i) => {
      const a = frontItem(motion, i);
      const b = frontItem(motion, (i + 1) % edges.length);
      const l0 = dot(e.t, sub(b.p, a.p));
      const slope = dot(e.t, sub(b.v, a.v));
      if (l0 + current * slope < -EPS) throw Error('Reversed offset edge');
      const root = slope < -1e-12 ? -l0 / slope : Number.POSITIVE_INFINITY;
      return root >= current - EPS ? Math.max(current, root) : Number.POSITIVE_INFINITY;
    });
    const next = Math.min(...times);
    const contact = nextContact(edges, motion, current, target);
    if (Number.isFinite(contact) && contact <= next + EPS)
      throw Error('Unsupported offset split/merge');
    if (next > target) {
      stages.push({ start: current, end: target, edges });
      return { stages, events, critical };
    }
    stages.push({ start: current, end: next, edges });
    events.push(next);
    const before = frontVertices(edges, next);
    const previous = edges;
    edges = edges.filter((_, i) => Math.abs(frontItem(times, i) - next) >= EPS);
    if (edges.length > 0 && edges.length < 3)
      throw Error('Unsupported nonpoint offset termination');
    if (critical.has(next)) throw Error('Ambiguous cascading offset event');
    critical.set(next, canonicalEvent(previous, edges, next, edges.length < 3));
    current = next;
    if (edges.length < 3) {
      const origin = frontItem(before, 0);
      if (before.some((p) => Math.hypot(...sub(p, origin)) > 1e-8))
        throw Error('Unsupported nonpoint offset termination');
      return { stages, events, critical, terminal: next };
    }
  }
  throw Error('Offset iteration limit');
}
