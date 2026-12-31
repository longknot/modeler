import { compileModel } from './dist/probe.mjs';
import { linkage } from './linkage.mjs';

function ok(r) {
  if (!r.ok) throw Error(r.diagnostics[0].message);
  return r.value ?? r.model;
}
const model = ok(compileModel(linkage));
const driver = ok(model.track('DRIVER'));
const slider = ok(model.track('SLIDER'));

function mount(title, start) {
  const panel = document.querySelector('template').content.firstElementChild.cloneNode(true);
  document.querySelector('section').append(panel);
  panel.querySelector('span').textContent = title;
  const element = panel.querySelector('canvas');
  const view = ok(model.attach({ element }));
  const inputs = [...panel.querySelectorAll('input')];
  inputs.forEach((input, i) => {
    input.value = start[i];
  });
  const outputs = panel.querySelectorAll('output');
  const guides = panel.querySelectorAll('line');
  const joints = panel.querySelectorAll('circle');
  const rod = panel.querySelector('path');

  function guide(line, from, to) {
    const a = view.project(from);
    const b = view.project(to);
    for (const [key, value] of Object.entries({ x1: a.x, x2: b.x, y1: a.y, y2: b.y }))
      line.setAttribute(key, value);
  }
  function draw() {
    const [time, angle, Lift] = inputs.map((input) => input.valueAsNumber);
    const theta = (angle * Math.PI) / 180;
    view.seek(time);
    view.setCamera({
      position: [4.1 * Math.sin(theta), 0.4, 4.1 * Math.cos(theta)],
      target: [0, 0, 0],
    });
    view.setLiveParams({ Lift });
    outputs[0].value = `${time.toFixed(3)} s`;
    outputs[1].value = `${angle}°`;
    outputs[2].value = Lift.toFixed(2);
    guide(guides[0], [-2, 0, 0], [0.15, 0, 0]);
    guide(guides[1], [0, -0.8, 0], [0, 0.8, 0]);
    guide(guides[2], [1, -1, 0], [1, 1, 0]);

    // The host draws the rod from isolated track samples. Both joint
    // spheres are independently posed by the MDG scene in WebGL2.
    const a = driver.sampleTime(time).position;
    const b = slider.sampleTime(time).position;
    const points = [a, b].map((point, i) => {
      const { x, y } = view.project(point);
      joints[i].setAttribute('cx', x);
      joints[i].setAttribute('cy', y);
      return `${x} ${y}`;
    });
    rod.setAttribute('d', `M${points.join(' L')}`);
    const length = Math.hypot(...a.map((v, k) => v - b[k]));
    panel.querySelector('b').textContent = `Rod length  ${length.toFixed(4)}`;
  }
  panel.addEventListener('input', draw);
  const observer = new ResizeObserver(() => {
    view.resize(element.clientWidth, element.clientHeight, window.devicePixelRatio);
    draw();
  });
  observer.observe(element);
  draw();
  return () => {
    observer.disconnect();
    view.dispose();
  };
}

try {
  const left = mount('View A', [0, 0, 0]);
  const right = mount('View B', [0.5, -25, 0.5]);
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    left();
    right();
    model.dispose();
  });
} catch (error) {
  document.querySelector('p').textContent = `Two WebGL2 contexts are required. ${error.message}`;
  throw error;
}
