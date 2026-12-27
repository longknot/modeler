function preview({ a, examples, source }) {
  const el = (id) => document.getElementById(id);
  const svg = el('drawing');
  const selector = el('example');
  for (const [id, item] of Object.entries(examples)) selector.add(new Option(item.title, id));
  if (location.hash === '#tilted') selector.value = 'tilted';
  let mode = 'cut';
  let yaw;
  let pitch;
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const minus = (a, b) => a.map((x, i) => x - b[i]);
  const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
  function draw() {
    const item = examples[selector.value];
    const mesh = mode === 'a' ? a : item[mode];
    el('count').textContent = mesh.faces.length;
    el('volume').textContent = Number(mesh.volume.toFixed(6));
    el('points').textContent = mesh.vertices.length;
    const { sin, cos } = Math;
    const eye = [sin(yaw) * cos(pitch), -cos(yaw) * cos(pitch), sin(pitch)];
    const right = [cos(yaw), sin(yaw), 0];
    const up = cross(eye, right);
    const x = mesh.vertices.map((p) => dot(p, right));
    const y = mesh.vertices.map((p) => -dot(p, up));
    const span = (v) => Math.max(...v) - Math.min(...v);
    const center = (v) => (Math.max(...v) + Math.min(...v)) / 2;
    const scale = Math.min(620 / span(x), 352 / span(y));
    const points = x.map((u, i) =>
      [360 + scale * (u - center(x)), 205 + scale * (y[i] - center(y))]
        .map((v) => v.toFixed(3))
        .join(','),
    );
    // For a convex shell the front-facing triangles do not overlap.
    const paths = [];
    for (const [i, j, k, id] of mesh.faces) {
      const v = mesh.vertices;
      const n = cross(minus(v[j], v[i]), minus(v[k], v[i]));
      if (dot(n, eye) <= 0) continue;
      const light = 0.62 + (0.42 * dot(n, [-0.42, -0.45, 0.78])) / Math.hypot(...n);
      const color = `rgb(${mesh.colors[id].map((c) => Math.round(255 * Math.sqrt(c) * light)).join(',')})`;
      const stroke = el('edges').checked ? '#081f2ac0' : color;
      paths.push(
        `<polygon points="${points[i]} ${points[j]} ${points[k]}" fill="${color}" stroke="${stroke}" stroke-linejoin="round" stroke-width="1.15"/>`,
      );
    }
    svg.innerHTML = paths.join('');
  }
  function choose() {
    const example = examples[selector.value];
    el('sources').textContent =
      `A  /  Banded block\n\n${source}\nB  /  ${example.title}\n\n${example.mdg}`;
    el('note').textContent =
      selector.value === 'tilted'
        ? 'The purple block rotates 27° around X and 31° around Y. Its six planes come from the original profile and placements. Both meshes enclose the same volume.'
        : 'Blue and teal come from the block. The orange faces come from the cutter. Each GLB contains the cut with materials.';
    el('download').href = `data:model/gltf-binary;base64,${example.file}`;
    el('download').download = `${selector.value}.glb`;
    draw();
  }
  for (const btn of document.querySelectorAll('[data-mode]'))
    btn.onclick = () => {
      mode = btn.dataset.mode;
      for (const b of document.querySelectorAll('[data-mode]'))
        b.setAttribute('aria-pressed', String(b === btn));
      draw();
    };
  selector.onchange = choose;
  el('edges').onchange = draw;
  function reset() {
    yaw = 0.37;
    pitch = 0.47;
    draw();
  }
  el('reset').onclick = reset;
  function rotate(dx, dy) {
    yaw += dx;
    pitch = Math.max(-1.54, Math.min(1.54, pitch + dy));
    draw();
  }
  let last;
  svg.onpointerdown = (e) => {
    last = e;
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = (e) => {
    if (!last || !svg.hasPointerCapture(e.pointerId)) return;
    rotate((last.clientX - e.clientX) / 100, (e.clientY - last.clientY) / 100);
    last = e;
  };
  svg.onlostpointercapture = () => {
    last = null;
  };
  svg.onkeydown = (e) => {
    const step = {
      ArrowLeft: [-0.14, 0],
      ArrowRight: [0.14, 0],
      ArrowUp: [0, 0.14],
      ArrowDown: [0, -0.14],
    }[e.key];
    if (step) {
      e.preventDefault();
      rotate(...step);
    }
  };
  reset();
  choose();
}
preview(data);
