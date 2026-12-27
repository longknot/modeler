const views = {
  'vase-cut': [
    [0.68, 0.32],
    [0, 0],
    'Front section',
    'The cut sits 0.1171875 units in front of the axis.',
  ],
  horizontal: [
    [0.48, 0.67],
    [0, Math.PI / 2],
    'Section from above',
    'The cut at y = 1 exposes the wall and keeps the floor.',
  ],
  upper: [
    [0.48, -1.12],
    [0, -Math.PI / 2],
    'Section from below',
    'The opening runs through the neck and the cut.',
  ],
  oblique: [
    [0.93, 0.45],
    [-Math.PI / 2, Math.atan(4)],
    'Section normal to the cut',
    'The plane rises one unit for every four along X.',
  ],
  cylinder: [
    [1.21, 0.36],
    [0.74, 0.4],
    'Near plug · detail',
    'The cylinder intersects the near and far walls separately.',
  ],
  difference: [
    [0.08, 0.06],
    [0.6, 0.32],
    'Inside the bore · near wall',
    'Subtracting the cylinder opens both walls. Orange shows the bore lining.',
  ],
  union: [
    [1.01, 0.3],
    [1.32, 0.22],
    'Exposed cylinder surfaces',
    'The bar extends through the vase and bridges its hollow interior.',
  ],
  crossed: [
    [1.02, 0.37],
    [1.02 + Math.PI, -0.37],
    'Opposite side',
    'The second vase lies on its side, rotated 90° about X.',
  ],
};
const el = (id) => document.getElementById(id);
const canvas = el('result');
let faces;
let detail;
let preset;
let angle;
function select() {
  const mode = el('cut').value;
  const mesh = decode(cuts[mode].glb);
  el('genus').textContent = cuts[mode].genera.join(', ');
  faces = mesh.faces;
  detail =
    mode === 'difference'
      ? faces.filter((t) => t[0] === 1 && t[1][1] < 0)
      : mode === 'cylinder'
        ? faces.filter((t) => t[1][1] < 0)
        : mode === 'crossed'
          ? faces
          : faces.filter((t) => t[0] === 1);
  const [primary, secondary, label, note] = views[mode];
  preset = primary;
  angle = secondary;
  el('label').textContent = el('cut').selectedOptions[0].textContent;
  el('section').textContent = label;
  el('material').textContent =
    mode === 'crossed' ? 'Second vase' : mode === 'union' ? 'Cylinder' : 'Cut surface';
  el('note').textContent = note;
  el('loops').textContent = mesh.loops;
  el('segments').textContent = mesh.segments;
  el('volume').textContent = mesh.volume.toFixed(6);
  el('triangles').textContent = faces.length.toLocaleString('en-US');
  const link = el('download');
  if (link.href) URL.revokeObjectURL(link.href);
  link.href = URL.createObjectURL(new Blob([mesh.bytes], { type: 'model/gltf-binary' }));
  link.download = `${mode}.glb`;
  [yaw, pitch] = preset;
  update();
}
let yaw;
let pitch;
function show(x, y) {
  yaw = x;
  pitch = Math.max(-1.57, Math.min(1.57, y));
  draw(canvas, faces, yaw, pitch, el('edges').checked);
}
function reset() {
  show(...preset);
}
function update() {
  const context = el('cut').value === 'difference' ? faces : detail;
  draw(el('slices'), context, ...angle, el('edges').checked, detail);
  show(yaw, pitch);
}
el('edges').onchange = update;
el('front').onclick = () => show(0, 0);
el('back').onclick = () => show(Math.PI, 0.25);
el('reset').onclick = reset;
let last;
canvas.onpointerdown = (e) => {
  last = e;
  canvas.setPointerCapture(e.pointerId);
};
let pending = false;
canvas.onpointermove = (e) => {
  if (!last || !canvas.hasPointerCapture(e.pointerId)) return;
  yaw += (last.clientX - e.clientX) / 125;
  pitch += (e.clientY - last.clientY) / 125;
  last = e;
  if (!pending) {
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      show(yaw, pitch);
    });
  }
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
    show(yaw + step[0], pitch + step[1]);
  }
};
el('cut').onchange = () => {
  history.replaceState(null, '', `#${el('cut').value}`);
  select();
};
const initial = location.hash.slice(1);
if (Object.hasOwn(views, initial)) el('cut').value = initial;
select();
