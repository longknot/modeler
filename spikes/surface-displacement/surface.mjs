import { sampler } from './height.mjs';
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(v) {
  const len = Math.sqrt(dot(v, v));
  if (!(len > 0 && Number.isFinite(len))) throw Error('Degenerate normal');
  return mul(v, 1 / len);
}
export { add, sub, mul, dot, cross };
export function normals(p, faces) {
  const out = p.map(() => [0, 0, 0]);
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i];
    const b = faces[i + 1];
    const c = faces[i + 2];
    const n = cross(sub(p[b], p[a]), sub(p[c], p[a]));
    if (!dot(n, n)) throw Error('Collapsed triangle');
    for (const id of [a, b, c]) out[id] = add(out[id], n);
  }
  return out.map(unit);
}

// Cubic point-normal triangle. Project Bézier edge controls into the tangent
// plane of each endpoint. Evaluate on the original patch at every level.
function patch(p, n) {
  const controls = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      if (i !== j) {
        const d = sub(p[j], p[i]);
        controls.push(add(p[i], mul(sub(d, mul(n[i], dot(d, n[i]))), 1 / 3)));
      }
  const center = sub(mul(controls.reduce(add), 0.25), mul(p.reduce(add), 1 / 6));
  return (a, b, c) => {
    const weights = [
      a ** 3,
      b ** 3,
      c ** 3,
      3 * a * a * b,
      3 * a * a * c,
      3 * b * b * a,
      3 * b * b * c,
      3 * c * c * a,
      3 * c * c * b,
      6 * a * b * c,
    ];
    const points = [...p, ...controls, center];
    return points.reduce((q, v, k) => add(q, mul(v, weights[k])), [0, 0, 0]);
  };
}
const mix3 = ([a, b, c], x, y, z) => add(add(mul(a, x), mul(b, y)), mul(c, z));
const spherical = ([x, y, z]) => [
  0.5 + Math.atan2(x, z) / (2 * Math.PI),
  0.5 + Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI,
];
function unwrap(uv, chart) {
  if (!chart) return uv;
  const [a, b, c] = uv;
  if (
    Math.max(a[0], b[0], c[0]) - Math.min(a[0], b[0], c[0]) <= 0.5 &&
    (chart !== 'sphere' || (Math.min(a[1], b[1], c[1]) > 0 && Math.max(a[1], b[1], c[1]) < 1))
  )
    return uv;
  const pole = ([, v]) => chart === 'sphere' && (v === 0 || v === 1);
  const us = uv.filter((q) => !pole(q)).map((q) => q[0]);
  const split = Math.max(...us) - Math.min(...us) > 0.5;
  const shift = (x) => (split && x < 0.5 ? x + 1 : x);
  const mid = us.reduce((a, x) => a + shift(x), 0) / us.length;
  return uv.map((q) => [pole(q) ? mid : shift(q[0]), q[1]]);
}
export function prepare(base, level, mode) {
  const steps = 2 ** level;
  if (!Number.isInteger(level) || level < 0 || base.faces.length * steps * steps > 300000)
    throw Error('Triangle budget exceeded');
  if (!['linear', 'pn', 'sphere'].includes(mode) || (mode === 'sphere' && base.chart !== 'sphere'))
    throw Error('Invalid reconstruction');
  const p = [];
  const n = [];
  const uv = [];
  const faces = [];
  const source = base.ids ? [] : undefined;
  const corners = new Map();
  const edges = new Map();
  for (let k = 0; k < base.faces.length; k += 3) {
    const ids = base.faces.slice(k, k + 3);
    const points = ids.map((i) => base.p[i]);
    const norm = ids.map((i) => base.n[i]);
    const tex = unwrap(
      ids.map((i) => base.uv[i]),
      base.chart,
    );
    const pn = mode === 'pn' ? patch(points, norm) : null;
    function vertex(i, j) {
      const bary = [steps - i - j, i, j];
      const corner = bary.indexOf(steps);
      const zero = bary.indexOf(0);
      let cache;
      let key;
      if (corner !== -1) {
        cache = corners;
        key = ids[corner];
      } else if (zero !== -1) {
        const l = (zero + 1) % 3;
        const r = (zero + 2) % 3;
        const a = ids[l];
        const b = ids[r];
        cache = edges;
        key = (Math.min(a, b) * base.p.length + Math.max(a, b)) * steps + bary[a < b ? r : l];
      }
      if (cache?.has(key)) return cache.get(key);
      const [x, y, z] = bary.map((t) => t / steps);
      let q = pn ? pn(x, y, z) : mix3(points, x, y, z);
      if (mode === 'sphere') q = unit(q);
      const direction = base.chart === 'sphere' ? unit(q) : unit(mix3(norm, x, y, z));
      const index = p.length;
      p.push(q);
      n.push(direction);
      uv.push(
        base.chart === 'sphere'
          ? spherical(direction)
          : [0, 1].map((a) => x * tex[0][a] + y * tex[1][a] + z * tex[2][a]),
      );
      // Optional source topology lives independently of the local UV indices.
      if (source && corner !== -1) source[index] = base.ids[ids[corner]];
      else if (source && zero !== -1) {
        const l = (zero + 1) % 3;
        const r = (zero + 2) % 3;
        const a = base.ids[ids[l]];
        const b = base.ids[ids[r]];
        source[index] = `${Math.min(a, b)}:${Math.max(a, b)}:${bary[a < b ? r : l]}`;
      }
      cache?.set(key, index);
      return index;
    }
    // Rows of a triangular lattice. Cache only the entries on original edges.
    let prev = [];
    for (let i = 0; i <= steps; i++) {
      const row = [];
      for (let j = 0; j <= steps - i; j++) {
        row.push(vertex(i, j));
        if (i) {
          faces.push(prev[j], row[j], prev[j + 1]);
          if (j) faces.push(prev[j], row[j - 1], row[j]);
        }
      }
      prev = row;
    }
  }
  return { p, n, faces, uv, chart: base.chart, source };
}

