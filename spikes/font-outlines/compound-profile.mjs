import { buildGeometry } from '../../src/geometry/index.ts';
import { multiply, normalizeQuat, rotateVector } from '../../src/math/quaternions.ts';
import { triangulate } from './geometry.mjs';

const add = (a, b) => a.map((v, i) => v + b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const unit = (v) => {
  const n = Math.hypot(...v);
  if (n < 1e-10) throw Error('Degenerate direction');
  return v.map((x) => x / n);
};
const built = (stream) => {
  const g = buildGeometry(stream);
  if (!g.ok) throw Error(JSON.stringify(g.diagnostics));
  return g.buffers;
};
export function fromLineProfile(profile) {
  return {
    legacy: profile,
    contours: [{ points: profile.points, closed: profile.closed }],
    cap: profile.cap,
  };
}
export function fromFontContours(contours) {
  const prepared = triangulate(contours);
  return {
    cap: true,
    contours: prepared.boundaries.map((r) => ({
      closed: true,
      points: r.map((p, i) => {
        const prev = r[(i + r.length - 1) % r.length];
        const next = r[(i + 1) % r.length];
        const a = unit([p[1] - prev[1], prev[0] - p[0], 0]);
        const b = unit([next[1] - p[1], p[0] - next[0], 0]);
        let n = add(a, b);
        if (Math.hypot(...n) < 1e-8) n = a;
        return { position: [...p, 0], normal: unit(n), color: [0, 0, 0, 0], weight: [0, 0, 0, 0] };
      }),
    })),
  };
}
function combine(chunks) {
  const positions = [];
  const normals = [];
  const colors = [];
  const weights = [];
  const bones = [];
  const ids = [];
  const materials = [];
  const map = new Map();
  let explicit = false;
  for (const g of chunks) {
    for (const [target, source] of [
      [positions, g.positions],
      [normals, g.normals],
      [colors, g.colors],
      [weights, g.weights],
      [bones, g.bones],
    ])
      for (const value of source) target.push(value);
    const remap = (g.materials ?? []).map((m) => {
      explicit = true;
      const key = JSON.stringify(m);
      if (!map.has(key)) {
        map.set(key, materials.length);
        materials.push(m);
      }
      return map.get(key);
    });
    for (let t = 0; t < g.positions.length / 12; t++) {
      const id = g.materialIds?.[t] ?? 0xffffffff;
      ids.push(id === 0xffffffff ? id : remap[id]);
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    colors: Float32Array.from(colors),
    weights: Float32Array.from(weights),
    bones: Uint16Array.from(bones),
    ...(explicit ? { materials, materialIds: Uint32Array.from(ids) } : {}),
  };
}
export function sweepCompound(shape, frames) {
  if (frames.length < 2 || frames.length > 64) throw Error('Sweep needs2..64 frames');
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (
      !(Number.isFinite(f.scale) && f.scale > 0) ||
      !f.position.every(Number.isFinite) ||
      !normalizeQuat(f.orientation, 1e-10)
    )
      throw Error('Invalid sweep frame');
    if (i && Math.hypot(...f.position.map((x, k) => x - frames[i - 1].position[k])) < 1e-8)
      throw Error('Repeated sweep station');
  }
  if (shape.legacy) {
    if (shape.legacy.points.length * ((frames.length - 1) * 2 + 2) > 200000)
      throw Error('Triangle limit200000');
    const commands = frames
      .slice(1)
      .map((to, i) => ({ kind: 'segment', command: 'LINETO', from: frames[i], to, path: 0 }));
    const geometry = built({ irVersion: 1, commands, lineProfile: shape.legacy });
    return { geometry, contours: 1, frames: frames.length, legacy: true };
  }
  if (shape.cap && shape.contours.some((r) => !r.closed))
    throw Error('Caps require closed contours');
  let cap = null;
  let contours = shape.contours;
  if (contours.every((r) => r.closed) && contours.length) {
    const byPoint = new Map();
    for (const r of contours)
      for (const p of r.points) {
        if (p.position.length !== 3 || Math.abs(p.position[2]) > 1e-8)
          throw Error('Compound profile requires XY plane');
        byPoint.set(JSON.stringify(p.position.slice(0, 2)), p);
      }
    cap = triangulate(contours.map((r) => r.points.map((p) => p.position.slice(0, 2))));
    contours = cap.boundaries.map((r) => ({
      closed: true,
      points: r.map((p) => byPoint.get(JSON.stringify(p))),
    }));
  }
  if (
    contours.reduce(
      (sum, r) => sum + (r.closed ? r.points.length : Math.max(0, r.points.length - 1)),
      0,
    ) *
      (frames.length - 1) *
      2 +
      (shape.cap ? (cap?.triangles.length ?? 0) * 2 : 0) >
    200000
  )
    throw Error('Triangle limit200000');
  const commands = frames
    .slice(1)
    .map((to, i) => ({ kind: 'segment', command: 'LINETO', from: frames[i], to, path: 0 }));
  const chunks = [];
  for (const r of contours)
    chunks.push(built({ irVersion: 1, commands, lineProfile: { ...r, cap: false } }));
  const sideTriangles = chunks.reduce((s, g) => s + g.positions.length / 12, 0);
  let capTriangles = 0;
  if (shape.cap && cap) {
    const byPoint = new Map(
      contours.flatMap((r) => r.points.map((p) => [JSON.stringify(p.position.slice(0, 2)), p])),
    );
    for (const at of [0, frames.length - 1]) {
      const f = frames[at];
      const q = normalizeQuat(f.orientation);
      const direction =
        at === 0
          ? frames[1].position.map((v, k) => v - f.position[k])
          : f.position.map((v, k) => v - frames[at - 1].position[k]);
      const z = rotateVector(q, [0, 0, 1]);
      const projection = dot(z, unit(direction));
      if (Math.abs(projection) < 1e-6) throw Error('End cap tangent to path');
      const sign = (projection < 0 ? -1 : 1) * (at === 0 ? -1 : 1);
      const orientation = sign < 0 ? multiply(q, [1, 0, 0, 0]) : q;
      const vertices = [];
      for (const triangle of cap.triangles) {
        const order = sign < 0 ? [...triangle].reverse() : triangle;
        for (const xy of order) {
          const p = byPoint.get(JSON.stringify(xy));
          const position = add(
            f.position,
            rotateVector(
              q,
              p.position.map((x) => x * f.scale),
            ),
          );
          vertices.push({
            kind: 'vertex',
            frame: {
              ...f,
              position,
              orientation,
              scale: 1,
              color: add(f.color, p.color),
              weight: add(f.weight, p.weight),
            },
          });
        }
      }
      chunks.push(built({ irVersion: 1, commands: vertices }));
      capTriangles += vertices.length / 3;
    }
  }
  const geometry = combine(chunks);
  if (geometry.positions.length / 12 > 200000) throw Error('Triangle limit200000');
  return {
    geometry,
    sideTriangles,
    capTriangles,
    contours: contours.length,
    holes: cap?.holes ?? 0,
    filledArea: cap?.filledArea ?? 0,
    frames: frames.length,
  };
}
export function sweepFrames(mode, length) {
  if (!(length > 0 && length <= 3)) throw Error('Sweep length must be positive and <=3em');
  const count = mode === 'straight' ? 2 : 9;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const bend = mode === 'bend' ? t * 0.6 : 0;
    const twist = mode === 'twist' ? t * 1.1 : 0;
    const orientation = multiply(
      [0, Math.sin(bend / 2), 0, Math.cos(bend / 2)],
      [0, 0, Math.sin(twist / 2), Math.cos(twist / 2)],
    );
    return {
      position:
        mode === 'bend'
          ? [(length / 0.6) * (1 - Math.cos(bend)), 0, (length / 0.6) * Math.sin(bend)]
          : [0, 0, length * (t - 0.5)],
      orientation,
      scale: mode === 'taper' ? 1 - 0.55 * t : 1,
      color: [0.2, 0.6, 0.95, 0],
      weight: [0, 0, 0, 0],
      bone: 0,
    };
  });
}
export function renderVertices(g) {
  const out = new Float32Array(g.bones.length * 6);
  for (let i = 0; i < g.bones.length; i++) {
    out.set(g.positions.subarray(i * 4, i * 4 + 3), i * 6);
    out.set(g.normals.subarray(i * 3, i * 3 + 3), i * 6 + 3);
  }
  return out;
}
