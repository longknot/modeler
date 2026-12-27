import { cartesian } from '../folded-seam/fold.mjs';
import { auditLocal, number } from './section.mjs';
const $ = (id) => document.getElementById(id);
const sample = $('sample');
const slider = $('slider');
const drawing = $('drawing');
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const minus = (p, q) => p.map((x, i) => x - q[i]);
const add = (p, q, k = 1) => p.map((x, i) => x + k * q[i]);
const unit = (p) => p.map((x) => x / Math.hypot(...p));
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const mean = (ps) =>
  ps.reduce(
    (a, b) => add(a, b, 1 / ps.length),
    ps[0].map(() => 0),
  );
const centre = (values) => (Math.min(...values) + Math.max(...values)) / 2;
const polygon = (points, fill, stroke, width, opacity = 1) =>
  `<polygon points="${points.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" stroke-linejoin="round"/>`;
const marker = ([x, y], r, fill, stroke, restored = false) =>
  `<circle class="${restored ? 'restored' : ''}" cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${r * 0.38}"/>`;
function fit(points, width, height, pad) {
  const x = points.map((p) => p[0]);
  const y = points.map((p) => p[1]);
  const scale = Math.min(
    (width - 2 * pad) / (Math.max(...x) - Math.min(...x)),
    (height - 2 * pad) / (Math.max(...y) - Math.min(...y)),
  );
  return ([u, v]) => [width / 2 + (u - centre(x)) * scale, height / 2 - (v - centre(y)) * scale];
}

