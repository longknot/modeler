const el = (id) => document.getElementById(id);
const canvas = el('result');
let stage;
let yaw;
let pitch;
function drawModel() {
  draw(canvas, stage.faces, yaw, pitch, el('edges').checked);
}
function reset() {
  yaw = 0.34;
  pitch = 0.24;
  drawModel();
}
function select(id) {
  stage = stages[id];
  history.replaceState(null, '', `#${id}`);
  for (const key of Object.keys(stages)) el(key).setAttribute('aria-pressed', String(id === key));
  el('volume').textContent = stage.total;
  el('solids').textContent = stage.solids;
  el('shells').textContent = stage.volumes.length;
  el('cavities').textContent = stage.volumes.length - stage.solids;
  const terms = stage.volumes.map((v, i) => (i === 0 ? v : v > 0 ? ` + ${v}` : ` − ${-v}`));
  el('formula').textContent = `${terms.join('')} = ${stage.total} units³`;
  el('solids').nextSibling.textContent = stage.solids === 1 ? ' solid' : ' solids';
  el('cavities').nextSibling.textContent =
    stage.volumes.length - stage.solids === 1 ? ' cavity' : ' cavities';
  el('note').textContent = {
    hollow: 'An enclosed void adds a second shell to one solid.',
    island: 'The orange cube sits entirely inside the void.',
    nested: 'Each solid now has an outer wall and a sealed cavity.',
  }[id];
  for (const [i, name] of ['full', 'half'].entries()) {
    el(name).href = `data:model/gltf-binary;base64,${stage.files[i]}`;
    el(name).download = `${id}-${name}.glb`;
  }
  draw(el('slice'), stage.section, 0, 0, el('edges').checked);
  reset();
}
for (const id of Object.keys(stages)) el(id).onclick = () => select(id);
el('reset').onclick = reset;
el('edges').onchange = () => {
  drawModel();
  draw(el('slice'), stage.section, 0, 0, el('edges').checked);
};
function rotate(dx, dy) {
  yaw += dx;
  pitch = Math.max(-1.57, Math.min(1.57, pitch + dy));
  drawModel();
}
let last;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  last = e;
};
canvas.onpointermove = (e) => {
  if (!last || !canvas.hasPointerCapture(e.pointerId)) return;
  rotate((last.clientX - e.clientX) / 120, (e.clientY - last.clientY) / 120);
  last = e;
};
canvas.onlostpointercapture = () => {
  last = null;
};
canvas.onkeydown = (e) => {
  const delta = {
    ArrowLeft: [-0.15, 0],
    ArrowRight: [0.15, 0],
    ArrowUp: [0, 0.15],
    ArrowDown: [0, -0.15],
  }[e.key];
  if (delta) {
    e.preventDefault();
    rotate(...delta);
  }
};
const initial = location.hash.slice(1);
select(Object.hasOwn(stages, initial) ? initial : 'nested');
