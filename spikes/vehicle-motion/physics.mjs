export const DT = 1 / 120,
  clamp = (x, a, b) => Math.max(a, Math.min(x, b));
export const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, n) => a.map((v) => v * n);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
export const len = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (len(a) || 1));
export function rotate(q, v) {
  const t = mul(cross(q, v), 2);
  return add(v, add(mul(t, q[3]), cross(q, t)));
}
const { sin, cos, exp, abs, sqrt } = Math;
const fall = (x) => exp(-x * x);
const smooth = (input) => {
  const x = clamp(input, 0, 1);
  return x * x * (3 - 2 * x);
};
// The first 90 m are straight. Subsequent control points wind around the mesa.
const knots = [
  [0, 64],
  [0, 32],
  [0, -24],
  [13, -70],
  [64, -105],
  [139, -99],
  [175, -57],
  [155, -9],
  [107, 6],
  [91, 41],
  [135, 89],
  [110, 142],
  [39, 148],
  [4, 117],
  [0, 90],
];
export const route = [];
for (let i = 0; i < knots.length; i++) {
  const k = (j) => knots[(j + knots.length) % knots.length];
  for (let j = 0; j < 20; j++) {
    const t = j / 20;
    route.push(
      k(i).map((b, axis) => {
        const a = k(i - 1)[axis];
        const c = k(i + 1)[axis];
        const d = k(i + 2)[axis];
        if (b === c) return b;
        return (
          b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - 3 * c + d - a)))
        );
      }),
    );
  }
}
export function distance(x, z) {
  let min = 1e8;
  for (let i = 0; i < route.length; i++) {
    const u = x - route[i][0];
    const v = z - route[i][1];
    min = Math.min(min, u * u + v * v);
  }
  return sqrt(min);
}
function height(x, z, d) {
  const rough = smooth((d - 5) / 16);
  return (
    (1 - smooth((z + 45) / 50) * (1 - smooth((z - 70) / 30)) * (1 - smooth((abs(x) - 5) / 20))) *
      (2.1 * sin(x * 0.046 + z * 0.035) + 2 * cos(z * 0.08) + 0.9 * sin(z * 0.134 + x * 0.071)) +
    3.2 * fall((z - 11) / 8) * fall(x / 26) +
    2.6 * fall((x - 97) / 9) * fall((z + 100) / 22) +
    2.8 * fall((z - 116) / 8) * fall((x - 132) / 28) +
    rough *
      (3.2 +
        1.9 * sin(0.12 * x + 0.09 * z) +
        1.4 * cos(0.16 * z) +
        0.64 * sin(0.28 * x - 0.21 * z) +
        0.27 * cos(0.45 * z - 0.3 * x))
  );
}
export const step = 2,
  side = 213,
  ox = -140,
  oz = -188;
export const heights = new Float32Array(side * side),
  roads = new Float32Array(side * side);
