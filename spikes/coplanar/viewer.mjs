const el = (id) => document.getElementById(id);
const canvas = el('result');
const examples = el('examples');
const format = (v) => String(Number(v.toFixed(4)));
const operations = ['intersect', 'union', 'difference'];
let op = 'difference';
let faces = [];
let yaw = 0.48;
let pitch = 1;
function drawContacts({ faces, contacts }) {
  const panel = el('plane');
  const screen = draw(panel, faces, yaw, pitch, el('edges').checked);
  const ctx = panel.getContext('2d');
  ctx.lineCap = 'round';
  for (const line of contacts) {
    const [[x, y], [u, v] = [x, y]] = line.map(screen);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    for (const [color, width] of [
      ['#fff', 18],
      ['#fc325e', 12],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = line.length === 1 ? width * 1.6 : width;
      ctx.stroke();
    }
  }
}
function modelFaces(glb) {
  return decode(glb).faces.map(([color, ...points]) => [
    color,
    ...points.map(([x, y, z]) => [x, z, -y]),
  ]);
}
const drilled = modelFaces(data.through.results.difference.glb);
function drawModel() {
  const { top } = data[examples.value];
  if (top.contacts) drawContacts(top);
  if (top.previous) draw(el('plane'), drilled, yaw, pitch, el('edges').checked);
  if (faces.length) draw(canvas, faces, yaw, pitch, el('edges').checked);
  else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}
function select() {
  const id = examples.value;
  const { top, results, opposed } = data[id];
  const { glb, volume, loops, issue } = results[op];
  // The vase viewer rotates Y up. Restore the plate's MDG axes.
  faces = glb ? modelFaces(glb) : [];
  for (const key of operations) el(key).setAttribute('aria-pressed', String(op === key));
  el('volume').textContent = issue ? '—' : format(volume);
  el('count').textContent = issue ? '—' : faces.length;
  el('loops').textContent = issue ? '—' : loops;
  el('loops').nextSibling.textContent = loops === 1 ? ' seam loop' : ' seam loops';
  el('areaStat').hidden = el('shared').hidden = !!top.contacts || !!top.previous;
  el('marker').hidden = !top.contacts;
  el('subject').textContent = id === 'mixed' ? 'Fork' : 'Plate';
  el('caption').textContent = top.contacts
    ? 'Inputs · contact highlighted'
    : `Input faces on ${top.plane} · ${opposed ? 'opposite' : 'aligned'} normals`;
  el('empty').textContent = issue ?? 'No enclosed volume';
  el('empty').hidden = !!glb;
  const download = el('download');
  download.hidden = !glb;
  if (glb) {
    download.href = `data:model/gltf-binary;base64,${glb}`;
    download.download = `${id}-${op}.glb`;
  } else download.removeAttribute('href');
  if (top.previous) {
    el('caption').textContent = 'First cut · through bore';
    el('loops').textContent = results[op].exactCount;
    el('loops').nextSibling.textContent = ' triangles before rounding';
    el('note').textContent = {
      intersect: 'The second cutter overlaps the plate in a ring around the existing hole.',
      difference:
        'The second cutter widens the top of the bore. The lower opening keeps its original radius.',
      union: 'The second cylinder fills the upper part of the bore, leaving a recess underneath.',
    }[op];
  } else if (top.contacts) {
    el('note').textContent = {
      intersect:
        id === 'mixed'
          ? 'Only the left arm encloses part of the wedge. The right edge adds no volume.'
          : 'The solids touch without enclosing any common volume.',
      union:
        id === 'point'
          ? 'Two shells would meet at a single vertex. The union is rejected.'
          : 'Four faces would meet at the highlighted edge. The union is rejected.',
      difference:
        id === 'mixed'
          ? 'The wedge cuts the left arm. The right arm stays intact where the tip touches it.'
          : 'The tool removes no material. The plate stays intact.',
    }[op];
  } else {
    el('area').textContent = format(top.area);
    el('note').textContent = (
      opposed
        ? {
            intersect: 'The solids touch at a face. Their common region has zero thickness.',
            union: 'The shared face becomes an interior wall, so the union removes it.',
            difference: 'B touches A from outside. The subtraction keeps the entire face of A.',
          }
        : {
            intersect:
              'Both solids end at the same plane. The intersection keeps one copy of the shared patch.',
            union:
              'The shared patch stays on the exterior. A supplies its color and surface attributes.',
            difference: {
              same: 'B fills all of A. Every shared face disappears.',
              flipped: 'The diagonals cross, but the solids coincide. The difference is empty.',
              overlap:
                'Removing the shared patch opens the corner. The two orange walls come from B.',
              blind:
                'The shared cap disappears. The reversed walls and floor of B line the recess.',
              through: 'Both caps disappear. The reversed wall of B joins the two openings.',
            }[id],
          }
    )[op];
    draw(el('plane'), top.faces, 0, Math.PI / 2, true);
  }
  drawModel();
}
for (const [id, { title }] of Object.entries(data)) examples.add(new Option(title, id));
for (const key of operations)
  el(key).onclick = () => {
    op = key;
    select();
  };
examples.onchange = select;
el('edges').onchange = drawModel;
el('reset').onclick = () => {
  yaw = 0.48;
  pitch = 1;
  drawModel();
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
examples.value = Object.hasOwn(data, initial) ? initial : 'blind';
select();