let model;
let axis;
let up;
let depth;
let points;
let yaw = 32;
let pitch = 18;
const mesh = $('mesh');
const gap = $('gap');
function render() {
  const a = (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  const right = add(
    axis.map((x) => x * Math.cos(a)),
    depth,
    -Math.sin(a),
  );
  const eye = add(
    cross(right, up).map((x) => x * Math.cos(b)),
    up,
    Math.sin(b),
  );
  const vertical = cross(eye, right);
  const offset = model.loop.length ? Number(gap.value) / 24 : 0;
  const layers = model.parts
    .map((part) => {
      const xy = points.map((p) => {
        const v = add(p, axis, part.side * offset);
        return [dot(v, right), dot(v, vertical)];
      });
      return { part, xy };
    })
    .sort((u, v) => (u.part.side - v.part.side) * dot(axis, eye));
  const map = fit(
    layers.flatMap(({ xy, part }) => part.skin.flat().map((i) => xy[i])),
    720,
    410,
    34,
  );
  let svg = '';
  for (const { part, xy } of layers) {
    const front = part.side === -1;
    for (const t of [...part.skin, ...part.cap]) {
      const [u, v, w] = t.map((i) => points[i]);
      const n = unit(cross(minus(v, u), minus(w, u)));
      if (dot(n, eye) <= 0) continue;
      const cap = part.cap.includes(t);
      const light = Math.round(40 + 12 * dot(n, vertical) - 8 * dot(n, right) + 5 * dot(n, eye));
      const fill = cap ? '#ffab62' : `hsl(${front ? '169 58' : '208 55'}% ${light}%)`;
      const stroke = cap ? '#873a0d' : '#cbebeb';
      svg += polygon(
        t.map((i) => map(xy[i])),
        fill,
        mesh.checked ? stroke : fill,
        mesh.checked ? 1.6 : 0.6,
      );
    }
    if (mesh.checked && part.side * dot(axis, eye) < 0) {
      for (const i of model.restored) svg += marker(map(xy[i]), 5.5, 'white', '#073e40', true);
    }
  }
  drawing.innerHTML = svg;
}
function capView() {
  const { loop, parts } = model;
  if (!loop.length) {
    $('section').innerHTML =
      '<text x="140" y="65" text-anchor="middle" fill="#597177">No interior cut</text>';
    $('caption').textContent = 'The whole volume stays on one side. No cap is needed.';
    return;
  }
  const xy = points.map((p) => [dot(p, up), dot(p, depth)]);
  const map = fit(
    loop.map((id) => xy[id]),
    280,
    128,
    12,
  );
  const coord = (i) => map(xy[i]);
  $('section').innerHTML =
    parts[0].cap.map((t) => polygon(t.map(coord), '#ffd7af', '#ad5318', 1.8)).join('') +
    loop.map((i) => marker(coord(i), 4.8, '#fff', '#903b0a', model.restored.includes(i))).join('');
  if ($('flip')) {
    const count = model.restored.length;
    $('caption').innerHTML =
      `${loop.length - count} corners · <b>${count} restored</b> · ${parts[0].cap.length} triangles per cap. ${count ? 'Teal dots mark crossings with face diagonals.' : 'Every rim vertex is a corner.'}`;
    return;
  }
  $('caption').textContent =
    loop.length === 3
      ? 'Three edges form one triangle per cap.'
      : 'Four edges form two triangles per cap. The diagonal matches on both sides.';
}
const format = ([n, d]) => (d === 1n ? String(n) : `${n}/${d}`);
function report() {
  const { parts, volume, float } = model;
  $('status').textContent = !float.ok
    ? '✕ Float32 rejected'
    : parts.length === 2
      ? '✓ Both halves closed'
      : '✓ Original solid closed';
  $('status').dataset.ok = String(float.ok);
  for (const side of [-1, 1]) {
    const p = parts.find((x) => x.side === side);
    $(side === -1 ? 'position' : 'count').textContent =
      (side === -1 ? '− ' : '+ ') +
      (p ? `${p.skin.length + p.cap.length} triangles · ${p.edges} paired edges` : 'Empty');
  }
  $('equation').textContent =
    `${parts.map((p) => format(p.volume)).join(' + ')} = ${format(volume)}`;
  const share =
    (100 * number(parts.find((p) => p.side === -1)?.volume ?? [0n, 1n])) / number(volume);
  $('bar').firstElementChild.style.width = `${share}%`;
  $('shares').innerHTML =
    `<span>− side · ${share.toFixed(2)}%</span><span>+ side · ${(100 - share).toFixed(2)}%</span>`;
  $('precision').textContent = float.ok
    ? `Shared positions match bit for bit. ${
        float.relativeError === 0
          ? 'The rounded triangles preserve the total volume exactly.'
          : `Rounding changes the total volume by ${float.relativeError.toExponential(3)} relative to the original.`
      }`
    : `Rejected for ${float.issue}. The exact solid above closes, but a rounded half loses its shape.`;
  if (float.ok && float.maxPartError > 0)
    $('precision').textContent +=
      ` The largest relative change in an individual volume is ${float.maxPartError.toExponential(3)}.`;
  if (!float.ok || float.relativeError > 1e-5) {
    const local = auditLocal(model);
    if (local.ok && local.relativeError === 0)
      $('precision').textContent +=
        ' Using the first vertex as a local origin before rounding preserves the total volume exactly.';
  }
  capView();
}
export function show({ cases, moved, section }) {
  const flip = $('flip');
  if (flip) flip.onchange = update;
  function update() {
    const item = cases[sample.selectedIndex];
    const spec = moved(item, Number(slider.value));
    if (flip?.checked) spec.mask = (spec.mask ?? 0) ^ 63;
    model = section(spec);
    const origin = mean(item.points ?? item.bounds);
    points = model.vertices.map((v) => minus(cartesian(v), origin));
    axis = unit(spec.plane.slice(0, 3));
    depth = unit(cross(axis, Math.abs(axis[1]) < 0.92 ? [0, 1, 0] : [0, 0, 1]));
    up = cross(depth, axis);
    $('value').textContent = Number(slider.value).toFixed(2);
    $('note').textContent =
      slider.value === '0'
        ? item.note
        : 'The plane has moved. Return the offset to zero to inspect the original example.';
    $('counter').textContent = `Case ${sample.selectedIndex + 1} / ${cases.length}`;
    report();
    render();
  }
  function choose(delta) {
    sample.selectedIndex = (sample.selectedIndex + delta + cases.length) % cases.length;
    slider.value = '0';
    if (flip && delta) flip.checked = false;
    update();
  }
  for (const { name } of cases) sample.add(new Option(name, name));
  sample.onchange = () => {
    if (flip) flip.checked = false;
    choose(0);
  };
  $('prev').onclick = () => choose(-1);
  $('next').onclick = () => choose(1);
  $('origin').onclick = () => choose(0);
  slider.oninput = update;
  mesh.onchange = render;
  gap.oninput = render;
  $('reset').onclick = () => {
    gap.value = '65';
    yaw = 32;
    pitch = 18;
    render();
  };
  function rotate(x, y) {
    yaw = yaw + x;
    pitch = Math.min(89, Math.max(-89, pitch + y));
    render();
  }
  drawing.onpointerdown = (e) => drawing.setPointerCapture(e.pointerId);
  drawing.onpointermove = (e) => {
    if (drawing.hasPointerCapture(e.pointerId)) rotate(e.movementX * 0.4, e.movementY * 0.4);
  };
  drawing.onkeydown = (e) => {
    const move = { ArrowUp: [0, -4], ArrowDown: [0, 4], ArrowLeft: [-4, 0], ArrowRight: [4, 0] }[
      e.key
    ];
    if (move) {
      e.preventDefault();
      rotate(...move);
    }
  };
  update();
}
