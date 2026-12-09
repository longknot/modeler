import { fixtures } from './fixtures.mjs';
import { area, crossings, eventOffset, rawOffset, winding } from './offset.mjs';
const $ = (id) => document.getElementById(id);
for (const f of fixtures) {
  const option = document.createElement('option');
  option.value = f.id;
  option.textContent = f.name;
  $('case').append(option);
}
$('case').value = 'mapleM';
let point = null;
const path = (p) => (p.length ? `M${p.map((p) => `${p[0]},${-p[1]}`).join('L')}Z` : '');
let panels = [];
function render() {
  const f = fixtures.find((f) => f.id === $('case').value);
  const d = Number($('width').value);
  const limit = Number($('limit').value);
  const raw = rawOffset(f.points, d);
  const clipped = rawOffset(f.points, d, limit);
  const result = eventOffset(f.points, d);
  panels = [
    { id: 'raw', points: raw, color: '#d24a50', label: 'Raw offset' },
    { id: 'clip', points: clipped, color: '#a56b08', label: 'Clipped miter' },
    { id: 'event', points: result.points, color: '#137c63', label: 'Local edge events' },
  ];
  const all = [...f.points, ...raw, ...clipped, ...result.points];
  const xmin = Math.min(...all.map((p) => p[0]));
  const xmax = Math.max(...all.map((p) => p[0]));
  const ymin = Math.min(...all.map((p) => p[1]));
  const ymax = Math.max(...all.map((p) => p[1]));
  const extent = Math.max(xmax - xmin, ymax - ymin);
  const pad = extent * 0.16;
  const box = [xmin - pad, -ymax - pad, xmax - xmin + 2 * pad, ymax - ymin + 2 * pad];
  $('value').textContent = d.toFixed(6);
  $('limit-value').textContent = limit.toFixed(1);
  $('note').textContent = f.note;
  $('status').textContent =
    `${result.status} · ${f.hole ? 'opening expands' : 'material shrinks'} · ${f.points.length} source vertices`;
  for (const panel of panels) {
    const svg = $(panel.id);
    svg.setAttribute('viewBox', box.join(' '));
    svg.style.background = f.hole ? '#e7f2ef' : '#fff';
    svg.innerHTML = `<title>${panel.label}</title><path d="${path(panel.points)}" fill="${f.hole ? '#fff' : `${panel.color}25`}" fill-rule="nonzero" stroke="${panel.color}" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="${path(f.points)}" fill="none" stroke="#8c939a" stroke-dasharray="4 4" stroke-width="1" vector-effect="non-scaling-stroke"/><circle class="probe" r="${extent * 0.009}" fill="#172126"/>`;
    $(`${panel.id}-metrics`).textContent =
      `${panel.points.length} vertices · ${crossings(panel.points)} proper crossings · |area| ${Math.abs(area(panel.points)).toFixed(5)}`;
    svg.onpointermove = (e) => {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      point = [p.x, -p.y];
      probe();
    };
  }
  const future = eventOffset(f.points, Number($('width').max));
  $('events').replaceChildren();
  for (const [i, e] of future.events.entries()) {
    const row = document.createElement('button');
    row.className = `event-row${e.distance <= d + 1e-9 ? ' passed' : ''}`;
    row.textContent = `${i + 1}. d=${e.distance.toFixed(9)} · remove edge ${e.edges.join(', ')}`;
    row.onclick = () => {
      $('width').value = String(Math.min(Number($('width').max), e.distance + 1e-7));
      render();
    };
    $('events').append(row);
  }
  if (!future.events.length) $('events').textContent = 'No local edge collapses in this range.';
  $('boundary-note').textContent = result.status.startsWith('unsupported')
    ? `Stopped at d=${result.distance.toFixed(8)}. A split/merge needs a general topology solution.`
    : 'Prototype handles local edge collapses. It stops at nonlocal contacts; it does not repair split/merge events.';
  if (!point)
    point =
      f.id === 'collapse' && raw.length
        ? raw.reduce((sum, p) => [sum[0] + p[0] / raw.length, sum[1] + p[1] / raw.length], [0, 0])
        : [(xmin + xmax) / 2, (ymin + ymax) / 2];
  probe();
}
function probe() {
  if (!point) return;
  const f = fixtures.find((f) => f.id === $('case').value);
  $('probe').textContent = `Probe (${point[0].toFixed(3)}, ${point[1].toFixed(3)})`;
  for (const p of panels) {
    const w = winding(p.points, point);
    const material = f.hole ? 1 + w : w;
    $(`${p.id}-winding`).textContent =
      `boundary winding ${w} · material ${material !== 0 ? 'filled' : 'empty'}`;
    const c = $(p.id).querySelector('.probe');
    c?.setAttribute('cx', String(point[0]));
    c?.setAttribute('cy', String(-point[1]));
  }
}
function choose() {
  const f = fixtures.find((f) => f.id === $('case').value);
  $('width').max = String(f.max);
  $('width').value = String(f.width);
  point = null;
  render();
}
$('case').onchange = choose;
$('width').oninput = render;
$('limit').oninput = render;
for (const [id, direction] of [
  ['before', -1],
  ['after', 1],
])
  $(id).onclick = () => {
    const f = fixtures.find((f) => f.id === $('case').value);
    const r = eventOffset(f.points, Number($('width').max));
    if (r.events.length) {
      $('width').value = String(Math.max(0, r.events[0].distance + direction * 1e-6));
      render();
    }
  };
choose();
