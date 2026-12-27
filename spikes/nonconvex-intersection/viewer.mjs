const el = (id) => document.getElementById(id);
const select = el('case');
for (const [id, item] of Object.entries(data.cases)) select.add(new Option(item.title, id));
let yaw;
let pitch;
let operand = 0;
function render() {
  const item = data.cases[select.value];
  draw(
    el('source'),
    [...item.kept, ...item.discarded].filter((t) => t[0] % 2 === operand),
    yaw,
    pitch,
    el('edges').checked,
  );
  draw(el('result'), item.kept, yaw, pitch, el('edges').checked);
}
function choose() {
  const item = data.cases[select.value];
  el('parts').textContent = item.parts.length;
  el('unit').textContent = item.parts.length === 1 ? 'solid' : 'solids';
  el('volume').textContent = item.parts.reduce((s, x) => s + x, 0);
  el('triangles').textContent = item.kept.length;
  el('loops').textContent = item.loops;
  el('genus').textContent = item.genera.join(', ');
  el('breakdown').textContent =
    item.parts.length === 1
      ? 'One watertight shell'
      : `Two watertight shells · ${item.parts.join(' + ')} units³`;
  el('download').href = `data:model/gltf-binary;base64,${item.glb}`;
  el('download').download = `${select.value}.glb`;
  el('mdg').textContent = `A  /  Fork\n\n${data.fork}\nB  /  Cutter\n\n${item.source}`;
  reset();
}
for (const [i, id] of ['fork', 'bar'].entries())
  el(id).onclick = () => {
    operand = i;
    el('fork').setAttribute('aria-pressed', String(!i));
    el('bar').setAttribute('aria-pressed', String(!!i));
    render();
  };
function reset() {
  const perforated = data.cases[select.value].genera.some(Boolean);
  yaw = perforated ? 0.15 : 0.43;
  pitch = perforated ? 1.34 : 0.92;
  render();
}
function rotate(x, y) {
  yaw += x;
  pitch = Math.max(-1.57, Math.min(1.57, pitch + y));
  render();
}
for (const canvas of document.querySelectorAll('canvas')) {
  let last;
  canvas.onpointerdown = (e) => {
    last = e;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!last || !canvas.hasPointerCapture(e.pointerId)) return;
    rotate((last.clientX - e.clientX) / 125, (e.clientY - last.clientY) / 125);
    last = e;
  };
  canvas.onlostpointercapture = () => {
    last = null;
  };
  canvas.onkeydown = (e) => {
    const step = {
      ArrowLeft: [-0.15, 0],
      ArrowRight: [0.15, 0],
      ArrowUp: [0, 0.15],
      ArrowDown: [0, -0.15],
    }[e.key];
    if (step) {
      e.preventDefault();
      rotate(...step);
    }
  };
}
select.onchange = () => {
  history.replaceState(null, '', `#${select.value}`);
  choose();
};
el('edges').onchange = render;
el('reset').onclick = reset;
const initial = location.hash.slice(1);
if (Object.hasOwn(data.cases, initial)) select.value = initial;
choose();
