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
  crossed: [
    [1.02, 0.37],
    [1.02 + Math.PI, -0.37],
    'Opposite side',
    'The second vase lies on its side, rotated 90° about X.',
  ],
};
function decode(glb) {
  // Read the indexed buffers of this embedded Modeler export directly.
  const bytes = Uint8Array.from(atob(glb), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const length = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const start = 28 + length;
  const position = doc.accessors[0];
  const records = doc.bufferViews[position.bufferView];
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const offset = start + (records.byteOffset ?? 0) + i * records.byteStride;
    const coord = (k) => view.getFloat32(offset + 4 * k, true);
    return [coord(0), -coord(2), coord(1)];
  });
  const faces = [];
  let volume = 0;
  for (const group of doc.meshes[0].primitives) {
    const accessor = doc.accessors[group.indices];
    const offset =
      start + (doc.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const index = new Uint32Array(bytes.buffer, offset, accessor.count);
    const color =
      doc.materials[group.material].pbrMetallicRoughness.baseColorFactor[0] > 0.5 ? 1 : 0;
    for (let i = 0; i < index.length; i += 3) {
      const a = vertices[index[i]];
      const b = vertices[index[i + 1]];
      const c = vertices[index[i + 2]];
      faces.push([color, a, b, c]);
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  }
  // The boundary of the orange triangles is the actual seam. A nonplanar
  // cutter can also contribute vertices in the interior of its surface.
  const edges = new Map();
  for (const [color, a, b, c] of faces) {
    if (!color) continue;
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const pair = [u.join(), v.join()].sort();
      const id = pair.join('/');
      if (!edges.delete(id)) edges.set(id, pair);
    }
  }
  const adj = new Map();
  for (const [a, b] of edges.values()) {
    for (const [u, v] of [
      [a, b],
      [b, a],
    ]) {
      if (!adj.has(u)) adj.set(u, []);
      adj.get(u).push(v);
    }
  }
  let loops = 0;
  const seen = new Set();
  for (const v of adj.keys()) {
    if (seen.has(v)) continue;
    loops++;
    const stack = [v];
    while (stack.length) {
      const u = stack.pop();
      if (seen.has(u)) continue;
      seen.add(u);
      stack.push(...adj.get(u));
    }
  }
  return { faces, volume, bytes, segments: edges.size, loops };
}
const el = (id) => document.getElementById(id);
const canvas = el('result');
let faces;
let detail;
let preset;
let angle;
function select() {
  const mode = el('cut').value;
  const mesh = decode(cuts[mode]);
  faces = mesh.faces;
  detail =
    mode === 'cylinder'
      ? faces.filter((t) => t[1][1] < 0)
      : mode === 'crossed'
        ? faces
        : faces.filter((t) => t[0] === 1);
  const [primary, secondary, label, note] = views[mode];
  preset = primary;
  angle = secondary;
  el('label').textContent = el('cut').selectedOptions[0].textContent;
  el('section').textContent = label;
  el('material').textContent = mode === 'crossed' ? 'Second vase' : 'Cut surface';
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
  draw(el('slices'), detail, ...angle, el('edges').checked);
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
