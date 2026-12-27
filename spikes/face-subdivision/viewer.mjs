import { binary64 } from '../../src/geometry/clipping/rational.ts';
import { audit } from './audit.mjs';
import { cases, triangle } from './cases.mjs';
import { subdivide } from './subdivide.mjs';
const $ = (id) => document.getElementById(id);
const sample = $('sample');
const extra = $('extra');
const slider = $('slider');
const palette = ['#17786f', '#335b89', '#735393', '#225966', '#924e51', '#536845', '#735834'];
const line = (a, b, color, width, dash = '') =>
  `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" />`;
const loop = (points) => `M${points.map((p) => p.join(' ')).join('L')}Z`;
const label = (p, i) =>
  `<text transform="translate(${p[0]} ${p[1]}) scale(1 -1)" fill="#b5cccf" font-size=".83" font-family="monospace" text-anchor="middle">${i}</text>`;
let step = 2;
function drawing(mesh, cuts) {
  const xy = mesh.points.map(binary64);
  const stroke = (i, j, ...args) => line(xy[i], xy[j], ...args);
  let svg = '<g transform="translate(0 20) scale(1 -1)">';
  for (let y = 0; y <= 20; y += 2) svg += line([0, y], [32, y], '#274049', 0.035);
  for (let x = 0; x <= 32; x += 2) svg += line([x, 0], [x, 20], '#274049', 0.035);
  svg += `<path d="${loop(triangle)}" stroke="#d8e6e5" stroke-width=".15" fill="#20414a"/>`;
  if (step === 0) {
    cuts.forEach(([a, b], i) => {
      svg += line(a, b, '#ffb16d', 0.15);
      for (const [x, y] of [a, b])
        svg += `<circle cx="${x}" cy="${y}" r=".24" fill="#ffb16d"><title>Cut ${i + 1}</title></circle>`;
    });
  } else {
    const mandatory = new Set(mesh.edges.map(({ a, b }) => `${a}:${b}`));
    mesh.faces.forEach(({ rings, triangles }, index) => {
      svg += `<path fill="${palette[index % palette.length]}" fill-rule="evenodd" d="${rings.map((r) => loop(r.map((i) => xy[i]))).join('')}"><title>Face ${index + 1} · ${triangles.length} triangles</title></path>`;
      if (step === 2)
        for (const t of triangles)
          for (const [i, a] of t.entries()) {
            const b = t[(i + 1) % 3];
            if (a < b && !mandatory.has(`${a}:${b}`))
              svg += stroke(a, b, '#c7e1e6', 0.085, '.28 .2');
          }
    });
    for (const { a, b, cut } of mesh.edges)
      svg += stroke(a, b, cut ? '#ffb16d' : '#e5f2ea', cut ? 0.17 : 0.12);
    for (const [i, p] of mesh.points.entries()) {
      const [x, y] = xy[i];
      svg += `<circle cx="${x}" cy="${y}" r=".23" fill="#102931" stroke="#fff9df" stroke-width=".095"><title>Vertex ${i} · (${p.x}/${p.w}, ${p.y}/${p.w})</title></circle>`;
    }
  }
  return `${svg + label([-1, 0], 'A') + label([33, 0], 'B') + label([16, 21.1], 'C')}</g>`;
}
function render() {
  const { note, cuts, name } = cases[sample.selectedIndex];
  const lines = extra.checked
    ? [
        ...cuts,
        [
          [+slider.value, -1],
          [+slider.value, 21],
        ],
      ]
    : cuts;
  $('counter').textContent = `Case ${sample.selectedIndex + 1} / ${cases.length}`;
  $('x').textContent = extra.checked ? `x = ${slider.value}` : 'Off';
  $('note').textContent = note;
  for (const el of document.querySelectorAll('[data-step]'))
    el.setAttribute('aria-pressed', String(+el.dataset.step === step));
  try {
    const mesh = subdivide(triangle, lines);
    const { area, restored, retries } = audit(triangle, lines, mesh);
    $('diagram').innerHTML = drawing(mesh, lines);
    $('diagram').setAttribute(
      'aria-label',
      `${name}, ${mesh.faces.length} faces and ${mesh.triangles.length} triangles`,
    );
    $('stats').innerHTML = Object.entries({
      Vertices: mesh.points.length,
      Edges: mesh.edges.length,
      Faces: mesh.faces.length,
      Triangles: mesh.triangles.length,
    })
      .map(([k, v]) => `<div><b>${v}</b>${k}</div>`)
      .join('');
    $('checks').innerHTML = [
      `Area preserved · ${area} / 320`,
      `All ${mesh.edges.length} required edges present`,
      'Consistent winding',
      'No overlaps or gaps',
    ]
      .map((s) => `<li>${s}</li>`)
      .join('');
    $('status').textContent = '✓ Verified';
    $('exception').textContent = [
      restored
        ? `Restored ${restored} collinear ${restored === 1 ? 'vertex' : 'vertices'} across face boundaries.`
        : '',
      retries
        ? 'Earcut missed corners. A second pass with sheared coordinates preserved the edges.'
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  } catch (e) {
    for (const id of ['diagram', 'stats', 'checks']) $(id).replaceChildren();
    $('status').textContent = 'Rejected';
    $('exception').textContent = e.message;
  }
}
for (const { name } of cases) sample.add(new Option(name, name));
sample.selectedIndex = 1;
function choose(delta) {
  sample.selectedIndex = (sample.selectedIndex + delta + cases.length) % cases.length;
  extra.checked = false;
  render();
}
$('prev').onclick = () => choose(-1);
$('next').onclick = () => choose(1);
sample.onchange = () => choose(0);
slider.oninput = () => {
  extra.checked = true;
  render();
};
extra.onchange = render;
for (const el of document.querySelectorAll('[data-step]'))
  el.onclick = () => {
    step = +el.dataset.step;
    render();
  };
render();