for (let i = 0; i < heights.length; i++) {
  const x = (i % side) * step + ox;
  const z = Math.floor(i / side) * step + oz;
  roads[i] = distance(x, z);
  heights[i] = height(x, z, roads[i]);
}
// Same split along b-c as the graphics grid.
export function ground(x, z) {
  const u = clamp((x - ox) / step, 0, side - 1.001);
  const v = clamp((z - oz) / step, 0, side - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const idx = i + side * j;
  const f = u - i;
  const g = v - j;
  const a = heights[idx];
  const b = heights[idx + 1];
  const c = heights[idx + side];
  const d = heights[idx + side + 1];
  return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
}
export const gates = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0].map((i) => {
  const [x, z] = knots[i];
  const a = route[(i * 20 + route.length - 1) % route.length];
  const b = route[i * 20 + 1];
  return [x, ground(x, z), z, Math.atan2(b[0] - a[0], a[1] - b[1])];
});
export function course() {
  return { next: 0, time: 0, started: false, finished: false };
}
export function advance(lap, p, input) {
  if (lap.finished) return false;
  if (input) lap.started = true;
  if (!lap.started) return false;
  lap.time += DT;
  const [x, , z] = gates[lap.next];
  if (Math.hypot(p[0] - x, p[2] - z) > 7.8) return false;
  lap.finished = ++lap.next === gates.length;
  return true;
}
export function recover(lap) {
  const [x, , z, angle] = gates[lap.next - 1] ?? gates.at(-1);
  return spawn(x, z, angle);
}
export const wheels = [
  [-0.94, 0, -1.34],
  [0.94, 0, -1.34],
  [-0.94, 0, 1.3],
  [0.94, 0, 1.3],
];
export function spawn(x = 0, z = 64, angle = 0) {
  return {
    p: [x, ground(x, z) + 0.81, z],
    v: [0, 0, 0],
    w: [0, 0, 0],
    q: [0, -sin(angle / 2), 0, cos(angle / 2)],
    steer: 0,
    spin: 0,
    contacts: 4,
    travel: [-0.31, -0.31, -0.31, -0.31],
  };
}
const vertical = [0, 1, 0];
export function drive(s, gas, turn, brake = false, obstacles = null) {
  const { p, v, w, q } = s;
  const up = rotate(q, vertical);
  const ahead = rotate(q, [0, 0, -1]);
  const right = rotate(q, [1, 0, 0]);
  const speed = dot(v, ahead);
  s.steer += (turn * (0.52 / (1 + 0.0026 * speed * speed)) - s.steer) * 0.09;
  let acc = [0, -9.81, 0];
  let torque = [0, 0, 0];
  function force(r, f) {
    acc = add(acc, f);
    torque = add(torque, cross(r, f));
  }
  s.contacts = 0;
  for (let i = 0; i < 4; i++) {
    const arm = rotate(q, wheels[i]);
    const [x, y, z] = add(p, arm);
    const depth = ground(x, z) - y;
    const suspension = clamp((depth + 0.49) / Math.max(0.4, up[1]), -0.56, -0.06);
    s.travel[i] = suspension;
    if (depth < -1.05 || up[1] < 0.35) continue;
    const normal = unit([
      ground(x - 0.65, z) - ground(x + 0.65, z),
      1.3,
      ground(x, z - 0.65) - ground(x, z + 0.65),
    ]);
    const r = add(arm, mul(up, -0.52));
    const pointV = add(v, cross(w, r));
    const compression = 1.05 + depth;
    const load = clamp(
      10.2 * compression + Math.max(0, compression - 0.43) * 45 - 2.55 * dot(normal, pointV),
      0,
      48,
    );
    if (!load) continue;
    s.contacts++;
    const angle = i < 2 ? s.steer : 0;
    const axle = unit(cross(add(mul(ahead, cos(angle)), mul(right, sin(angle))), normal));
    const fwd = cross(normal, axle);
    const along = dot(pointV, fwd);
    const braking = brake || gas * along < -0.6;
    const thrust = braking
      ? -clamp(along * 6, -4, 4)
      : gas > 0
        ? 2.45
        : gas < 0 && speed > -9
          ? -1.35
          : 0;
    const traction = add(
      mul(fwd, thrust - along * (gas ? 0.013 : 0.049)),
      mul(axle, -dot(pointV, axle) * (brake && i > 1 ? 0.8 : 4.7)),
    );
    force(
      r,
      add(mul(normal, load), mul(traction, Math.min(1, (load * 1.52) / (len(traction) || 1)))),
    );
  }
  // Low chassis and roof bump stops keep a rolled vehicle above the surface.
  for (const base of wheels)
    for (const y of [-0.39, 0.96]) {
      const r = rotate(q, [base[0] * 0.91, y, base[2] * (y > 0 ? 0.6 : 1.23)]);
      const x = add(p, r);
      const d = ground(x[0], x[2]) - x[1];
      if (d > 0) {
        const f = clamp(85 * d - 5 * add(v, cross(w, r))[1], 0, 65);
        force(r, [-v[0] * 0.035 * f, f, -v[2] * 0.035 * f]);
      }
    }
  if (s.contacts) {
    acc = add(acc, mul(v, -0.0075 * len(v)));
    s.spin = (s.spin - (speed * DT) / 0.49) % (Math.PI * 2);
  }
  s.v = add(v, mul(acc, DT));
  s.p = add(p, mul(s.v, DT));
  const inverseInertia = (torque) =>
    add(
      add(mul(right, dot(torque, right) / 1.52), mul(up, dot(torque, up) / 1.74)),
      mul(ahead, dot(torque, ahead) / 0.74),
    );
  s.w = mul(add(w, mul(inverseInertia(torque), DT)), exp(-DT * (s.contacts ? 1.12 : 0.22)));
  // World angular velocity multiplies the body-to-world quaternion on the left.
  const dq = add(mul(s.w, q[3]), cross(s.w, q));
  s.q = unit([...add(q.slice(0, 3), mul(dq, DT * 0.5)), q[3] - dot(s.w, q) * DT * 0.5]);
  if (obstacles) resolveObstacles(obstacles, s, p, q, inverseInertia);
  for (const axis of [0, 2]) {
    const min = (axis === 0 ? ox : oz) + 15;
    const b = clamp(s.p[axis], min, min + step * (side - 1) - 30);
    if (b !== s.p[axis]) {
      s.p[axis] = b;
      s.v[axis] *= -0.25;
    }
  }
}

