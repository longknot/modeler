import { area, cross, dot, lift, samples, sub, unit } from './cuts.mjs';

function size(canvas) {
  const dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h, dpr];
}
function path(ctx, vertices, close = true) {
  ctx.moveTo(vertices[0][0], vertices[0][1]);
  for (let i = 1; i < vertices.length; i++) ctx.lineTo(vertices[i][0], vertices[i][1]);
  if (close) ctx.closePath();
}
const cache = new WeakMap();
function normals(body) {
  if (cache.has(body)) return cache.get(body);
  const sum = body.points.map(() => [0, 0, 0]);
  const flat = body.faces.map((face) => {
    const [a, b, c] = face.map((i) => body.points[i]);
    const n = unit(cross(sub(b, a), sub(c, a)));
    for (const i of face) for (let k = 0; k < 3; k++) sum[i][k] += n[k];
    return n;
  });
  const data = { flat, smooth: sum.map(unit) };
  cache.set(body, data);
  return data;
}
// Orthographic CPU rasterization keeps the demo independent of a GPU backend.
export function drawModel(canvas, scene) {
  const { projection: pr, slices, active, mode, body, view, showPlane } = scene;
  const { mesh, f, height } = pr;
  const cut = slices[active];
  const [w, h, dpr] = size(canvas);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (!body) return;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const ca = Math.cos(view.yaw);
  const sa = Math.sin(view.yaw);
  const right = [ca, 0, -sa];
  const up = [-sa * sp, cp, -ca * sp];
  const eye = [sa * cp, sp, ca * cp];
  const sign = dot(eye, f.n) >= 0 ? 1 : -1;
  let ex = 0;
  let ey = 0;
  for (const p of mesh.points) {
    ex = Math.max(ex, Math.abs(dot(p, right)));
    ey = Math.max(ey, Math.abs(dot(p, up)));
  }
  const k = Math.min((w * 0.41) / ex, (h * 0.39) / ey, (h * 0.65) / mesh.radius) * view.zoom;
  const screen = (p) => [w / 2 + k * dot(p, right), h / 2 - k * dot(p, up), dot(p, eye)];
  const at = (p, level) => screen(lift(f, p, level));
  const image = ctx.createImageData(w, h);
  const zbuf = new Float32Array(w * h).fill(Number.NEGATIVE_INFINITY);
  const data = image.data;
  const clipped = mode === 'Cutaway';
  const delta = sub(body.center, mesh.center);
  const coords = body.points.map((p) => screen(p.map((x, i) => x + delta[i])));
  const { flat, smooth } = normals(body);
  function light(n) {
    const dir = dot(n, eye) < 0 ? -1 : 1;
    const x = dot(n, right) * dir;
    const y = dot(n, up) * dir;
    const z = dot(n, eye) * dir;
    return (
      0.18 +
      0.67 * Math.max(0, -0.52 * x + 0.72 * y + 0.43 * z) +
      0.19 * (1 - z) ** 3 +
      0.35 * Math.max(0, -0.32 * x + 0.45 * y + 0.83 * z) ** 24
    );
  }
  const lights = smooth.map(light);
  const heights = clipped ? height.map((d) => (d - cut.level) * sign) : null;
  function triangle(A, B, C, la, lb, lc, da, db, dc, cap) {
    const [x, y, z] = A;
    const u = B[0] - x;
    const v = B[1] - y;
    const q = B[2] - z;
    const m = C[0] - x;
    const n = C[1] - y;
    const p = C[2] - z;
    const det = u * n - v * m;
    if (Math.abs(det) < 1e-8) return;
    const left = Math.max(0, Math.ceil(Math.min(x, B[0], C[0])));
    const right = Math.min(w - 1, Math.floor(Math.max(x, B[0], C[0])));
    const top = Math.max(0, Math.ceil(Math.min(y, B[1], C[1])));
    const end = Math.min(h - 1, Math.floor(Math.max(y, B[1], C[1])));
    for (let j = top; j <= end; j++)
      for (let i = left; i <= right; i++) {
        const r = ((i - x) * n - (j - y) * m) / det;
        const s = ((j - y) * u - (i - x) * v) / det;
        if (r < -1e-7 || s < -1e-7 || r + s > 1.0000001) continue;
        if (da + r * (db - da) + s * (dc - da) > 1e-7) continue;
        const index = j * w + i;
        const d = z + r * q + s * p;
        if (d < zbuf[index]) continue;
        zbuf[index] = d;
        const l = (la + r * (lb - la) + s * (lc - la)) * (1.12 - (0.26 * j) / h);
        data[4 * index] = cap ? 251 : 10 + 77 * l + 110 * Math.max(0, l - 0.72);
        data[4 * index + 1] = cap ? 174 : 38 + 185 * l;
        data[4 * index + 2] = cap ? 73 : 55 + 173 * l;
        data[4 * index + 3] = 255;
      }
  }
  for (let t = 0; t < body.faces.length; t++) {
    const [i, j, l] = body.faces[t];
    const a = heights?.[i] ?? 0;
    const b = heights?.[j] ?? 0;
    const c = heights?.[l] ?? 0;
    if (a > 0 && b > 0 && c > 0) continue;
    const n = flat[t];
    const brightness = light(n);
    const shade = (id) => (dot(n, smooth[id]) < 0.87 ? brightness : lights[id]);
    triangle(coords[i], coords[j], coords[l], shade(i), shade(j), shade(l), a, b, c, false);
  }
  if (clipped)
    for (const t of cut.caps)
      triangle(
        at(t[0], cut.level),
        at(t[1], cut.level),
        at(t[2], cut.level),
        0,
        0,
        0,
        0,
        0,
        0,
        true,
      );
  ctx.putImageData(image, 0, 0);
  const frame = (p) => at(p, cut.level);
  if (showPlane && mode !== 'Ribs') {
    const r = Math.max(...pr.xy.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))) * 1.07;
    ctx.beginPath();
    path(
      ctx,
      [
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ].map(frame),
    );
    ctx.fillStyle = '#ffcb7310';
    ctx.fill();
    ctx.strokeStyle = '#ffcc777a';
    ctx.lineWidth = dpr;
    ctx.stroke();
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      const a = (r * i) / 4;
      path(
        ctx,
        [
          [a, -r],
          [a, r],
        ].map(frame),
        false,
      );
      path(
        ctx,
        [
          [-r, a],
          [r, a],
        ].map(frame),
        false,
      );
    }
    ctx.strokeStyle = '#ffce841e';
    ctx.stroke();
  }
  // X-ray guides are intentional. The selected cut stays legible from either side.
  for (const s of [...slices.filter((s) => s !== cut), cut]) {
    if (mode !== 'Model' && s !== cut) continue;
    ctx.beginPath();
    for (const loop of s.loops)
      path(
        ctx,
        loop.map((p) => at(p, s.level)),
      );
    ctx.lineWidth = dpr * (s === cut ? 2 : 1);
    ctx.strokeStyle = s === cut ? '#ffbf57' : '#d0fafc69';
    ctx.stroke();
  }
}
export function drawPlan(canvas, { slices, active, count, axes }) {
  const [w, h, dpr] = size(canvas);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const cut = slices[active];
  const points = cut.loops.flat();
  if (!points.length) return;
  const xy = [0, 1].map((i) => points.map((p) => p[i]));
  const [x, y] = xy.map((arr) => (Math.max(...arr) + Math.min(...arr)) / 2);
  const k = Math.min(
    ...xy.map((arr, i) => ((i ? h : w) * 0.76) / (Math.max(...arr) - Math.min(...arr))),
  );
  const map = ([a, b]) => [w / 2 + (a - x) * k, h / 2 - (b - y) * k];
  const order = 10 ** Math.floor(Math.log10((55 * dpr) / k));
  const step = [1, 2, 5, 10].find((v) => v * order * k >= 40 * dpr) * order;
  const [cx, cy] = map([0, 0]);
  for (const [center, limit, vertical] of [
    [cx, w, true],
    [cy, h, false],
  ]) {
    for (let i = Math.ceil(-center / (step * k)); i <= (limit - center) / (step * k); i++) {
      const d = center + i * step * k;
      ctx.beginPath();
      path(
        ctx,
        vertical
          ? [
              [d, 0],
              [d, h],
            ]
          : [
              [0, d],
              [w, d],
            ],
        false,
      );
      ctx.strokeStyle = i === 0 ? '#b9cbce' : '#e0e9e9';
      ctx.lineWidth = dpr;
      ctx.stroke();
    }
  }
  ctx.beginPath();
  for (const r of cut.loops) path(ctx, r.map(map));
  ctx.fillStyle = '#7ed6c678';
  ctx.fill('evenodd');
  ctx.save();
  ctx.clip('evenodd');
  ctx.beginPath();
  for (let i = -h; i < w; i += 8 * dpr)
    path(
      ctx,
      [
        [i, h],
        [i + h, 0],
      ],
      false,
    );
  ctx.strokeStyle = '#11807344';
  ctx.stroke();
  ctx.restore();
  for (const r of cut.loops) {
    ctx.beginPath();
    path(ctx, r.map(map));
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = area(r) > 0 ? '#08756c' : '#174875';
    ctx.stroke();
    for (const { p, x, y } of samples(r, count)) {
      const origin = map(p);
      if (axes) {
        for (const [dir, color] of [
          [x, '#ae480d'],
          [y, '#215485'],
        ]) {
          const [a, b] = origin;
          const u = dir[0] * dpr;
          const v = -dir[1] * dpr;
          const tip = [a + 14 * u, b + 14 * v];
          ctx.beginPath();
          path(ctx, [origin, tip], false);
          for (const side of [-1, 1])
            path(ctx, [tip, [a + 10 * u + side * v * 2, b + 10 * v - side * u * 2]], false);
          ctx.lineWidth = 1.5 * dpr;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.arc(...origin, 2.9 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = '#f8b451';
      ctx.fill();
      ctx.lineWidth = dpr;
      ctx.strokeStyle = '#803800';
      ctx.stroke();
    }
  }
  ctx.font = `${11 * dpr}px system-ui`;
  ctx.fillStyle = '#4c656b';
  ctx.fillText(`Grid ${Number(step.toPrecision(3))} · local XY`, 12 * dpr, h - 11 * dpr);
}
