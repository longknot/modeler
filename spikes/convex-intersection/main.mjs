import { cartesian, cross, cycle, dot } from '../folded-seam/fold.mjs';
import { number, planeOf } from '../tetra-section/section.mjs';
import { cases as boxCases } from './cases.mjs';
import { intersect, measure } from './intersect.mjs';
import { polyhedra } from './polyhedra.mjs';

const $ = (id) => document.getElementById(id);
const drawing = $('drawing');
const sample = $('sample');
const swap = $('swap');
const reverse = $('reverse');
const merge = $('merge');
const wire = $('wire');
const mesh = $('mesh');
let run;
let raw;
const cases = [...polyhedra, ...boxCases];
let step;
let wires;
const initialYaw = -6;
let yaw = initialYaw;
let pitch = 21;
const planeName = (i) =>
  cases[sample.selectedIndex][swap.checked ? 'a' : 'b'].vertices
    ? `F${i + 1}`
    : ['−X', '+X', '−Y', '+Y', '−Z', '+Z'][i];
const fraction = ([n, d]) => (d === 1n ? String(n) : `${n}/${d}`);
const axis = () => (swap.checked ? 'A' : 'B');
const current = () => (merge.checked ? run : raw).steps[step];

// Edges between coplanar input triangles are internal diagonals.
function wireframe({ vertices, faces }) {
  const seen = new Map();
  const lines = [];
  for (const face of faces) {
    const plane = planeOf(...face.map((i) => vertices[i])).join();
    for (const [a, b] of cycle(face)) {
      const id = a < b ? `${a}/${b}` : `${b}/${a}`;
      if (!seen.has(id)) seen.set(id, plane);
      else if (seen.get(id) !== plane) lines.push([a, b]);
    }
  }
  return { points: vertices.map(cartesian), lines };
}
function render() {
  const s = current();
  const a = (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  const eye = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  const right = [Math.cos(a), 0, -Math.sin(a)];
  const up = cross(eye, right);
  const target =
    wire.checked || !s.faces.length ? wires.flatMap((w) => w.points) : s.vertices.map(cartesian);
  const centre = [0, 1, 2].map((i) => {
    const v = target.map((p) => p[i]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  });
  const local = (p) => p.map((v, i) => v - centre[i]);
  const extent = target.map((p) => local(p));
  const scale = Math.min(
    326 / Math.max(...extent.map((p) => Math.abs(dot(right, p)))),
    202 / Math.max(...extent.map((p) => Math.abs(dot(up, p)))),
  );
  const xy = (p) => [360 + scale * dot(local(p), right), 226 - scale * dot(local(p), up)];
  let svg = '';
  if (!wire.checked && !s.faces.length) {
    drawing.innerHTML =
      '<text x="360" y="226" fill="#cee4e6" text-anchor="middle" font-size="24">No shared volume</text>';
    return;
  }
  if (wire.checked) {
    for (const [i, { points, lines: segments }] of wires.entries()) {
      const coords = points.map(xy);
      const lines = segments.map(([u, v]) => `M${coords[u]}L${coords[v]}`).join('');
      svg += `<path d="${lines}" stroke="${i ? '#86bded' : '#48c9b0'}" fill="none" stroke-width="1.7" opacity=".8" stroke-dasharray="${i ? '6 4' : 'none'}"/>`;
    }
  }
  const ns = s.planes.map((p) => p.map(BigInt));
  const coords = s.vertices.map((v) => xy(cartesian(v)));
  const outlines = new Set();
  const edges = new Map();
  for (const t of s.faces) {
    const vertices = t.map((i) => s.vertices[i]);
    const face = ns.findIndex((n) => vertices.every((v) => dot(n, v) === n[3] * v[3]));
    const n = s.planes[face].slice(0, 3).map(Number);
    if (dot(n, eye) <= 0) continue;
    const fromA = face < run.a.planes.length !== swap.checked;
    const latest = s.change === 'cut' && face === ns.length - 1;
    const light = Math.round(
      41 + (15 * dot(n, up) + 6 * dot(n, eye) - 7 * dot(n, right)) / Math.hypot(...n),
    );
    const hue = latest ? '30 92' : fromA ? '169 54' : '207 57';
    const fill = `hsl(${hue}% ${latest ? 64 : light}%)`;
    svg += `<polygon points="${t.map((i) => coords[i]).join(' ')}" fill="${fill}" stroke="${fill}" stroke-width="1"/>`;
    for (const [u, v] of cycle(t)) {
      const key = u < v ? `M${coords[u]}L${coords[v]}` : `M${coords[v]}L${coords[u]}`;
      if (edges.get(key) === face) outlines.delete(key);
      else outlines.add(key);
      edges.set(key, face);
    }
  }
  if (mesh.checked)
    svg += `<path d="${[...edges.keys()].join('')}" stroke="#102931" stroke-opacity=".5" stroke-width="1.45" fill="none"/>`;
  svg += `<path d="${[...outlines].join('')}" stroke="#e6fffa" stroke-width="1.9" fill="none" stroke-linejoin="round"/>`;
  drawing.innerHTML = svg;
}

function update() {
  const s = current();
  const sampleVolume = number(run.a.volume);
  const buffer = measure(s);
  const empty = !s.faces.length;
  const status = $('status');
  status.textContent = empty
    ? 'No shared volume'
    : !buffer.ok
      ? '✕ Float32 rejected'
      : '✓ Closed solid';
  status.classList.toggle('warn', !empty && !buffer.ok);
  $('step').textContent = `${step} / ${run.sequence.length}`;
  $('prev').disabled = step === 0;
  $('next').disabled = step === run.sequence.length;
  const plane = step ? `${axis()} ${planeName(run.sequence[step - 1])}` : '';
  $('change').textContent =
    step === 0
      ? `Start with solid ${swap.checked ? 'B' : 'A'}`
      : `${plane} · ${{ cut: 'trimmed', kept: 'unchanged', empty: 'empty' }[s.change]}`;
  $('volume').textContent = fraction(s.volume);
  $('fraction').textContent =
    `${((100 * number(s.volume)) / sampleVolume).toFixed(2)}% of starting volume`;
  $('count').textContent = `${s.faces.length} triangles`;
  const comparison = merge.checked ? raw : run;
  $('comparison').textContent =
    `${s.vertices.length} vertices · ${comparison ? `${comparison.steps[step].faces.length} triangles ${merge.checked ? 'without merging' : 'with merging'}` : `${run.b.planes.length} clipping planes`}`;
  if (empty)
    $('precision').textContent =
      'No triangles to emit. Contact at only a face, an edge or a point counts as empty.';
  else if (!buffer.ok) {
    const local = measure(s, true);
    $('precision').textContent =
      `${buffer.issue}. ${local.ok ? 'Using a shared local origin before conversion passes the buffer checks.' : 'Local coordinates also fail the checks.'}`;
  } else
    $('precision').textContent =
      `Shared vertices match bit for bit. ${buffer.relativeError === 0 ? 'The rounded mesh preserves the exact volume.' : `Relative volume change after rounding is ${buffer.relativeError.toExponential(3)}.`}`;
  for (const [i, button] of [...$('steps').children].entries())
    button.setAttribute('aria-current', String(i === step));
  const list = $('steps');
  const top = list.children[step].offsetTop;
  const bottom = top + list.children[step].offsetHeight;
  if (top < list.scrollTop) list.scrollTop = top;
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  render();
}
function options() {
  return { swap: swap.checked, reverse: reverse.checked };
}
function compute() {
  const c = cases[sample.selectedIndex];
  run = intersect(c, options());
  step = run.sequence.length;
  wires = [run.a, run.b].map(wireframe);
  if (swap.checked) wires.reverse();
  // Avoid constructing the much larger unmerged comparison eagerly
  // on high-facet inputs. Build it on demand and cache it for this run.
  raw = merge.checked && step > 8 ? null : intersect(c, { ...options(), merge: false });
  $('note').textContent = c.note;
  $('steps').replaceChildren();
  for (const [i, s] of run.steps.entries()) {
    const ratio = (100 * number(s.volume)) / number(run.a.volume);
    const label = i === 0 ? 'Start' : `${axis()} ${planeName(run.sequence[i - 1])}`;
    const btn = document.createElement('button');
    btn.innerHTML = `${label}<i><b style="width:${ratio}%"></b></i><span>${ratio.toFixed(2)}%</span>`;
    btn.onclick = () => {
      step = i;
      update();
    };
    $('steps').append(btn);
  }
  update();
}
for (const c of cases) sample.add(new Option(c.name, c.name));
sample.onchange = compute;
swap.onchange = reverse.onchange = compute;
merge.onchange = () => {
  if (!raw) raw = intersect(cases[sample.selectedIndex], { ...options(), merge: false });
  update();
};
wire.onchange = mesh.onchange = render;
$('next').onclick = () => {
  step++;
  update();
};
$('prev').onclick = () => {
  step--;
  update();
};
$('reset').onclick = () => {
  yaw = initialYaw;
  pitch = 21;
  render();
};
function rotate(dx, dy) {
  yaw += dx;
  pitch = Math.max(-89, Math.min(89, pitch + dy));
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
compute();
