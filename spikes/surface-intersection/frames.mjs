import { axisAngle, multiply, rotateVector, slerpQuat } from '../../src/math/quaternions.ts';
import { add, clamp, cross, distance, dot, mix, mul, norm, rad, sub, unit } from './vectors.mjs';

function rotate(v, k, t) {
  return add(
    add(mul(v, Math.cos(t)), mul(cross(k, v), Math.sin(t))),
    mul(k, dot(k, v) * (1 - Math.cos(t))),
  );
}
function angle(a, b, z) {
  return Math.atan2(dot(cross(a, b), z), clamp(dot(a, b), -1, 1));
}
function project(v, z) {
  return sub(v, mul(z, dot(v, z)));
}
function transport(a, z) {
  const k = cross(a.z, z);
  const c = dot(a.z, z);
  if (c < -0.999999) throw Error('Near reversal. Increase the samples or separate the surfaces.');
  return unit(project(add(a.y, add(cross(k, a.y), mul(cross(k, cross(k, a.y)), 1 / (1 + c)))), z));
}
export function local(v, f) {
  return [dot(v, f.x), dot(v, f.y), dot(v, f.z)];
}
function frame(p, z, up) {
  const x = unit(cross(up, z));
  return { p, x, y: cross(z, x), z };
}
// Sample by polyline length. Keep one extra endpoint internally on closed
// paths so steering, playback and seam error all use the same last interval.
export function sample(curve, steps, mode) {
  const path = [...curve.points];
  const { closed, length } = curve;
  if (closed) path.push(path[0]);
  const sites = [];
  let offset = 0;
  let i = 0;
  for (let j = 0; j <= steps; j++) {
    const d = (length * j) / steps;
    while (i + 2 < path.length && offset + distance(path[i].p, path[i + 1].p) <= d) {
      offset += distance(path[i].p, path[i + 1].p);
      i++;
    }
    const a = path[i];
    const b = path[i + 1];
    const t = clamp((d - offset) / distance(a.p, b.p), 0, 1);
    sites.push({ p: mix(a.p, b.p, t), a: unit(mix(a.a, b.a, t)), b: unit(mix(a.b, b.b, t)) });
  }
  const frames = [];
  let fallback = 0;
  for (let j = 0; j < sites.length; j++) {
    const p = sites[j];
    const before = sites[j - 1] ?? (closed ? sites[steps - 1] : p);
    const after = sites[j + 1] ?? (closed ? sites[1] : p);
    const z = unit(sub(after.p, before.p));
    if (norm(z) < 0.99) throw Error('Tangent is undefined. Move the surfaces slightly.');
    let y = project(mode === 'bisector' ? add(p.a, p.b) : p.a, z);
    if (mode === 'transport' && j) y = transport(frames[j - 1], z);
    if (norm(y) < 1e-5) {
      fallback++;
      y = j ? transport(frames[j - 1], z) : project(p.a, z);
      if (norm(y) < 1e-5) y = project(Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z);
    }
    frames.push(frame(p.p, z, y));
  }
  let correction = 0;
  if (closed) {
    const first = frames[0];
    const last = frames.at(-1);
    if (mode === 'transport') {
      correction = angle(last.y, first.y, first.z);
      // Spread the residual twist evenly instead of snapping at the seam.
      for (let j = 1; j <= steps; j++) {
        const f = frames[j];
        frames[j] = frame(f.p, f.z, rotate(f.y, f.z, (correction * j) / steps));
      }
    }
    frames[steps] = first;
  }
  const roll = frames.slice(1).map((b, j) => angle(transport(frames[j], b.z), b.y, b.z) / rad);
  return { frames, closed, steps, correction: correction / rad, fallback, roll };
}
export function angles([x, y, z]) {
  const h = Math.hypot(x[0], x[1]);
  const rz = h < 1e-8 ? Math.atan2(-y[0], y[1]) : Math.atan2(x[1], x[0]);
  const ry = Math.atan2(-x[2], h);
  const rx = h < 1e-8 ? 0 : Math.atan2(y[2], z[2]);
  return [rz, ry, rx];
}
function orientation(f) {
  const [z, y, x] = angles([f.x, f.y, f.z]);
  return multiply(multiply(axisAngle('z', z), axisAngle('y', y)), axisAngle('x', x));
}
export function playhead(track, t) {
  const s = clamp(t, 0, 1) * track.steps;
  const i = Math.min(track.steps - 1, Math.floor(s));
  const u = s - i;
  const a = track.frames[i];
  const b = track.frames[i + 1];
  const q = slerpQuat(orientation(a), orientation(b), u);
  return {
    p: mix(a.p, b.p, u),
    x: rotateVector(q, [1, 0, 0]),
    y: rotateVector(q, [0, 1, 0]),
    z: rotateVector(q, [0, 0, 1]),
  };
}
