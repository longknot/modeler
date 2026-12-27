const el = (id) => document.getElementById(id);
const canvas = el('result');
const examples = el('examples');
const format = (v) => String(Number(v.toFixed(4)));
const operations = ['intersect', 'union', 'difference'];
let op = 'difference';
let faces = [];
let yaw = 0.48;
let pitch = 1;
function drawModel() {
  if (faces.length) draw(canvas, faces, yaw, pitch, el('edges').checked);
  else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}
function select() {
  const id = examples.value;
  const { top, results, opposed } = data[id];
  const { glb, volume, loops } = results[op];
  // The vase viewer rotates Y up. Restore the plate's MDG axes.
  faces = glb
    ? decode(glb).faces.map(([color, ...points]) => [
        color,
        ...points.map(([x, y, z]) => [x, z, -y]),
      ])
    : [];
  for (const key of operations) el(key).setAttribute('aria-pressed', String(op === key));
  el('volume').textContent = format(volume);
  el('count').textContent = faces.length;
  el('loops').textContent = loops;
  el('loops').nextSibling.textContent = loops === 1 ? ' seam loop' : ' seam loops';
  el('area').textContent = format(top.area);
  el('axis').textContent = top.plane;
  el('direction').textContent = opposed ? 'opposite' : 'aligned';
  el('empty').hidden = !!glb;
  const download = el('download');
  download.hidden = !glb;
  if (glb) {
    download.href = `data:model/gltf-binary;base64,${glb}`;
    download.download = `${id}-${op}.glb`;
  } else download.removeAttribute('href');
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
            blind: 'The shared cap disappears. The reversed walls and floor of B line the recess.',
            through: 'Both caps disappear. The reversed wall of B joins the two openings.',
          }[id],
        }
  )[op];
  draw(el('plane'), top.faces, 0, Math.PI / 2, true);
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

examples.value = 'blind';
select();
