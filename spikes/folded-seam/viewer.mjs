import { cases, moved, names } from './cases.mjs';
import { cartesian, compareRounding, cutFold } from './fold.mjs';
const $ = (id) => document.getElementById(id);
const sample = $('sample');
const slider = $('slider');
const drawing = $('drawing');
const colors = [
  ['#136961', '#269b89'],
  ['#29577e', '#467eb0'],
];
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
const segment = ([x, y], [u, v], stroke, width, dash = '') =>
  `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round"/>`;
const polygon = (points, fill, stroke, width, opacity = 1) =>
  `<polygon points="${points.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}" stroke-linejoin="round"/>`;
const marker = ([x, y], r, fill, stroke) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${r * 0.38}"/>`;
const label = ([x, y], text, size = 18, color = '#f4faef') =>
  `<text x="${x}" y="${y}" fill="${color}" stroke="#102931" stroke-width="4" paint-order="stroke" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-family="ui-monospace,monospace" font-weight="600">${text}</text>`;
function fit(points, width, height, pad) {
  const x = points.map((p) => p[0]);
  const y = points.map((p) => p[1]);
  const scale = Math.min(
    (width - 2 * pad) / (Math.max(...x) - Math.min(...x)),
    (height - 2 * pad) / (Math.max(...y) - Math.min(...y)),
  );
  return ([u, v]) => [width / 2 + (u - centre(x)) * scale, height / 2 - (v - centre(y)) * scale];
}
let spec;
let model;
let yaw = 43;
let pitch = 16;
function side(ids) {
  const n = spec.plane.slice(0, 3);
  const centre = mean(ids.map((i) => cartesian(model.vertices[i])));
  return dot(n, centre) >= spec.plane[3] ? 1 : 0;
}
function diagonals(face, xy, w) {
  let lines = '';
  for (const t of face.triangles)
    for (const [j, a] of t.entries()) {
      const b = t[(j + 1) % 3];
      if (
        a < b &&
        face.triangles.some((other) => other !== t && other.includes(a) && other.includes(b))
      ) {
        lines += segment(xy[a], xy[b], '#c4e7ef', w, '5 5');
      }
    }
  return lines;
}
function render() {
  const verts = model.vertices.map(cartesian);
  const a = (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  const eye = [-Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  const right = [Math.cos(a), 0, Math.sin(a)];
  const up = cross(eye, right);
  const origin = mean(verts.slice(0, 4));
  const project = (p) => [dot(minus(p, origin), right), dot(minus(p, origin), up)];
  const place = fit(verts.slice(0, 4).map(project), 720, 410, 52);
  const screen = (p) => place(project(p));
  const xy = verts.map(screen);
  const n = spec.plane.slice(0, 3);
  const front = dot(n, eye) > 0 ? 1 : 0;
  const layers = ['', ''];
  for (const [j, f] of model.faces.entries()) {
    for (const t of f.triangles) {
      const s = side(t);
      layers[s] += polygon(
        t.map((i) => xy[i]),
        colors[j][s],
        colors[j][s],
        1,
      );
    }
  }
  let svg = layers[1 - front];
  if ($('plane').checked) {
    const center = add(origin, n, (spec.plane[3] - dot(n, origin)) / dot(n, n));
    const axis = unit(cross(n, [0, 0, 1]));
    const height = unit(cross(n, axis));
    const rect = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([u, v]) => screen(add(add(center, axis, u * 8.6), height, v * 6.8)));
    svg += polygon(rect, '#feb872', '#ffba7d', 1.8, 0.18);
    svg += polygon(rect, 'none', '#fbc185', 1.2, 0.7);
  }
  svg += layers[front];
  for (const f of model.faces) {
    svg += polygon(
      f.source.map((i) => xy[i]),
      'none',
      '#cde7e8',
      2.2,
    );
    svg += diagonals(f, xy, 1.7);
  }
  svg += segment(xy[0], xy[1], 'white', 4);
  for (const { cut } of model.faces)
    if (cut.length) svg += segment(xy[cut[0]], xy[cut[1]], '#ffa34f', 5);
  for (const [i, p] of xy.entries()) {
    if (i === model.hit) continue;
    svg += marker(p, 4, '#102931', '#eaf6ff');
    if (i < 4) svg += label(add(p, unit(minus(p, mean(xy.slice(0, 4)))), 23), names[i], 20);
  }
  if (model.hit !== null) {
    const p = xy[model.hit];
    svg +=
      marker(p, 9, '#ffb468', '#172e36') +
      marker(p, 3.8, '#fff6d8', '#fff6d8') +
      label(add(p, [19, 17]), names[model.hit] ?? 'P', 21, '#ffd3a0');
  }
  const base = [50, 350];
  for (let i = 0; i < 3; i++) {
    const d = [right[i], -up[i]];
    svg +=
      segment(base, add(base, d, 28), '#a2babf', 1.6) +
      label(add(base, d, 42), 'XYZ'[i], 13, '#c7dfdf');
  }
  drawing.innerHTML = svg;
}
const name = (i) => names[i] ?? 'P';
function panel(face, j) {
  const place = fit(
    face.points.map((p) => p.xy),
    168,
    121,
    13,
  );
  const xy = Object.fromEntries(face.points.map((p) => [p.id, place(p.xy)]));
  let svg = '';
  for (const t of face.triangles)
    svg += polygon(
      t.map((i) => xy[i]),
      colors[j][side(t)],
      'none',
      0,
    );
  svg += polygon(
    face.source.map((i) => xy[i]),
    'none',
    '#c8ebf3',
    1.4,
  );
  svg += diagonals(face, xy, 1);
  svg += segment(xy[0], xy[1], '#fff', 2.6);
  if (face.cut.length) svg += segment(xy[face.cut[0]], xy[face.cut[1]], '#ffab62', 3);
  for (const i of [0, 1]) svg += marker(xy[i], 2.65, '#14303a', '#f7ffff');
  if (model.hit !== null) svg += marker(xy[model.hit], 4.7, '#ffab62', '#162f36');
  return `<div class="view">${face.axes}<svg viewBox="0 0 168 121" aria-label="${face.axes} projection">${svg}</svg><small>${face.chain.map(name).join(' → ')}</small></div>`;
}
function report() {
  const control = compareRounding(model);
  const p = model.vertices[model.hit];
  const axisNames = model.faces.map((f) => f.axes);
  $('position').textContent = p
    ? `${name(model.hit)} = (${p
        .slice(0, 3)
        .map((x) => (p[3] === 1n ? String(x) : `${x}/${p[3]}`))
        .join(', ')})`
    : model.faces.every((f) => f.cut.includes(0) && f.cut.includes(1))
      ? 'Entire edge in plane'
      : 'No crease hit';
  $('count').textContent = `${model.faces.flatMap((f) => f.triangles).length} triangles`;
  $('status').textContent = model.float.ok ? '✓ Shared edge verified' : '✕ Float32 rejected';
  $('status').dataset.ok = String(model.float.ok);
  $('locals').innerHTML = model.faces.map(panel).join('');
  $('caption').textContent = model.float.ok
    ? 'The two boundary chains run in opposite directions and match bit for bit in Float32.'
    : `${model.float.issue}. The exact drawing above cannot be emitted safely.`;
  $('explain').textContent = control
    ? `Rounding in ${axisNames.join(' and ')} before lifting ${control.match ? 'gives the same point here.' : `leaves a gap of ${control.gap.toExponential(3)} units.`} The shared calculation rounds once in 3D.`
    : 'There is no new point inside the shared edge at this offset. Choose Oblique fold to compare two rounding strategies.';
  if (!control) {
    $('comparison').textContent = '';
    return;
  }
  const row = (title, coords) =>
    `<tr><th>${title}</th>${Array.from(coords, (x, j) => {
      const v = String(Number(x.toPrecision(9)));
      return `<td>${x !== control.shared[j] ? `<em>${v}</em>` : v}</td>`;
    }).join('')}</tr>`;
  $('comparison').innerHTML =
    `<table><thead><tr><th>Lift</th><th>X</th><th>Y</th><th>Z</th></tr></thead><tbody>${row(axisNames[0], control.copies[0])}${row(axisNames[1], control.copies[1])}${row('Shared', control.shared)}</tbody></table>`;
}
function update() {
  const item = cases[sample.selectedIndex];
  spec = moved(item, Number(slider.value));
  model = cutFold(spec);
  $('value').textContent = Number(slider.value).toFixed(2);
  $('note').textContent =
    slider.value === '0'
      ? item.note
      : 'The plane has moved from its starting position. Return to zero to inspect the original example.';
  $('counter').textContent = `Case ${sample.selectedIndex + 1} / ${cases.length}`;
  report();
  render();
}
function choose(delta) {
  sample.selectedIndex = (sample.selectedIndex + delta + cases.length) % cases.length;
  slider.value = '0';
  update();
}
for (const { name } of cases) sample.add(new Option(name, name));
sample.onchange = () => choose(0);
$('prev').onclick = () => choose(-1);
$('next').onclick = () => choose(1);
$('origin').onclick = () => choose(0);
slider.oninput = update;
$('plane').onchange = render;
$('reset').onclick = () => {
  yaw = 43;
  pitch = 16;
  render();
};
function rotate(x, y) {
  yaw = Math.min(71, Math.max(24, yaw + x));
  pitch = Math.min(39, Math.max(-30, pitch + y));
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
