import { grid, sampler } from './height.mjs';
import { add, cross, dot, mul, normals, prepare, sub } from './surface.mjs';

const zero = [0, 0, 0];
const length = (v) => Math.sqrt(dot(v, v));
const mean = (rows) =>
  mul(
    rows.reduce((sum, { n, h }) => add(sum, mul(n, h)), zero),
    1 / rows.length,
  );

// Turn each independent plane equation into an orthogonal constraint.
// Staying in the span of the normals gives the shortest solution on an edge.
export function planeOffset(rows) {
  const constraints = new Map();
  let limit = 0;
  const fallback = () => ({ offset: mean(rows), fallback: true });
  for (const { n, h } of rows) {
    limit = Math.max(limit, Math.abs(h));
    const key = n.join();
    const eq = constraints.get(key) ?? { n, sum: 0, count: 0 };
    eq.sum += h;
    eq.count++;
    constraints.set(key, eq);
  }
  if (constraints.size > 3) return fallback();
  let offset = zero;
  const basis = [];
  for (const { n, sum, count } of constraints.values()) {
    let r = n;
    for (const axis of basis) r = sub(r, mul(axis, dot(r, axis)));
    const size = length(r);
    if (size < 1e-6) return fallback();
    const axis = mul(r, 1 / size);
    offset = add(offset, mul(axis, (sum / count - dot(offset, n)) / size));
    basis.push(axis);
  }
  return length(offset) > 4 * limit ? fallback() : { offset, fallback: false };
}

// Diagnostic only. Count geometric edges with anything other than two
// opposite uses. Never use this position lookup to construct connectivity.
export function unmatched(positions) {
  const vertices = new Map();
  const edges = new Map();
  const ids = new Uint32Array(positions.length / 3);
  for (let i = 0; i < ids.length; i++) {
    const k = positions.subarray(i * 3, i * 3 + 3).join();
    if (!vertices.has(k)) vertices.set(k, vertices.size);
    ids[i] = vertices.get(k);
  }
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i];
    const b = ids[i % 3 === 2 ? i - 2 : i + 1];
    const k = Math.min(a, b) * ids.length + Math.max(a, b);
    const e = edges.get(k) ?? { count: 0, balance: 0 };
    e.count++;
    e.balance += a < b ? 1 : -1;
    edges.set(k, e);
  }
  let bad = 0;
  for (const e of edges.values()) if (e.count !== 2 || e.balance !== 0) bad++;
  return bad;
}

function resolve(rows, policy, stats) {
  const q = rows[0].q;
  let common;
  if (rows.length > 1) {
    stats.joined++;
    let offset;
    if (policy === 'planes') {
      const r = planeOffset(rows);
      if (r.fallback) stats.fallbacks++;
      offset = r.offset;
    } else if (policy === 'mean') offset = mean(rows);
    else if (policy === 'pin') offset = zero;
    if (offset) common = add(q, offset).map(Math.fround);
  }
  const groups = rows.length > 1 && common ? new Map() : null;
  for (const row of rows) {
    row.p = common ?? add(q, mul(row.n, row.h)).map(Math.fround);
    if (!row.p.every(Number.isFinite)) throw Error('Invalid position');
    if (groups) {
      if (!groups.has(row.group)) groups.set(row.group, row.id);
      row.shade = groups.get(row.group);
    }
  }
  if (rows.length === 1) return;
  for (const row of rows) {
    const err = Math.abs(dot(sub(row.p, q), row.n) - row.h);
    stats.error = Math.max(stats.error, err);
    let conflict = false;
    for (const other of rows) {
      if (!common) stats.gap = Math.max(stats.gap, length(sub(row.p, other.p)));
      if (row.h !== other.h && row.n.every((x, k) => x === other.n[k])) conflict = true;
    }
    if (!conflict) stats.compatibleError = Math.max(stats.compatibleError, err);
  }
}

export class FoldError extends Error {}

