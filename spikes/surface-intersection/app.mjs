import { download, reconstruction } from './export.mjs';
import { sample } from './frames.mjs';
import { intersect, mesh } from './intersect.mjs';
import { examples, geometry, source } from './models.mjs';
import { draw, plot, rider } from './view.mjs';
const $ = (id) => document.getElementById(id);
const buttons = (id) => Array.from($(id).querySelectorAll('button'));
const canvas = $('solid');
const home = () =>
  $('example').value === 'Offset pipes'
    ? { yaw: 0.29, pitch: 0.33, zoom: 1 }
    : { yaw: 0.65, pitch: 0.42, zoom: 1 };
const state = {};
const methods = {
  surface: 'Local Y follows the first surface normal. Swap the inputs to follow the other surface.',
  bisector: 'Local Y bisects both surface normals. Try a weld along the junction of two pipes.',
  transport:
    'Carry the frame through each bend with minimal rotation, then distribute any closing twist around the loop.',
};
let models;
let output;
let request;
let drag;
let playing = false;
let previous;
function slider(parent, title, id, object, key, min, max, step, unit, onChange) {
  const label = document.createElement('label');
  label.className = 'slider';
  label.innerHTML = `${title}<input id="${id}" type="range" min="${min}" max="${max}" step="${step}" aria-label="${id}"><output></output>`;
  const input = label.querySelector('input');
  const sync = () => {
    input.value = object[key];
    input.nextElementSibling.value = Number(object[key].toFixed(3)) + unit;
  };
  input.oninput = () => {
    object[key] = input.valueAsNumber;
    sync();
    onChange();
  };
  sync();
  parent.append(label);
}
function controls() {
  for (const [i, obj] of models.entries()) {
    const id = 'AB'[i];
    const box = $(id);
    $(`name${id}`).textContent = `${id} · ${obj.kind}`;
    box.innerHTML = `<h2><span class="legend ${id.toLowerCase()}">${id} · ${obj.kind}</span><button>Reset pose</button></h2><div class="fields"></div>`;
    box.querySelector('button').onclick = () => {
      Object.assign(obj, obj.initial);
      controls();
      solve();
    };
    const fields = box.querySelector('.fields');
    const moved = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(solve);
    };
    for (const axis of 'xyz') {
      const name = axis.toUpperCase();
      slider(fields, name, id + name, obj, axis, -2.5, 2.5, 0.01, '', moved);
      slider(fields, `R${name}`, `${id}R${name}`, obj, `r${axis}`, -180, 180, 1, '°', moved);
    }
    slider(fields, 'Size', `${id}scale`, obj, 's', 0.3, 1.6, 0.01, '', moved);
  }
}
function reset() {
  pause();
  models = examples[$('example').value].map((initial) => ({ ...initial, initial }));
  Object.assign(state, {
    active: 0,
    view: home(),
    mode: 'bisector',
    type: 'Weld',
    radius: 0.047,
    steps: 48,
    showFrames: true,
    opacity: 65,
    isolate: false,
    time: 0,
  });
  $('axes').checked = true;
  $('opacity').value = 65;
  $('isolate').checked = false;
  $('sampling').replaceChildren();
  slider($('sampling'), 'Steps', 'steps', state, 'steps', 12, 120, 4, '', rebuild);
  slider($('sampling'), 'Radius', 'radius', state, 'radius', 0.015, 0.095, 0.001, '', rebuild);
  controls();
  solve();
}
const cache = new WeakMap();
function operand(o) {
  const src = source(o);
  if (cache.get(o)?.src !== src) cache.set(o, { src, body: mesh(geometry(src)) });
  return cache.get(o).body;
}
function solve() {
  state.bodies = models.map(operand);
  const result = intersect(...state.bodies);
  state.result = result;
  const { curves } = result;
  if (state.active >= curves.length) state.active = 0;
  const select = $('curve');
  select.replaceChildren();
  if (!curves.length) select.add(new Option('No curves', ''));
  for (const [i, c] of curves.entries())
    select.add(
      new Option(`${c.closed ? 'Loop' : 'Arc'} ${i + 1} · ${c.length.toFixed(3)} units`, String(i)),
    );
  select.selectedIndex = state.active;
  select.disabled = !curves.length;
  rebuild();
}
function rebuild() {
  const { curves, branches, contacts, patches, tests } = state.result;
  const curve = curves[state.active];
  for (const el of buttons('types'))
    el.setAttribute('aria-pressed', String(el.textContent === state.type));
  for (const el of buttons('modes'))
    el.setAttribute('aria-pressed', String(el.dataset.mode === state.mode));
  $('explanation').textContent = methods[state.mode];
  state.part = null;
  state.track = null;
  output = '';
  let error = '';
  if (curve) {
    try {
      state.track = sample(curve, state.steps, state.mode);
      state.part = mesh(geometry(reconstruction(state.track, state.type, state.radius)));
      output = download(models, state.track, state.type, state.radius);
    } catch (e) {
      error = e.message;
    }
  }
  const t = state.track;
  if (!t) pause();
  $('save').disabled = !output;
  $('play').disabled = !t;
  $('progress').disabled = !t;
  $('isolate').disabled = !state.part;
  const max = t ? Math.max(...t.roll.map(Math.abs)) : 0;
  $('roll').textContent = t ? `Peak ${max.toFixed(2)}°` : '—';
  $('correction').textContent = !t
    ? 'No sampled curve'
    : state.mode === 'transport' && t.closed
      ? `Closing correction ${t.correction.toFixed(2)}° over ${t.steps} intervals`
      : `${t.closed ? t.steps : t.steps + 1} placements · ${t.closed ? 'closed seam' : 'open endpoints'}`;
  const stats = [
    [curves.length, 'curves'],
    [branches.length, 'junctions'],
    [contacts.length, 'touches'],
    [tests.toLocaleString('en-US'), 'triangle pairs'],
  ];
  $('stats').innerHTML = stats
    .map(
      ([value, label]) =>
        `<span><b>${value}</b> ${value === 1 ? label.slice(0, -1).replace('touche', 'touch') : label}</span>`,
    )
    .join('');
  const message =
    error ||
    (patches
      ? 'Surfaces share a patch. Move one object to obtain a unique curve.'
      : branches.length
        ? 'Pink junctions mark branches. Choose an arc to follow between junctions.'
        : !curve
          ? contacts.length
            ? 'Isolated contact. There is no path to follow.'
            : 'No intersection curve. Move the surfaces closer or change their size.'
          : t?.fallback
            ? `Used a fallback up direction at ${t.fallback} samples where the requested direction was undefined.`
            : max > 45
              ? 'Sharp frame rotation. Try more samples or minimum twist.'
              : curves.length > 1
                ? 'The other curves appear in white. Select a different component to reconstruct it independently.'
                : 'Gold follows the intersection. Isolate the seam to inspect the reconstruction, or play the blue rider.');
  $('note').textContent = message;
  $('note').classList.toggle('warn', !!error || !curve || max > 45);
  const vec = (v) => v.map((x) => x.toFixed(4)).join(' ');
  $('info').textContent = t
    ? t.frames.map((f, i) => `${i}   P  ${vec(f.p)}    Y  ${vec(f.y)}    Z  ${vec(f.z)}`).join('\n')
    : message;
  $('code').textContent = output;
  render();
}
function overlay() {
  $('progress').value = state.time;
  $('elapsed').textContent = `${(state.time * 4).toFixed(2)} s`;
  rider($('rider'), state);
  plot($('plot'), state.track, state.time);
}
function render() {
  draw(canvas, state);
  overlay();
}
function pause() {
  playing = false;
  $('play').textContent = '▶';
  $('play').setAttribute('aria-label', 'Play');
}
let tick;
function animate(now) {
  if (!playing) return;
  state.time += (now - previous) / 4000;
  previous = now;
  if (state.time >= 1) {
    if (state.track.closed) state.time %= 1;
    else {
      state.time = 1;
      pause();
    }
  }
  overlay();
  if (playing) tick = requestAnimationFrame(animate);
}
$('play').onclick = () => {
  cancelAnimationFrame(tick);
  if (playing) {
    pause();
    return;
  }
  if (state.time >= 1) state.time = 0;
  playing = true;
  previous = performance.now();
  $('play').textContent = 'Ⅱ';
  $('play').setAttribute('aria-label', 'Pause');
  tick = requestAnimationFrame(animate);
};
$('progress').oninput = (e) => {
  pause();
  state.time = e.target.valueAsNumber;
  overlay();
};
$('curve').onchange = (e) => {
  state.active = e.target.selectedIndex;
  state.time = 0;
  rebuild();
};
$('opacity').oninput = (e) => {
  state.opacity = e.target.valueAsNumber;
  render();
};
$('axes').onchange = (e) => {
  state.showFrames = e.target.checked;
  render();
};
$('isolate').onchange = (e) => {
  state.isolate = e.target.checked;
  state.view.zoom = 1;
  render();
};
$('home').onclick = () => {
  state.view = home();
  render();
};
$('reset').onclick = reset;
$('swap').onclick = () => {
  models.reverse();
  state.time = 0;
  controls();
  solve();
};
for (const el of buttons('types'))
  el.onclick = () => {
    state.type = el.textContent;
    rebuild();
  };
for (const el of buttons('modes'))
  el.onclick = () => {
    state.mode = el.dataset.mode;
    rebuild();
  };
$('save').onclick = () => {
  try {
    geometry(output);
  } catch (e) {
    $('note').textContent = `Export paused. ${e.message}`;
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([output], { type: 'text/plain' }));
  link.download = `intersection-${state.type.toLowerCase()}-${state.active + 1}.mdg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
canvas.onpointerdown = (e) => {
  if (drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ...state.view };
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  state.view.yaw = drag.yaw - (e.clientX - drag.x) * 0.011;
  state.view.pitch = Math.max(-1.55, Math.min(1.55, drag.pitch + (e.clientY - drag.y) * 0.011));
  render();
};
canvas.onlostpointercapture = () => {
  drag = null;
};
canvas.onwheel = (e) => {
  e.preventDefault();
  state.view.zoom = Math.max(0.5, Math.min(3, state.view.zoom * Math.exp(-e.deltaY * 0.001)));
  render();
};
for (const name of Object.keys(examples)) $('example').add(new Option(name, name));
$('example').onchange = reset;
reset();
const observer = new ResizeObserver(render);
observer.observe(canvas);
observer.observe($('plot'));
