import { playhead } from './frames.mjs';
import { add, dot, mul, sub, unit } from './vectors.mjs';
const palette = [
  [
    [14, 60, 78],
    [53, 218, 216],
  ],
  [
    [83, 32, 49],
    [255, 121, 96],
  ],
  [
    [164, 80, 10],
    [255, 214, 105],
  ],
];
function size(canvas) {
  const dpr = Math.min(2, Math.max(1.5, devicePixelRatio));
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h, dpr];
}
function camera(bodies, w, h, view) {
  const center = [0, 1, 2].map(
    (i) =>
      (Math.min(...bodies.map((b) => b.min[i])) + Math.max(...bodies.map((b) => b.max[i]))) / 2,
  );
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const ca = Math.cos(view.yaw);
  const sa = Math.sin(view.yaw);
  const right = [ca, 0, -sa];
  const up = [-sa * sp, cp, -ca * sp];
  const eye = [sa * cp, sp, ca * cp];
  const axes = [right, up, eye];
  const local = (p) => [dot(p, right), dot(p, up), dot(p, eye)];
  let extentX = 0;
  let extentY = 0;
  for (const body of bodies)
    for (const f of body.faces)
      for (const p of f.p) {
        const [x, y] = local(sub(p, center));
        extentX = Math.max(extentX, Math.abs(x));
        extentY = Math.max(extentY, Math.abs(y));
      }
  const k = Math.min((w * 0.425) / extentX, (h * 0.415) / extentY) * view.zoom;
  function screen(p) {
    const [x, y, z] = local(sub(p, center));
    return [w * 0.5 + k * x, h * 0.5 - k * y, z];
  }
  return { screen, local, axes, k };
}
// Keep the nearest fragment for each operand separately. Blend in depth
// order so the user can see both meshes and the reconstructed line at once.
function raster(body, cam, w, h, color) {
  const zbuf = new Float32Array(w * h).fill(Number.NEGATIVE_INFINITY);
  const pixels = new Uint8ClampedArray(w * h * 3);
  const [base, top] = palette[color];
  function light(normal) {
    const [x, y, z] = cam.local(unit(normal));
    const l = Math.max(0, -0.52 * x + 0.66 * y + 0.53 * z);
    const rim = (1 - Math.abs(z)) ** 3;
    const shine = Math.max(0, -0.33 * x + 0.35 * y + 0.875 * z) ** 35;
    return [
      0.12 + 0.84 * l + 0.24 * rim,
      110 * shine + 34 * rim + 45 * Math.max(0, 0.92 * x + 0.38 * y) ** 12,
    ];
  }
  for (const face of body.faces) {
    const [A, B, C] = face.p.map(cam.screen);
    const [x, y, z] = A;
    const u = B[0] - x;
    const v = B[1] - y;
    const q = B[2] - z;
    const m = C[0] - x;
    const n = C[1] - y;
    const p = C[2] - z;
    const det = u * n - v * m;
    if (Math.abs(det) < 1e-8) continue;
    const left = Math.max(0, Math.ceil(Math.min(x, B[0], C[0])));
    const right = Math.min(w - 1, Math.floor(Math.max(x, B[0], C[0])));
    const start = Math.max(0, Math.ceil(Math.min(y, B[1], C[1])));
    const end = Math.min(h - 1, Math.floor(Math.max(y, B[1], C[1])));
    if (start > end || left > right) continue;
    const [[a0, a1], [b0, b1], [c0, c1]] = face.n.map(light);
    for (let j = start; j <= end; j++)
      for (let i = left; i <= right; i++) {
        const r = ((i - x) * n - (j - y) * m) / det;
        const s = ((j - y) * u - (i - x) * v) / det;
        if (r < -1e-6 || s < -1e-6 || r + s > 1.000001) continue;
        const index = j * w + i;
        const d = z + r * q + s * p;
        if (d < zbuf[index]) continue;
        zbuf[index] = d;
        const brightness = (a0 + r * (b0 - a0) + s * (c0 - a0)) * (1.12 - (0.25 * j) / h);
        const shine = a1 + r * (b1 - a1) + s * (c1 - a1);
        for (let k = 0; k < 3; k++)
          pixels[index * 3 + k] = base[k] + brightness * (top[k] - base[k]) + shine;
      }
  }
  return { z: zbuf, rgb: pixels };
}
function line(ctx, p, q, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  ctx.lineTo(q[0], q[1]);
  ctx.stroke();
}
function dot2D(ctx, p, size, color) {
  ctx.beginPath();
  ctx.arc(p[0], p[1], size, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function arrow(ctx, p, q, color, r) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy);
  if (len < r * 3) return;
  line(ctx, p, q, color, r * 1.65);
  for (const side of [-1, 1])
    line(
      ctx,
      q,
      [q[0] - ((dx * 4 + side * dy * 2) * r) / len, q[1] - ((dy * 4 - side * dx * 2) * r) / len],
      color,
      r * 1.65,
    );
}
const axes = ['#ff765d', '#70efba', '#b9ceff'];
let layers;
let cam;
let last;
export function draw(canvas, state) {
  const { bodies, result, active, track, part, view, opacity, isolate } = state;
  const [w, h, r] = size(canvas);
  const ctx = canvas.getContext('2d');
  const alone = isolate && part;
  const key = [bodies, view.yaw, view.pitch, view.zoom, w, h, alone];
  if (!last || key.some((v, i) => v !== last[i])) {
    cam = camera(alone ? [part] : bodies, w, h, view);
    layers = alone ? [] : bodies.map((m, i) => raster(m, cam, w, h, i));
    last = key;
  }
  if (layers.part !== part) {
    layers.seam = part ? raster(part, cam, w, h, 2) : null;
    layers.part = part;
  }
  const [A, B] = layers;
  const gold = layers.seam;
  const image = ctx.createImageData(w, h);
  const pixels = image.data;
  const alpha = opacity / 100;
  for (let i = 0; i < w * h; i++) {
    const a = A?.z[i] ?? Number.NEGATIVE_INFINITY;
    const b = B?.z[i] ?? Number.NEGATIVE_INFINITY;
    const c = gold?.z[i] ?? Number.NEGATIVE_INFINITY;
    if (c !== Number.NEGATIVE_INFINITY) {
      const shade = c < Math.max(a, b) - 0.001 ? 1 - alpha * 0.59 : 1;
      for (let k = 0; k < 3; k++) pixels[i * 4 + k] = gold.rgb[i * 3 + k] * shade;
      pixels[i * 4 + 3] = 255;
    } else if (a !== Number.NEGATIVE_INFINITY || b !== Number.NEGATIVE_INFINITY) {
      const front = a > b ? A : B;
      const back = a > b ? B : A;
      const other = Math.min(a, b) === Number.NEGATIVE_INFINITY ? 0 : 1 - alpha;
      for (let k = 0; k < 3; k++)
        pixels[i * 4 + k] = (front.rgb[i * 3 + k] + other * back.rgb[i * 3 + k]) / (1 + other);
      pixels[i * 4 + 3] = 255 * alpha * (1 + other);
    }
  }
  ctx.putImageData(image, 0, 0);
  const { screen, k } = cam;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!alone) {
    for (const [i, curve] of result.curves.entries()) {
      if (i === active && part) continue;
      ctx.beginPath();
      for (const v of curve.points) ctx.lineTo(...screen(v.p).slice(0, 2));
      if (curve.closed) ctx.closePath();
      ctx.strokeStyle = i === active ? '#ffcd56' : '#d6f1ffbd';
      ctx.lineWidth = r * 1.75;
      ctx.stroke();
    }
    for (const p of [...result.branches, ...result.contacts]) {
      dot2D(ctx, screen(p), 6 * r, '#5e1951');
      dot2D(ctx, screen(p), 4 * r, '#ffa6ec');
    }
  }
  if (track) {
    const frames = track.closed ? track.frames.slice(0, -1) : track.frames;
    if (state.showFrames)
      for (const [i, f] of frames.entries()) {
        const p = screen(f.p);
        if (i % Math.ceil(frames.length / 14) === 0) {
          for (const [j, v] of [f.x, f.y, f.z].entries())
            arrow(ctx, p, screen(add(f.p, mul(v, (r * 21) / k))), axes[j], r);
        }
        dot2D(ctx, p, 1.9 * r, '#fffada');
      }
  }
  const origin = [32 * r, h - 33 * r];
  for (const [j, v] of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ].entries()) {
    const [x, y] = cam.local(v);
    line(ctx, origin, [origin[0] + x * r * 20, origin[1] - y * r * 20], axes[j], 1.7 * r);
    ctx.font = `bold ${10 * r}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = axes[j];
    ctx.fillText('XYZ'[j], origin[0] + x * r * 27, origin[1] - y * r * 27 + 3 * r);
  }
}
export function rider(canvas, state) {
  const [w, h, r] = size(canvas);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!state.track || !cam) return;
  const f = playhead(state.track, state.time);
  const p = cam.screen(f.p);
  const tip = cam.screen(add(f.p, mul(f.z, state.radius * 1.9)));
  const up = cam.screen(add(f.p, mul(f.y, state.radius * 1.95)));
  const radius = Math.max(5 * r, state.radius * 1.65 * cam.k);
  const orb = (o, d) => {
    const grad = ctx.createRadialGradient(
      o[0] - 0.32 * d,
      o[1] - 0.37 * d,
      0.08 * d,
      o[0],
      o[1],
      d,
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.52, '#63e1fc');
    grad.addColorStop(1, '#087799');
    dot2D(ctx, o, d + 1.1 * r, '#092433');
    dot2D(ctx, o, d, grad);
  };
  orb(p, radius);
  orb(tip, radius * 0.52);
  orb(up, radius * 0.41);
}
export function plot(canvas, track, time) {
  const [w, h, r] = size(canvas);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  line(ctx, [0, h / 2], [w, h / 2], '#b9cccb', r);
  if (!track) return;
  const values = track.roll;
  const peak = Math.max(1, ...values.map(Math.abs));
  const at = (i) => [((i + 0.5) * w) / values.length, h / 2 - (values[i] * h * 0.405) / peak];
  ctx.beginPath();
  values.forEach((v, i) => ctx.lineTo(...at(i)));
  ctx.lineWidth = r * 1.7;
  ctx.strokeStyle = '#09776e';
  ctx.stroke();
  line(ctx, [time * w, 0], [time * w, h], '#ce721f', r * 1.4);
  dot2D(ctx, at(Math.min(values.length - 1, Math.floor(values.length * time))), r * 3, '#ce721f');
}
