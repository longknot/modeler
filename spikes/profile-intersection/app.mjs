import { examples, extrude, profiles, source } from './model.mjs';
import { area, combine, inside, perimeter, sample, transform } from './planar.mjs';
import { preview } from './preview.mjs';

const $ = (id) => document.getElementById(id);
const shapes = profiles();
const plan = $('plan');
const solid = $('solid');
const operations = ['intersection', 'union', 'difference'];
const colors = ['#1063bb', '#bd4a26'];
const defaults = () => ({ yaw: -0.52, pitch: 0.85 });
let inputs;
let op;
let geometry;
let result;
let rings;
let sites;
let radius;
let mdg;
let view = defaults();
let scale;
let drag;
const settings = { depth: 0.65, count: 20 };
function options(el, items) {
  for (const item of items) el.add(new Option(item, item));
}
options($('preset'), Object.keys(examples));
for (const [i, name] of operations.entries()) {
  const btn = document.createElement('button');
  btn.innerHTML = `<svg viewBox="0 0 30 20" fill="none" stroke="currentColor" aria-hidden="true">
 <path stroke="none" fill="currentColor" fill-rule="evenodd" d="${['M15 3a8.6 8.6 0 0 1 0 14 8.6 8.6 0 0 1 0-14', 'M15 3a8.6 8.6 0 1 0 0 14 8.6 8.6 0 1 0 0-14', 'M15 3a8.6 8.6 0 1 0 0 14 8.6 8.6 0 0 1 0-14'][i]}"/>
 <circle cx="10" cy="10" r="8.6"/><circle cx="20" cy="10" r="8.6"/></svg>${name[0].toUpperCase() + name.slice(1)}`;
  btn.onclick = () => {
    op = name;
    update();
  };
  $('ops').append(btn);
}
function slider(parent, obj, key, title, min, max, step) {
  const label = document.createElement('label');
  label.className = 'slider';
  label.innerHTML = `${title}<input type="range" min="${min}" max="${max}" step="${step}" aria-label="${parent.id} ${title}"><output></output>`;
  const input = label.querySelector('input');
  const sync = () => {
    input.value = obj[key];
    label.querySelector('output').value =
      obj[key].toFixed(step === 1 ? 0 : 2) + (key === 'angle' ? '°' : '');
  };
  input.oninput = () => {
    obj[key] = input.valueAsNumber;
    sync();
    update();
  };
  sync();
  parent.append(label);
  return sync;
}
const syncDepth = slider($('settings'), settings, 'depth', 'Depth', 0.1, 1.8, 0.05);
const syncCount = slider($('settings'), settings, 'count', 'Sites / loop', 3, 64, 1);
let sync = [];
function controls() {
  sync = inputs.map((p, i) => {
    const letter = 'AB'[i];
    const box = $(letter);
    box.innerHTML = `<div class="row"><h2>Profile ${letter}</h2><select aria-label="Profile ${letter}"></select></div>`;
    const select = box.querySelector('select');
    options(select, Object.keys(shapes));
    select.value = p.shape;
    select.onchange = () => {
      p.shape = select.value;
      update();
    };
    const x = slider(box, p, 'x', 'X', -1.6, 1.6, 0.01);
    const y = slider(box, p, 'y', 'Y', -1.5, 1.5, 0.01);
    slider(box, p, 'angle', 'Rotate', -180, 180, 1);
    slider(box, p, 'scale', 'Scale', 0.2, 1.4, 0.01);
    return () => {
      x();
      y();
    };
  });
}
function load() {
  const [a, b, operation = 'intersection'] = examples[$('preset').value];
  inputs = [{ ...a }, { ...b }];
  op = operation;
  controls();
  update();
}
$('preset').onchange = load;
$('reset').onclick = () => {
  settings.depth = 0.65;
  settings.count = 20;
  syncDepth();
  syncCount();
  $('axes').checked = true;
  $('beads').value = 'rim';
  view = defaults();
  load();
};
$('swap').onclick = () => {
  inputs.reverse();
  controls();
  update();
};
$('home').onclick = () => {
  view = defaults();
  render();
};
$('axes').onchange = draw;
$('beads').onchange = update;
$('save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([mdg], { type: 'text/plain' }));
  link.download = `profile-${op}.mdg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
function size(el) {
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio));
  const w = Math.round(el.clientWidth * dpr);
  const h = Math.round(el.clientHeight * dpr);
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
}
function draw() {
  size(plan);
  const ctx = plan.getContext('2d');
  const w = plan.clientWidth;
  const h = plan.clientHeight;
  const coords = rings.flat(2);
  if (drag?.type !== 'plan') {
    scale = Math.min(
      w / (2 * Math.max(1.9, ...coords.map((p) => Math.abs(p[0]))) + 0.65),
      h / (2 * Math.max(1.25, ...coords.map((p) => Math.abs(p[1]))) + 0.65),
    );
  }
  const map = ([x, y]) => [w / 2 + x * scale, h / 2 - y * scale];
  ctx.setTransform(plan.width / w, 0, 0, plan.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  function line(a, b, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function dot([x, y], r, fill, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  function path(loops, fill, stroke, width) {
    ctx.beginPath();
    for (const loop of loops) {
      ctx.moveTo(...map(loop[0]));
      for (const p of loop.slice(1)) ctx.lineTo(...map(p));
      ctx.closePath();
    }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (let i = 0; i < 2; i++) {
    const n = i ? h : w;
    for (let j = -Math.floor((n * 2) / scale); j <= (n * 2) / scale; j++) {
      const k = n / 2 + (j * scale) / 4;
      line(
        i ? [0, k] : [k, 0],
        i ? [w, k] : [k, h],
        !j ? '#bdcccf' : j % 4 ? '#e9eef0' : '#dce5e7',
      );
    }
  }
  rings.forEach((r, i) => path(r, `${colors[i]}18`, colors[i], 2));
  path(result.loops, '#0c8b7877', '#087869', 2.2);
  for (const [p, q] of result.shared) line(map(p), map(q), '#864fa3', 4);
  for (const site of sites) dot(map(site.p), 3, '#ffcb64', '#79501c');
  for (const {
    p,
    tangent: [u, v],
    kind,
  } of result.hits) {
    const [x, y] = map(p);
    if ($('axes').checked) {
      for (const [dx, dy, color] of [
        [u, -v, '#152c44'],
        [-v, -u, '#09836a'],
      ]) {
        const tip = [x + dx * 24, y + dy * 24];
        line([x, y], tip, color, 2);
        for (const side of [-1, 1])
          line(tip, [x + dx * 19 + dy * side * 3, y + dy * 19 - dx * side * 3], color, 2);
      }
    }
    dot([x, y], 5, kind === 'crossing' ? '#172e37' : '#a346b6', 'white');
  }
  const centers = inputs.map((p) => map([p.x, p.y]));
  for (const [i, c] of centers.entries()) {
    const dx =
      Math.hypot(centers[0][0] - centers[1][0], centers[0][1] - centers[1][1]) < 32
        ? i
          ? 17
          : -17
        : 0;
    const [x, y] = c;
    line(c, [x + dx, y], colors[i], 1.5);
    dot([x + dx, y], 12, colors[i], 'white');
    ctx.fillStyle = 'white';
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AB'[i], x + dx, y);
    c[0] += dx;
  }
  plan.handles = centers;
}
function render() {
  size(solid);
  preview(solid, geometry, sites, radius, settings.depth, view);
}
function stats(id, values) {
  $(id).innerHTML = values
    .map(
      ([value, label]) =>
        `<span><b>${value}</b> ${Number(value) === 1 && label.endsWith('s') ? label.replace(/ches$/, 'ch').replace(/s$/, '') : label}</span>`,
    )
    .join('');
}
function update() {
  for (const [i, el] of [...$('ops').children].entries())
    el.setAttribute('aria-pressed', String(op === operations[i]));
  $('formula').textContent = ['A ∩ B', 'A ∪ B', 'A − B'][operations.indexOf(op)];
  const mode = $('beads').value;
  $('settings').querySelectorAll('input')[1].disabled = mode !== 'rim';
  rings = inputs.map((p) => transform(shapes[p.shape], p));
  geometry = null;
  sites = [];
  mdg = '';
  result = { loops: [], hits: [], shared: [] };
  let issue = '';
  try {
    result = combine(...rings, op);
    if (result.issue) issue = result.issue;
    else if (result.loops.length) {
      const count = settings.count;
      radius = Math.min(0.036, ...result.loops.map((l) => (perimeter(l) / count) * 0.29));
      if (mode === 'hits') {
        sites = result.hits;
        radius = 0.05;
      }
      if (mode === 'rim') sites = result.loops.flatMap((l) => sample(l, count));
      geometry = extrude(source(result, settings.depth));
      mdg = source(result, settings.depth, sites, radius, mode === 'hits');
    } else issue = 'No filled area to extrude';
  } catch (e) {
    issue = e.message;
  }
  const { loops, hits, shared } = result;
  const holes = loops.filter((l) => area(l) < 0).length;
  const crossings = hits.filter((h) => h.kind === 'crossing').length;
  stats('planStats', [
    [crossings, 'crossings'],
    [hits.length - crossings, 'touches'],
    [shared.length, 'shared segments'],
    [result.issue ? '—' : loops.reduce((s, l) => s + area(l), 0).toFixed(3), 'area'],
  ]);
  stats('meshStats', [
    [loops.length - holes, 'parts'],
    [holes, 'holes'],
    [sites.length, 'sites'],
    [geometry ? geometry.length / 12 : 0, 'solid triangles'],
  ]);
  $('empty').textContent = issue;
  $('save').disabled = !mdg;
  $('code').textContent = mdg || issue;
  $('contacts').textContent =
    hits
      .map(
        ({ kind, p, tangent }, i) =>
          `#${i + 1} ${kind}   XY (${p.map((x) => x.toFixed(4)).join(', ')})   tangent (${tangent.map((x) => x.toFixed(4)).join(', ')})`,
      )
      .join('\n') || 'No isolated boundary contacts';
  $('note').textContent = shared.length
    ? 'Purple segments are shared edges. A continuous overlap has no unique contact frame.'
    : hits.length > crossings
      ? 'A purple point marks a touch. Contact alone does not enclose an area.'
      : holes
        ? 'Clockwise inner loops preserve openings. Each loop has its own sampling seam.'
        : loops.length > 1
          ? 'Each separate region has its own contour. No connecting edges are added.'
          : mode === 'hits'
            ? 'Each isolated boundary contact places a marker using the CONTACTS track.'
            : mode === 'none'
              ? 'The dark points mark isolated boundary crossings.'
              : 'Dark points mark boundary crossings. Gold sites follow the result at equal distances along each loop.';
  draw();
  render();
}
function pointer(e) {
  const rect = plan.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
}
function start(e, type) {
  if (drag) return;
  const [x, y] = pointer(e);
  let i = 0;
  if (type === 'plan') {
    const d = plan.handles.map(([a, b]) => Math.hypot(a - x, b - y));
    i = d[0] < d[1] ? 0 : 1;
    if (d[i] > 19) {
      const p = [(x - plan.clientWidth / 2) / scale, (plan.clientHeight / 2 - y) / scale];
      if (!inside(rings[i], p)) i = 1 - i;
      if (!inside(rings[i], p)) return;
    }
  }
  drag = { type, i, x, y, initial: { ...inputs[i] }, view, id: e.pointerId };
  e.currentTarget.setPointerCapture(e.pointerId);
}
for (const el of [plan, solid]) {
  el.onpointerdown = (e) => start(e, el.id);
  el.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const [x, y] = pointer(e);
    const dx = x - drag.x;
    const dy = y - drag.y;
    if (el === solid) {
      view = { yaw: drag.view.yaw + dx * 0.012, pitch: drag.view.pitch + dy * 0.012 };
      render();
      return;
    }
    const bound = (v, m) => Math.max(-m, Math.min(m, Math.round(v * 100) / 100));
    const { i, initial } = drag;
    inputs[i].x = bound(initial.x + dx / scale, 1.6);
    inputs[i].y = bound(initial.y - dy / scale, 1.5);
    sync[i]();
    update();
  };
  el.onlostpointercapture = () => {
    drag = null;
    draw();
  };
}
load();
const observer = new ResizeObserver(() => {
  draw();
  render();
});
observer.observe(plan);
observer.observe(solid);
