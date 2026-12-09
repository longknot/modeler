// Throwaway 2D experiment. No production imports or engine behavior changes.
const EPS = 1e-9;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const area = (p) => p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0) / 2;
export const orient = (p, sign) =>
  Math.sign(area(p)) === sign ? p.map((p) => [...p]) : [...p].reverse().map((p) => [...p]);
export function winding(p, point) {
  let w = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const side = cross(sub(b, a), sub(point, a));
    if (a[1] <= point[1] && b[1] > point[1] && side > 0) w++;
    if (a[1] > point[1] && b[1] <= point[1] && side < 0) w--;
  }
  return w;
}
export function crossings(p) {
  let count = 0;
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++) {
      if (j === i + 1 || (i === 0 && j === p.length - 1)) continue;
      const a = p[i];
      const b = p[(i + 1) % p.length];
      const c = p[j];
      const d = p[(j + 1) % p.length];
      if (
        cross(sub(b, a), sub(c, a)) * cross(sub(b, a), sub(d, a)) < -1e-18 &&
        cross(sub(d, c), sub(a, c)) * cross(sub(d, c), sub(b, c)) < -1e-18
      )
        count++;
    }
  return count;
}
function supports(p) {
  return p
    .map((a, i) => {
      const b = p[(i + 1) % p.length];
      const delta = sub(b, a);
      const l = Math.hypot(...delta);
      if (l < EPS) throw Error('Zero-length source edge');
      const t = delta.map((v) => v / l);
      const n = [t[1], -t[0]];
      return { id: i, t, n, c: dot(n, a) };
    })
    .filter((e, i, edges) => {
      const prev = edges[(i + edges.length - 1) % edges.length];
      return Math.abs(cross(e.n, prev.n)) > 1e-12 || dot(e.n, prev.n) < 0;
    });
}
function intersection(a, b, d) {
  const determinant = cross(a.n, b.n);
  if (Math.abs(determinant) < 1e-12) throw Error('Parallel surviving edges');
  return [
    ((a.c - d) * b.n[1] - a.n[1] * (b.c - d)) / determinant,
    (a.n[0] * (b.c - d) - (a.c - d) * b.n[0]) / determinant,
  ];
}
const vertices = (e, d) =>
  e.map((edge, i) => intersection(e[(i + e.length - 1) % e.length], edge, d));