export function join(charts, level, filter, policy) {
  const count = charts.reduce((sum, c) => sum + c.faces.length, 0) * 4 ** level;
  if (!Number.isInteger(level) || level < 0 || !count || count > 300000)
    throw Error('Triangle budget exceeded');
  if (!['split', 'pin', 'mean', 'planes'].includes(policy)) throw Error('Invalid policy');
  const stats = { joined: 0, fallbacks: 0, gap: 0, error: 0, compatibleError: 0 };
  const seams = new Map();
  const rows = [];
  const faces = [];
  for (const chart of charts) {
    if (!Number.isFinite(chart.amplitude) || !Number.isFinite(chart.midpoint))
      throw Error('Invalid relief');
    if (
      chart.ids.length !== chart.p.length ||
      new Set(chart.ids).size !== chart.ids.length ||
      chart.ids.some((id) => !Number.isSafeInteger(id) || id < 0)
    )
      throw Error('Invalid source IDs');
    const s = prepare(chart, level, 'linear');
    const sample = sampler(chart.image, filter);
    const start = rows.length;
    for (const i of s.faces) faces.push(start + i);
    for (let i = 0; i < s.p.length; i++) {
      const uv = s.uv[i];
      if (!uv.every((v) => Number.isFinite(Math.fround(v)))) throw Error('Invalid UV');
      const key = s.source[i];
      const id = rows.length;
      const h = chart.amplitude * (sample(...uv) - chart.midpoint);
      if (!Number.isFinite(h)) throw Error('Invalid height');
      const row = { q: s.p[i], n: s.n[i], uv, h, group: chart.group, id, shade: id };
      rows.push(row);
      if (key === undefined) resolve([row], policy, stats);
      else {
        const list = seams.get(key) ?? [];
        if (list.length && list[0].q.some((x, k) => x !== row.q[k]))
          throw Error('Conflicting source position');
        list.push(row);
        seams.set(key, list);
      }
    }
  }
  for (const list of seams.values()) resolve(list, policy, stats);

  // Independent index streams for positions, UVs and shading.
  const points = [];
  const shading = [];
  const compact = new Map();
  for (let i = 0; i < faces.length; i++) {
    const row = rows[faces[i]];
    if (i % 3 === 0) {
      const b = rows[faces[i + 1]].p;
      const c = rows[faces[i + 2]].p;
      if (!(dot(cross(sub(b, row.p), sub(c, row.p)), row.n) > 0))
        throw new FoldError('Folded or collapsed triangle');
    }
    if (!compact.has(row.shade)) {
      compact.set(row.shade, points.length);
      points.push(row.p);
    }
    shading.push(compact.get(row.shade));
  }
  const ns = normals(points, shading);
  const mesh = {
    positions: new Float32Array(count * 3),
    normals: new Float32Array(count * 3),
    uvs: new Float32Array(count * 2),
  };
  for (let i = 0; i < count; i++) {
    const row = rows[faces[i]];
    mesh.positions.set(row.p, i * 3);
    mesh.normals.set(ns[shading[i]], i * 3);
    mesh.uvs.set(row.uv, i * 2);
  }
  stats.unmatched = unmatched(mesh.positions);
  return { mesh, stats };
}

const tau = 2 * Math.PI;
const flutes = grid(
  65,
  65,
  (u, v) =>
    0.55 + 0.18 * Math.cos(4 * tau * u + 1.5 * Math.sin(tau * v)) + 0.12 * Math.cos(2 * tau * v),
);
const rings = grid(
  65,
  65,
  (u, v) => 0.25 + 0.13 * Math.cos(5 * tau * Math.hypot(u - 0.5, v - 0.5)),
);

// x varies fastest, followed by y and z. Two charts on each long face.
// Repeating the flutes across U=1/0 is continuous. The top switches maps.
export function box(amplitude) {
  const p = Array.from({ length: 12 }, (_, i) => [
    (i % 3) - 1,
    i % 6 < 3 ? -0.63 : 0.63,
    i < 6 ? -0.78 : 0.78,
  ]);
  const charts = [];
  function face(ids, n, group, image = flutes) {
    charts.push({
      ids,
      p: ids.map((i) => p[i]),
      n: ids.map(() => n),
      group,
      faces: [0, 1, 2, 0, 2, 3],
      uv: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      image,
      amplitude,
      midpoint: 0,
    });
  }
  for (let i = 0; i < 2; i++) {
    face([6 + i, 7 + i, 10 + i, 9 + i], [0, 0, 1], 0);
    face([3 + i, 4 + i, 1 + i, i], [0, 0, -1], 1);
    face([9 + i, 10 + i, 4 + i, 3 + i], [0, 1, 0], 2, i ? rings : flutes);
    face([i, 1 + i, 7 + i, 6 + i], [0, -1, 0], 3);
  }
  face([8, 2, 5, 11], [1, 0, 0], 4, rings);
  face([0, 6, 9, 3], [-1, 0, 0], 5);
  return charts;
}