// Overlapping body probes leave the tires and suspension to the terrain solver.
const probes = [-1.55, -0.78, 0, 0.78, 1.55].flatMap((z) =>
  [-0.63, 0, 0.63].map((x) => ({ offset: [x, 0, z], radius: 0.54 })),
);
for (const x of [-0.42, 0.42]) probes.push({ offset: [x, 0.59, 0], radius: 0.5 });
const reach = Math.max(...probes.map(({ offset, radius }) => len(offset) + radius));

function resolveObstacles(index, s, oldPosition, oldRotation, inverseInertia) {
  // Reject the whole swept body before testing individual probes.
  if (!index.closestPoint(oldPosition, { maxDistance: reach + len(sub(s.p, oldPosition)) })) return;
  const contacts = [];
  let correction = [0, 0, 0];
  for (const { offset, radius } of probes) {
    const start = add(oldPosition, rotate(oldRotation, offset));
    const arm = rotate(s.q, offset);
    const end = add(s.p, arm);
    const move = sub(end, start);
    const travel = len(move);
    const crossing =
      travel > 0 && index.raycast({ origin: start, direction: move }, { maxDistance: travel });
    let normal;
    let depth;
    if (crossing) {
      // The rendered outcrops sometimes wind inward. Keep the vehicle on
      // the side it approached from, even if the center crossed the face.
      normal = mul(crossing.geometricNormal, crossing.frontFacing ? 1 : -1);
      depth = radius - dot(sub(end, crossing.position), normal);
    } else {
      const hit = index.closestPoint(end, { maxDistance: radius });
      if (!hit) continue;
      normal = hit.distance > 1e-9 ? unit(sub(end, hit.position)) : hit.geometricNormal;
      depth = radius - hit.distance;
    }
    // Shared faces can touch several probes. Only correct residual overlap.
    correction = add(correction, mul(normal, Math.max(0, depth - dot(correction, normal))));
    const leverage = cross(arm, normal);
    const spin = inverseInertia(leverage);
    const closing = dot(s.v, normal) + dot(s.w, leverage);
    contacts.push({
      normal,
      leverage,
      spin,
      mass: 1 / (1 + dot(leverage, spin)),
      target: closing < -1 ? -0.15 * closing : 0,
      impulse: 0,
    });
  }
  if (!contacts.length) return;
  s.p = add(s.p, correction);
  // Unit chassis mass. Solve simultaneous normal impulses without turning
  // positional recovery into velocity or cancelling tangential motion.
  for (let pass = 0; pass < 5; pass++) {
    for (const c of contacts) {
      const speed = dot(s.v, c.normal) + dot(s.w, c.leverage);
      const delta = Math.max(-c.impulse, (c.target - speed) * c.mass);
      c.impulse += delta;
      s.v = add(s.v, mul(c.normal, delta));
      s.w = add(s.w, mul(c.spin, delta));
    }
  }
}