function trajectories(e) {
  const a = vertices(e, 0);
  const b = vertices(e, 1);
  return a.map((p, i) => ({ p, v: sub(b[i], p) }));
}
const sample = (v, d) => [v.p[0] + d * v.v[0], v.p[1] + d * v.v[1]];
function nextContact(edges, motion, current, target) {
  let earliest = Number.POSITIVE_INFINITY;
  const localCluster = (i, k, d) => {
    const queue = [i];
    const seen = new Set(queue);
    for (let n = 0; n < queue.length; n++) {
      const a = queue[n];
      if (a === k) return true;
      for (const b of [(a + 1) % edges.length, (a + edges.length - 1) % edges.length]) {
        if (
          !seen.has(b) &&
          Math.hypot(...sub(sample(motion[a], d), sample(motion[b], d))) <= 1e-12
        ) {
          seen.add(b);
          queue.push(b);
        }
      }
    }
    return false;
  };
  for (let i = 0; i < edges.length; i++)
    for (let j = 0; j < edges.length; j++) {
      if (j === i || j === (i + edges.length - 1) % edges.length) continue;
      const e = edges[j];
      const v = motion[i];
      const slope = dot(e.n, v.v) + 1;
      const constant = dot(e.n, v.p) - e.c;
      const candidates = [];
      if (Math.abs(slope) > 1e-12) candidates.push(-constant / slope);
      else if (Math.abs(constant) < EPS) {
        // Collinear trajectories can first touch when finite endpoints coincide.
        for (const q of [motion[j], motion[(j + 1) % edges.length]])
          for (const axis of [0, 1]) {
            const delta = v.v[axis] - q.v[axis];
            if (Math.abs(delta) > 1e-12) candidates.push((q.p[axis] - v.p[axis]) / delta);
          }
      }
      for (const d of candidates) {
        if (d < current - EPS || d > target + EPS || d >= earliest) continue;
        const p = sample(v, d);
        const a = sample(motion[j], d);
        const b = sample(motion[(j + 1) % edges.length], d);
        if (dot(sub(p, a), sub(p, b)) <= EPS * EPS) {
          if (localCluster(i, j, d) || localCluster(i, (j + 1) % edges.length, d)) continue;
          earliest = Math.max(current, d);
        }
      }
    }
  return earliest;
}
export function rawOffset(points, d, limit = Number.POSITIVE_INFINITY) {
  const edges = supports(points);
  const p = vertices(edges, d);
  if (!Number.isFinite(limit) || d === 0) return p;
  return p.flatMap((v, i) => {
    const a = edges[(i + edges.length - 1) % edges.length].n;
    const b = edges[i].n;
    const sum = [a[0] + b[0], a[1] + b[1]];
    const l = Math.hypot(...sum);
    const denom = 1 + dot(a, b);
    if (l / denom <= limit) return [v];
    const u = sum.map((v) => v / l);
    const t = [-u[1], u[0]];
    const origin = intersection(edges[(i + edges.length - 1) % edges.length], edges[i], 0);
    return [a, b].map((n) => {
      const f = (1 - limit * dot(n, u)) / dot(n, t);
      const w = [limit * u[0] + f * t[0], limit * u[1] + f * t[1]];
      return [origin[0] - d * w[0], origin[1] - d * w[1]];
    });
  });
}
/** Local edge collapses only. Stops at earlier nonlocal vertex-edge contact. */
export function eventOffset(points, target) {
  if (!Number.isFinite(target) || target < 0) throw Error('Invalid offset');
  let edges = supports(points);
  let current = 0;
  const events = [];
  for (let iteration = 0; iteration <= points.length; iteration++) {
    if (edges.length < 3) return { points: [], events, status: 'empty', distance: current };
    let motion;
    try {
      motion = trajectories(edges);
    } catch {
      return { points: [], events, status: 'unsupported parallel event', distance: current };
    }
    let next = Number.POSITIVE_INFINITY;
    const times = edges.map((e, i) => {
      const a = motion[i];
      const b = motion[(i + 1) % edges.length];
      const l0 = dot(e.t, sub(b.p, a.p));
      const slope = dot(e.t, sub(b.v, a.v));
      const root = slope < -1e-12 ? -l0 / slope : Number.POSITIVE_INFINITY;
      return root >= current - EPS ? Math.max(current, root) : Number.POSITIVE_INFINITY;
    });
    for (const time of times) next = Math.min(next, time);
    const contact = nextContact(edges, motion, current, target);
    if (Number.isFinite(contact) && contact <= next + EPS)
      return {
        points: vertices(edges, contact),
        events,
        status: 'unsupported split/merge',
        distance: contact,
      };
    if (next > target + EPS) {
      const p = vertices(edges, target);
      return {
        points: p,
        edgeIds: edges.map((e) => e.id),
        vertexKeys: edges.map((e, i) => [edges[(i + edges.length - 1) % edges.length].id, e.id]),
        events,
        status: crossings(p) ? 'unsupported intersection' : 'ok',
        distance: target,
      };
    }
    const removed = edges.filter((_, i) => Math.abs(times[i] - next) < EPS).map((e) => e.id);
    events.push({
      distance: next,
      edges: removed,
      before: vertices(edges, next),
      beforeEdges: edges.map((e) => e.id),
      afterEdges: edges.filter((_, i) => Math.abs(times[i] - next) >= EPS).map((e) => e.id),
    });
    edges = edges.filter((_, i) => Math.abs(times[i] - next) >= EPS);
    current = next;
    if (edges.length < 3) return { points: [], events, status: 'empty', distance: next };
    // Recompute surviving intersections at the exact event before advancing.
    try {
      const p = vertices(edges, current + 1e-8);
      if (crossings(p))
        return { points: p, events, status: 'unsupported split/merge', distance: current };
    } catch {
      return { points: [], events, status: 'unsupported parallel event', distance: current };
    }
  }
  return { points: [], events, status: 'iteration limit', distance: current };
}