export function build(surface, image, material) {
  const { amplitude, midpoint, interpolation } = material;
  if (!Number.isFinite(amplitude) || !Number.isFinite(midpoint)) throw Error('Invalid relief');
  const { faces, uv, chart } = surface;
  const sample = sampler(image, interpolation, chart);
  const t0 = performance.now();
  const min = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const max = min.map((x) => -x);
  const p = surface.p.map((q, i) => {
    const distance = amplitude * (sample(...uv[i]) - midpoint);
    if (chart === 'sphere' && Math.sqrt(dot(q, q)) + distance <= 1e-10)
      throw Error('Nonpositive radius');
    const v = add(q, mul(surface.n[i], distance)).map(Math.fround);
    for (let a = 0; a < 3; a++) {
      if (!Number.isFinite(v[a])) throw Error('Invalid displaced position');
      min[a] = Math.min(min[a], v[a]);
      max[a] = Math.max(max[a], v[a]);
    }
    return v;
  });
  const t1 = performance.now();
  const n = normals(p, faces);
  const t2 = performance.now();
  const positions = new Float32Array(faces.length * 3);
  const mesh = {
    positions,
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(faces.length * 2),
  };
  const tri = [];
  for (let i = 0; i < faces.length; i += 3) {
    for (let j = 0; j < 3; j++) tri[j] = uv[faces[i + j]];
    const tex = unwrap(tri, chart);
    for (let j = 0; j < 3; j++) {
      const id = faces[i + j];
      for (let d = 0; d < 3; d++) {
        positions[3 * (i + j) + d] = p[id][d];
        mesh.normals[3 * (i + j) + d] = n[id][d];
      }
      mesh.uvs[2 * (i + j)] = tex[j][0];
      mesh.uvs[2 * (i + j) + 1] = tex[j][1];
    }
  }
  return {
    mesh,
    bounds: { min, max },
    times: { displace: t1 - t0, normals: t2 - t1, expand: performance.now() - t2 },
  };
}

// Single-entry host cache. Inputs are immutable by convention.
export function cache() {
  let prepared;
  let output;
  return (base, resources, m, mode) => {
    const image = resources.get(m.displacement);
    if (!image) throw Error(`Missing height map: ${m.displacement}`);
    const { subdivision, amplitude, midpoint, interpolation } = m;
    if (
      !prepared ||
      prepared.base !== base ||
      prepared.mode !== mode ||
      prepared.subdivision !== subdivision
    ) {
      const surface = prepare(base, subdivision, mode);
      prepared = { base, mode, subdivision, surface };
      output = null;
    }
    if (
      !output ||
      output.image !== image ||
      output.amplitude !== amplitude ||
      output.midpoint !== midpoint ||
      output.interpolation !== interpolation
    ) {
      const result = build(prepared.surface, image, m);
      output = { image, amplitude, midpoint, interpolation, result };
    }
    return output.result;
  };
}
