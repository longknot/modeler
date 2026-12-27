import { profiles } from './fixtures.mjs';
import forward from './results.json';
import reverse from './reverse.json';
import { bounds, defaultCount, edgesOf, inspect, methods, plan } from './spatial.mjs';

const id = (name) => document.getElementById(name);
const fmt = (n) => n.toLocaleString('en-US');
const text = (name, value) => {
  id(name).textContent = value;
};
const cases = profiles();
const canvas = id('plot');
const ctx = canvas.getContext('2d');
const slider = id('position');
const labels = {
  all: 'All pairs',
  sweepX: 'Sweep X',
  sweepY: 'Sweep Y',
  bandsY: 'Horizontal',
  bandsX: 'Vertical',
  auto: 'Automatic',
};
let view;

function refresh() {
  const { rings } = cases[id('fixture').selectedIndex];
  const edges = edgesOf(rings);
  const n = edges.length;
  const count = Number(id('count').value) || defaultCount(n);
  const selected = id('direction').value;
  const stats = Object.fromEntries(methods.map((m) => [m, inspect(m, edges, count)]));
  const choice = stats[selected];
  const axis = choice.axis === 'X' ? 0 : 1;
  const limits = [bounds(edges, 0), bounds(edges, 1)];
  const { first, last } = plan(limits[axis], count);
  view = { rings, edges, limits, axis, first, last, count };
  text('total', fmt(stats.all.tests));
  text('tests', fmt(choice.tests));
  text(
    'reduction',
    `${fmt(n)} edges · ${(100 * (1 - choice.tests / stats.all.tests)).toFixed(2)}% of edge tests avoided`,
  );
  id('live').innerHTML = methods
    .map((m) => {
      const v = stats[m];
      const refs = v.fallback ? 'Sweep' : v.refs ? fmt(v.refs) : '—';
      return `<tr class="${m === selected ? 'selected' : ''}"><td>${labels[m]}${m === 'auto' ? ` (${v.axis})` : ''}</td><td>${fmt(v.probes)}</td><td>${fmt(v.tests)}</td><td>${refs}</td></tr>`;
    })
    .join('');
  text(
    'details',
    choice.fallback
      ? `The proposed bands need ${fmt(choice.refs)} entries, over the ${fmt(8 * n)} limit. The benchmark switches to sweep ${choice.axis}. The drawing shows the proposed bands.`
      : `${fmt(count)} ${axis ? 'horizontal' : 'vertical'} bands store ${fmt(choice.refs)} edge IDs in ${fmt(2 * choice.refs)} bytes, excluding index arrays. Each pair is visited only in its first shared band.`,
  );
  slider.max = count - 1;
  slider.value = Math.floor(count / 2);
  draw();
}

function draw() {
  const { rings, edges, limits, axis, first, last, count } = view;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width;
  const h = rect.height;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const [dx, dy] = limits.map((b) => b.max - b.min);
  const scale = Math.min((w - 26) / dx, (h - 20) / dy);
  const x0 = (w - dx * scale) / 2;
  const y0 = (h - dy * scale) / 2;
  const x = (v) => x0 + (v - limits[0].min) * scale;
  const y = (v) => h - y0 - (v - limits[1].min) * scale;
  const b = Number(slider.value);
  const start = axis ? y0 : x0;
  const span = ((axis ? dy : dx) * scale) / count;
  const position = start + span * b;
  view.locate = (event) =>
    Math.max(
      0,
      Math.min(count - 1, Math.floor(((axis ? event.offsetY : event.offsetX) - start) / span)),
    );
  ctx.fillStyle = '#ffb45620';
  if (axis) ctx.fillRect(0, position, w, Math.max(span, 2));
  else ctx.fillRect(position, 0, Math.max(span, 2), h);
  function guide(t) {
    if (axis) {
      ctx.moveTo(0, t);
      ctx.lineTo(w, t);
    } else {
      ctx.moveTo(t, 0);
      ctx.lineTo(t, h);
    }
  }
  ctx.beginPath();
  const step = Math.max(1, Math.ceil(7 / span));
  for (let i = 0; i <= count; i += step) guide(start + span * i);
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = '#a5d8e034';
  ctx.stroke();
  ctx.beginPath();
  for (const path of rings) {
    ctx.moveTo(x(path[0][0]), y(path[0][1]));
    for (const [a, b] of path) ctx.lineTo(x(a), y(b));
    ctx.closePath();
  }
  ctx.fillStyle = '#3ebbb841';
  ctx.fill();
  ctx.strokeStyle = '#7edacf';
  ctx.lineWidth = 1.35;
  ctx.stroke();
  ctx.beginPath();
  guide(position);
  guide(position + span);
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = '#ffbf73';
  ctx.stroke();
  const actual = axis ? count - 1 - b : b;
  let active = 0;
  ctx.beginPath();
  for (let i = 0; i < edges.length; i++) {
    if (actual < first[i] || actual > last[i]) continue;
    active++;
    const { a, b } = edges[i];
    ctx.moveTo(x(a[0]), y(a[1]));
    ctx.lineTo(x(b[0]), y(b[1]));
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.3;
  ctx.strokeStyle = '#ffbc63';
  ctx.stroke();
  text('local', `${fmt(active)} active edges`);
  text('band', `Band ${fmt(b + 1)} / ${fmt(count)}`);
}

function table() {
  const data = Number(id('order').value) ? reverse : forward;
  text('meta', `${data.browser} · ${data.cpu} · ${data.rounds} timed batches per method`);
  id('times').innerHTML = data[id('stage').value]
    .map(({ name, time, counts }) => {
      const cells = methods.map((m) => {
        const v = time[m];
        return `<td title="Middle 50% from ${v.q1} to ${v.q3} ms">${v.median.toPrecision(3)}${counts?.[m].fallback ? '*' : ''}</td>`;
      });
      return `<tr><td>${name}</td>${cells.join('')}<td>${(time.all.median / time.auto.median).toFixed(2)}×</td></tr>`;
    })
    .join('');
}

for (const { name } of cases) id('fixture').add(new Option(name, name));
id('fixture').value = 'Flange';
for (const key of ['fixture', 'direction', 'count']) id(key).onchange = refresh;
for (const key of ['stage', 'order']) id(key).onchange = table;
slider.oninput = draw;
canvas.onpointermove = (event) => {
  const band = view.locate(event);
  if (Number(slider.value) !== band) {
    slider.value = band;
    draw();
  }
};
new ResizeObserver(draw).observe(canvas);
refresh();
table();
