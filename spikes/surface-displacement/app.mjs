import { attachOrbitControls, createModeler } from '../../dist/modeler.es.js';
import { examples, scene } from './examples.mjs';
import { FoldError, box, join } from './joins.mjs';
import { cache } from './surface.mjs';
const $ = (id) => document.getElementById(id);
const canvas = $('model');
const surfaces = examples();
const resolve = cache();
const resources = new Map(Object.values(surfaces).map((e) => [e.material.displacement, e.image]));
const charts = box(0.16);
surfaces.edges = {
  name: 'Edges',
  color: [0.69, 0.39, 0.17],
  camera: [2.15, 2.4, 3.55],
  material: { amplitude: 0.16, subdivision: 5, interpolation: 'spline' },
  image: charts[0].image,
  second: charts[6].image,
};
let current;
let view;
let baseOnly = false;
const moves = [];
const controls = { getCamera: () => view.getCamera() };
for (const action of ['orbit', 'pan', 'zoom']) {
  controls[action] = (...args) => {
    view[action](...args);
    moves.push([action, args]);
  };
}
attachOrbitControls(controls, canvas, { invertY: true });
function resize() {
  view?.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
}
new ResizeObserver(resize).observe(canvas.parentElement);
function readout() {
  $('count').value = $('level').value;
  $('value').value = Number($('amount').value).toFixed(3);
}
// Lighting only. The exported triangles already include all relief.
function studio(example) {
  return `vec4 shadeSurface(vec4 shaded, vec3 base, vec3 n, vec3 eye) {
 vec3 l=normalize(vec3(-.84,.56,.32)), h=normalize(eye+l);
 float rough=${example.name === 'Vase' ? '0.26' : '0.75'};
 vec3 c=base;
 ${
   example.name === 'Island'
     ? `
 float y=vWorldPosition.y;
 c=mix(vec3(.016,.095,.135),vec3(.69,.46,.24),smoothstep(.004,.02,y));
 c=mix(c,vec3(.075,.29,.12),smoothstep(.022,.085,y));
 c=mix(c,vec3(.33,.31,.265),smoothstep(.16,.42,y));
 c=mix(c,vec3(.9,.95,1.),smoothstep(.44,.55,y));`
     : ''
 }
 float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
 vec3 light=vec3(1.,.92,.8)*max(dot(n,l),0.)*1.14+
 vec3(.32,.54,.88)*max(dot(n,normalize(vec3(.9,.4,-.9))),0.)*.6+
 vec3(.04,.052,.075)*(.8+.55*n.y);
 float shine=pow(max(dot(h,n),0.),mix(100.,12.,rough))*pow(1.-rough,3.);
 return vec4(pow(c*light+vec3(shine)+rim*vec3(.04,.065,.09),vec3(.4545)),1.);
}`;
}
function refresh() {
  readout();
  const m = {
    ...current.material,
    amplitude: baseOnly ? 0 : Number($('amount').value),
    subdivision: Number($('level').value),
    interpolation: $('filter').value,
  };
  $('base').setAttribute('aria-pressed', String(baseOnly));
  $('base').textContent = baseOnly ? 'Show relief' : 'Show base';
  let output;
  const t = performance.now();
  try {
    output =
      current === surfaces.edges
        ? join(box(m.amplitude), m.subdivision, m.interpolation, $('policy').value)
        : resolve(current.base, resources, m, $('mode').value);
  } catch (error) {
    if (!(error instanceof FoldError)) throw error;
    setFailure(true);
    $('code').textContent = 'No valid mesh to measure.';
    $('stats').textContent = '';
    return;
  }
  const { mesh, stats } = output;
  const elapsed = performance.now() - t;
  view?.dispose();
  view = createModeler({
    element: canvas,
    meshes: { Relief: mesh },
    surfaceShader: studio(current),
  });
  resize();
  const result = view.compile(scene(current, true));
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  view.batch(() => {
    for (const [action, args] of moves) view[action](...args);
  });
  $('stats').textContent =
    `${(mesh.positions.length / 9).toLocaleString('en-US')} triangles  ·  ${elapsed.toFixed(1)} ms CPU`;
  $('code').textContent = stats
    ? `Unmatched edges   ${stats.unmatched}
Max gap           ${stats.gap.toFixed(4)}
Height error      ${stats.error.toFixed(4)}
Compatible error  ${stats.compatibleError.toFixed(4)}
Fallbacks         ${stats.fallbacks}

Top · two relief maps
Front · repeating UVs`
    : `MATERIAL ${current.name} {
  displacement "${m.displacement}"
  amplitude ${m.amplitude}
  midpoint ${m.midpoint}
  subdivision ${m.subdivision}
  interpolation ${m.interpolation}
}`;
  setFailure(false);
  $('status').textContent = '';
}
function setFailure(failed) {
  $('failure').hidden = !failed;
  canvas.style.visibility = failed ? 'hidden' : 'visible';
  for (const id of ['glb', 'stl', 'reset']) $(id).disabled = failed;
}
function select(key) {
  current = surfaces[key];
  for (const name in surfaces) $(name).setAttribute('aria-pressed', String(name === key));
  const { image, material, second } = current;
  const edges = key === 'edges';
  $('joins').hidden = !edges;
  $('surface').hidden = edges;
  $('caption').textContent = edges ? 'Boundary measurements' : 'Proposed MDG';
  $('maps').textContent = edges ? 'Height maps' : 'Height map';
  const map = $('map');
  map.width = second ? image.width * 2 + 5 : image.width;
  map.height = image.height;
  const ctx = map.getContext('2d');
  function paint(image, x) {
    const pixels = ctx.createImageData(image.width, image.height);
    image.data.forEach((v, i) => {
      pixels.data.fill(Math.round(255 * v), i * 4, i * 4 + 3);
      pixels.data[4 * i + 3] = 255;
    });
    ctx.putImageData(pixels, x, 0);
  }
  paint(image, 0);
  if (second) paint(second, image.width + 5);
  $('dims').value = `${image.width} × ${image.height}`;
  $('mode').querySelector('[value=sphere]').disabled = key !== 'moon';
  $('mode').value = current.mode ?? 'linear';
  $('policy').value = 'planes';
  $('level').max = edges
    ? 6
    : Math.min(3, Math.floor(Math.log(300000 / current.base.faces.length) / Math.log(4)));
  $('level').value = material.subdivision;
  $('filter').value = material.interpolation;
  $('amount').min = edges ? -0.24 : 0;
  $('amount').max = material.amplitude * 1.5;
  $('amount').value = material.amplitude;
  baseOnly = false;
  moves.length = 0;
  refresh();
}
for (const key in surfaces) $(key).onclick = () => select(key);
for (const id of ['level', 'amount', 'mode', 'filter', 'policy']) $(id).onchange = refresh;
for (const id of ['level', 'amount']) $(id).oninput = readout;
$('base').onclick = () => {
  baseOnly = !baseOnly;
  refresh();
};
$('reset').onclick = () => {
  moves.length = 0;
  view.resetCamera();
};
for (const format of ['glb', 'stl'])
  $(format).onclick = () => {
    const link = document.createElement('a');
    link.download = `${current.name}.${format}`;
    link.href = URL.createObjectURL(
      new Blob([format === 'glb' ? view.exportGLB() : view.exportSTL()]),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
window.addEventListener('error', (event) => {
  $('status').textContent = event.message;
});
select('moon');
