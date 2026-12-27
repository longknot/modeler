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
  const color = doc.materials[group.material].pbrMetallicRoughness.baseColorFactor[0] > 0.5 ? 1 : 0;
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
const cap = faces.filter((t) => t[0] === 1);
const corners = new Set(cap.flatMap((t) => t.slice(1).map((p) => p.join())));
const el = (id) => document.getElementById(id);
const canvas = el('result');
el('segments').textContent = corners.size;
el('volume').textContent = volume.toFixed(6);
el('triangles').textContent = faces.length.toLocaleString('en-US');
el('download').href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
let yaw;
let pitch;
function show(x, y) {
  yaw = x;
  pitch = Math.max(-1.57, Math.min(1.57, y));
  draw(canvas, faces, yaw, pitch, el('edges').checked);
}
function reset() {
  show(0.68, 0.32);
}
function update() {
  draw(el('slices'), cap, 0, 0, el('edges').checked);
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
reset();
draw(el('slices'), cap, 0, 0, false);
