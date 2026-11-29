import { attachOrbitControls, createModeler } from '../../src/index.ts';
import { createTextureBackend } from './backend.mjs';
import { quad, sweep } from './scenes.mjs';
import { checker, decodeFile, latestLoader } from './texture.mjs';
const byId = (id) => document.getElementById(id);
const canvas = byId('scene');
const backend = createTextureBackend(canvas);
const view = createModeler({ backend });
const orbit = attachOrbitControls(view, canvas);
let revision = 0;
let disposed = false;
function status(message, state = 'ready') {
  byId('status').textContent = message;
  byId('status').dataset.state = state;
  byId('status').dataset.revision = String(++revision);
}
const redraw = () => view.seek(0);
const loader = latestLoader(decodeFile, (image) => {
  backend.setImage(image);
  redraw();
  status(`Local image ready · ${image.width} × ${image.height}`);
});
function compile() {
  const source = byId('model').value === 'quad' ? quad : sweep;
  byId('source').textContent = source;
  const result = view.compile(source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  view.resize(640, 640, 1);
  view.resetCamera();
  redraw();
  status('Reference image ready · drag to orbit, scroll to zoom');
}
byId('model').onchange = compile;
for (const id of ['enabled', 'hue', 'wrap', 'filter', 'scaleU', 'scaleV', 'offsetU', 'offsetV'])
  byId(id).oninput = () => {
    try {
      backend.setSettings({
        enabled: byId('enabled').checked,
        hue: byId('hue').checked,
        wrap: byId('wrap').value,
        filter: byId('filter').value,
        scale: [Number(byId('scaleU').value), Number(byId('scaleV').value)],
        offset: [Number(byId('offsetU').value), Number(byId('offsetV').value)],
      });
      redraw();
      status('Texture settings applied');
    } catch (error) {
      status(error.message, 'error');
    }
  };
byId('file').onchange = async () => {
  const file = byId('file').files[0];
  if (!file) return;
  try {
    await loader.load(file);
  } catch (error) {
    status(`${error.message} · previous image retained`, 'error');
  }
  byId('file').value = '';
};
byId('checker').onclick = () => {
  // A reset supersedes pending file decoding too.
  loader.cancel();
  backend.setImage(checker());
  redraw();
  status('Reference image restored');
};
byId('reset').onclick = () => view.resetCamera();
byId('export').onclick = async () => {
  try {
    const blob = await view.exportPNG(768, 768);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'modeler-texture.png';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('Scene PNG saved · 768 × 768');
  } catch (error) {
    status(error.message, 'error');
  }
};
window.addEventListener('pagehide', () => {
  if (disposed) return;
  disposed = true;
  loader.dispose();
  orbit();
  view.dispose();
});
// Explicit test seam for actual engine/capture/lifecycle checks; spike only.
window.textureSpike = { backend, view, redraw, canvas };
compile();
