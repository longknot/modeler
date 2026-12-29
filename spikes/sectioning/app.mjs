import { area, frame, lift, mesh, project, ribs, samples, stack } from './cuts.mjs';
import { compile, fmt, models } from './models.mjs';
import { drawModel, drawPlan } from './view.mjs';
const $ = (id) => document.getElementById(id);
const select = $('model');
const home = () => ({ yaw: 0.57, pitch: 0.52, zoom: 1 });
const state = {};
const sliders = [];
let source;
let original;
let output;
let ribMesh;
let scheduled = 0;
function slider(id, key, title, min, max, step, toText, refresh) {
  const label = document.createElement('label');
  label.className = 'slider';
  label.innerHTML = `${title}<input type="range" min="${min}" max="${max}" step="${step}" id="${key}" aria-label="${title}"><output></output>`;
  const input = label.querySelector('input');
  const sync = () => {
    input.value = state[key];
    input.nextElementSibling.value = toText(state[key]);
  };
  input.oninput = () => {
    state[key] = input.valueAsNumber;
    sync();
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(refresh);
  };
  sliders.push(sync);
  $(id).append(label);
}
slider('rotation', 'offset', 'Offset', -1.1, 1.1, 0.01, (v) => `${Math.round(v * 100)}%`, rebuild);
slider('rotation', 'tilt', 'Tilt', 0, 90, 1, (v) => `${v}°`, rebuild);
slider('rotation', 'yaw', 'Yaw', -180, 180, 1, (v) => `${v}°`, rebuild);
slider('stack', 'levelsCount', 'Planes', 1, 15, 2, String, rebuild);
slider('stack', 'gap', 'Spacing', 2, 20, 1, (v) => `${v}%`, rebuild);
slider('stack', 'thickness', 'Rib depth', 0.01, 0.18, 0.005, (v) => v.toFixed(3), rebuild);
slider('site', 'count', 'Per loop', 3, 48, 1, String, showSection);
const buttons = (id) => Array.from($(id).querySelectorAll('button'));
for (const button of buttons('modes'))
  button.onclick = () => {
    state.mode = button.textContent;
    render3D();
  };
const angles = { Horizontal: [0, 0], Oblique: [32, 15], Vertical: [90, 0] };
for (const button of buttons('angles'))
  button.onclick = () => {
    [state.tilt, state.yaw] = angles[button.textContent];
    sync();
    rebuild();
  };
