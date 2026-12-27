// Orthographic software depth buffer. The arms can obscure each other.
function draw(canvas, triangles, yaw, pitch, wire) {
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
  const { cos, sin } = Math;
  const right = [cos(yaw), sin(yaw), 0];
  const eye = [sin(yaw) * cos(pitch), -cos(yaw) * cos(pitch), sin(pitch)];
  const up = cross(eye, right);
  const project = (p) => [dot(p, right), -dot(p, up), dot(p, eye)];
  const w = canvas.width;
  const h = canvas.height;
  const projected = triangles.flatMap((t) => t.slice(1).map(project));
  const span = (k) => {
    const values = projected.map((p) => p[k]);
    const l = Math.min(...values);
    const r = Math.max(...values);
    return [(r + l) / 2, r - l];
  };
  const [mx, dx] = span(0);
  const [my, dy] = span(1);
  const scale = 0.86 * Math.min(w / dx, h / dy);
  const screen = (p) => {
    const [x, y, z] = project(p);
    return [w / 2 + scale * (x - mx), h / 2 + scale * (y - my), z];
  };
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(w, h);
  const depth = new Float64Array(w * h).fill(Number.NEGATIVE_INFINITY);
  const colors = [
    [67, 224, 190],
    [255, 147, 72],
    [138, 160, 174],
    [138, 160, 174],
  ];
  const edge = ([x, y], [a, b]) => [y - b, a - x, x * b - y * a];
  const distance = ([u, v, s], x, y) => u * x + v * y + s;
  for (const [color, p, q, r] of triangles) {
    const n = cross(sub(q, p), sub(r, p));
    if (dot(n, eye) <= 0) continue;
    const shade = 0.62 + (0.38 * dot(n, [0.32, -0.48, 0.81])) / Math.hypot(...n);
    const a = screen(p);
    const b = screen(q);
    const c = screen(r);
    const u = edge(c, b);
    const v = edge(a, c);
    const t = edge(b, a);
    const area = distance(u, a[0], a[1]);
    if (area <= 0) continue;
    const line = (e) => (wire ? Math.hypot(e[0], e[1]) * 1.15 : 0);
    const lu = line(u);
    const lv = line(v);
    const lt = line(t);
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]));
    const x1 = Math.ceil(Math.max(a[0], b[0], c[0]));
    const y0 = Math.floor(Math.min(a[1], b[1], c[1]));
    const y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        const l = distance(u, x, y);
        const m = distance(v, x, y);
        const o = distance(t, x, y);
        if (l < -1e-8 || m < -1e-8 || o < -1e-8) continue;
        const z = (l * a[2] + m * b[2] + o * c[2]) / area;
        if (depth[i] >= z) continue;
        depth[i] = z;
        const brightness = wire && (l < lu || m < lv || o < lt) ? 0.36 : shade;
        for (let k = 0; k < 3; k++) pixels.data[4 * i + k] = brightness * colors[color][k];
        pixels.data[4 * i + 3] = 255;
      }
  }
  ctx.putImageData(pixels, 0, 0);
}

const el = (id) => document.getElementById(id);
const select = el('case');
for (const [id, item] of Object.entries(data.cases)) select.add(new Option(item.title, id));
let yaw;
let pitch;
let operand = 0;
function render() {
  const item = data.cases[select.value];
  draw(
    el('source'),
    [...item.kept, ...item.discarded].filter((t) => t[0] % 2 === operand),
    yaw,
    pitch,
    el('edges').checked,
  );
  draw(el('result'), item.kept, yaw, pitch, el('edges').checked);
}
function choose() {
  const item = data.cases[select.value];
  el('parts').textContent = item.parts.length;
  el('unit').textContent = item.parts.length === 1 ? 'solid' : 'solids';
  el('volume').textContent = item.parts.reduce((s, x) => s + x, 0);
  el('triangles').textContent = item.kept.length;
  el('loops').textContent = item.loops;
  el('breakdown').textContent =
    item.parts.length === 1
      ? 'One watertight shell'
      : `Two watertight shells · ${item.parts.join(' + ')} units³`;
  el('download').href = `data:model/gltf-binary;base64,${item.glb}`;
  el('download').download = `${select.value}.glb`;
  el('mdg').textContent = `A  /  Fork\n\n${data.fork}\nB  /  Cutter\n\n${item.source}`;
  render();
}
for (const [i, id] of ['fork', 'bar'].entries())
  el(id).onclick = () => {
    operand = i;
    el('fork').setAttribute('aria-pressed', String(!i));
    el('bar').setAttribute('aria-pressed', String(!!i));
    render();
  };
function reset() {
  yaw = 0.43;
  pitch = 0.92;
  render();
}
function rotate(x, y) {
  yaw += x;
  pitch = Math.max(-1.57, Math.min(1.57, pitch + y));
  render();
}
for (const canvas of document.querySelectorAll('canvas')) {
  let last;
  canvas.onpointerdown = (e) => {
    last = e;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!last || !canvas.hasPointerCapture(e.pointerId)) return;
    rotate((last.clientX - e.clientX) / 125, (e.clientY - last.clientY) / 125);
    last = e;
  };
  canvas.onlostpointercapture = () => {
    last = null;
  };
  canvas.onkeydown = (e) => {
    const step = {
      ArrowLeft: [-0.15, 0],
      ArrowRight: [0.15, 0],
      ArrowUp: [0, 0.15],
      ArrowDown: [0, -0.15],
    }[e.key];
    if (step) {
      e.preventDefault();
      rotate(...step);
    }
  };
}
select.onchange = choose;
el('edges').onchange = render;
el('reset').onclick = reset;
reset();
choose();