function sync() {
  for (const fn of sliders) fn();
  $('plane').checked = state.showPlane;
  $('axes').checked = state.axes;
}
function reset() {
  const model = models[select.value];
  Object.assign(state, {
    mode: 'Cutaway',
    view: home(),
    tilt: model.tilt,
    yaw: model.yaw,
    offset: model.offset,
    levelsCount: 7,
    active: 3,
    gap: 11,
    thickness: 0.045,
    count: 10,
    axes: true,
    showPlane: true,
  });
  if (select.value === 'Ship hull') state.view.yaw = 1.05;
  sync();
  rebuild();
}
function load() {
  source = models[select.value].source();
  original = mesh(compile(source));
  $('input').textContent = source;
  reset();
}
function rebuild() {
  const f = frame(state.tilt, state.yaw);
  const pr = project(original, f);
  state.projection = pr;
  if (!state.slices || state.slices.length !== state.levelsCount)
    state.active = (state.levelsCount - 1) / 2;
  state.slices = stack(pr, state.offset, state.levelsCount, state.gap);
  $('gap').disabled = state.levelsCount === 1;
  ribMesh = null;
  const total = state.slices.filter((s) => s.loops.length).length;
  const issues = state.slices.filter((s) => s.issue);
  const overlap = total > 1 && state.thickness > ((pr.max - pr.min) * state.gap) / 100;
  $('note').classList.toggle('warn', !!(issues.length || overlap));
  $('note').textContent = issues.length
    ? `Export paused. ${issues[0].issue}. Move the plane slightly to resolve the cut.`
    : overlap
      ? 'Ribs can overlap at this depth. Reduce rib depth or increase spacing.'
      : `${total} of ${state.levelsCount} planes yield filled sections. ${total ? 'Download the stack as a static .mdg model.' : 'Move the stack back toward the model.'}`;

  for (const el of buttons('angles')) {
    const [tilt, yaw] = angles[el.textContent];
    el.setAttribute('aria-pressed', String(state.tilt === tilt && state.yaw === yaw));
  }
  const levels = $('levels');
  levels.replaceChildren();
  const r = original.radius;
  state.slices.forEach((s, i) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', `Section ${i + 1}`);
    const summary = s.issue ?? (s.loops.length ? `Area ${s.area.toFixed(4)}` : 'Empty plane');
    button.title = `Section ${i + 1} · ${summary}`;
    if (s.issue) button.className = 'warning';
    const d = s.loops
      .map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(4)} ${(-y).toFixed(4)}`).join('L')}Z`)
      .join(' ');
    button.innerHTML = `<svg viewBox="${-r} ${-r} ${2 * r} ${2 * r}" aria-hidden="true">${d ? `<path d="${d}" fill-rule="evenodd" fill="currentColor"/>` : `<text fill="currentColor" text-anchor="middle" font-size="${r}" y="${r * 0.32}">${s.issue ? '!' : '–'}</text>`}</svg>${i + 1}`;
    button.onclick = () => {
      state.active = i;
      showSection();
      render3D();
    };
    levels.append(button);
  });
  showSection();
  render3D();
}
function stats(id, values) {
  $(id).innerHTML = values
    .map(([value, label]) => `<span><b>${value}</b> ${label}</span>`)
    .join('');
}
function showSection() {
  const cut = state.slices[state.active];
  buttons('levels').forEach((el, i) => el.setAttribute('aria-pressed', String(i === state.active)));
  $('sliceTitle').textContent = `Section ${state.active + 1} / ${state.levelsCount}`;
  $('empty').textContent =
    cut.issue || (!cut.loops.length ? 'No enclosed region at this level' : '');
  const holes = cut.loops.filter((l) => area(l) < 0).length;
  stats('planStats', [
    [cut.loops.length - holes, 'outer'],
    [holes, holes === 1 ? 'hole' : 'holes'],
    [cut.area.toFixed(3), 'area'],
    [cut.length.toFixed(3), 'length'],
  ]);
  $('total').textContent = `${cut.loops.length * state.count} sites`;
  const f = state.projection.f;
  const vec = (p) => p.map((x) => x.toFixed(4)).join('  ');
  const lines = [`Plane normal   ${vec(f.n)}`, `Level          ${fmt(cut.level)}`];
  for (const [i, ring] of cut.loops.entries()) {
    lines.push(`\nLoop ${i + 1} · ${area(ring) > 0 ? 'outer' : 'hole'} · ${ring.length} vertices`);
    for (const s of samples(ring, state.count))
      lines.push(
        `P   ${vec(lift(f, s.p, cut.level))}    X   ${vec(lift(f, s.x, 0))}    Y   ${vec(lift(f, s.y, 0))}`,
      );
  }
  $('info').textContent = lines.join('\n');
  output = ribs(state.projection, state.slices, state.thickness, cut, state.count);
  $('code').textContent = output || $('note').textContent;
  $('save').disabled = !output;
  drawPlan($('plan'), state);
}
function prepareRibs() {
  if (!output) return false;
  if (!ribMesh) {
    try {
      ribMesh = mesh(compile(output));
    } catch (e) {
      $('note').classList.add('warn');
      $('note').textContent = `Export paused. ${e.message}`;
      $('save').disabled = true;
      return false;
    }
  }
  return true;
}
function render3D() {
  const showRibs = state.mode === 'Ribs';
  state.body = showRibs ? (prepareRibs() ? ribMesh : null) : original;
  $('title').textContent = showRibs ? 'Section ribs' : select.value;
  $('solidEmpty').textContent = state.body ? '' : 'No valid rib stack';
  $('plane').disabled = showRibs;
  for (const el of buttons('modes'))
    el.setAttribute('aria-pressed', String(el.textContent === state.mode));
  const cut = state.slices[state.active];
  stats('meshStats', [
    [state.body?.faces.length.toLocaleString('en-US') ?? 0, 'triangles'],
    [cut.level.toFixed(3), 'plane level'],
    [state.slices.filter((s) => s.loops.length).length, 'filled cuts'],
  ]);
  drawModel($('solid'), state);
}
for (const name of Object.keys(models)) select.add(new Option(name, name));
select.onchange = load;
$('reset').onclick = reset;
$('home').onclick = () => {
  state.view = home();
  render3D();
};
$('plane').onchange = (e) => {
  state.showPlane = e.target.checked;
  render3D();
};
$('axes').onchange = (e) => {
  state.axes = e.target.checked;
  showSection();
};
$('save').onclick = () => {
  if (!prepareRibs()) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([output], { type: 'text/plain' }));
  link.download = `${select.value.toLowerCase().replaceAll(' ', '-')}-ribs.mdg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const canvas = $('solid');
let drag;
canvas.onpointerdown = (e) => {
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ...state.view };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  state.view.yaw = drag.yaw - (e.clientX - drag.x) * 0.011;
  state.view.pitch = Math.max(-1.55, Math.min(1.55, drag.pitch + (e.clientY - drag.y) * 0.011));
  drawModel(canvas, state);
};
canvas.onlostpointercapture = () => {
  drag = null;
};
canvas.onwheel = (e) => {
  e.preventDefault();
  state.view.zoom = Math.max(0.5, Math.min(3, state.view.zoom * Math.exp(-e.deltaY * 0.001)));
  drawModel(canvas, state);
};
load();
const resize = new ResizeObserver(() => {
  render3D();
  showSection();
});
resize.observe(canvas);
resize.observe($('plan'));
