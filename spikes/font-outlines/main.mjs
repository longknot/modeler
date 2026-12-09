import { createGpu } from './gpu.mjs';
const el = (id) => document.getElementById(id);
let bytes;
let worker;
let timer;
let generation = 0;
let mesh = new Float32Array();
let gpu;
let gpuError = '';
const status = (message, state) => {
  el('status').textContent = message;
  el('status').dataset.state = state;
};
try {
  gpu = await createGpu(el('gpu'));
  gpu.draw(mesh);
} catch (error) {
  gpuError = error.message;
}
function rebuild() {
  const version = ++generation;
  el('status').dataset.revision = String(version);
  worker?.terminate();
  clearTimeout(timer);
  mesh = new Float32Array();
  gpu?.draw(mesh);
  el('outline').getContext('2d').clearRect(0, 0, 900, 260);
  delete el('status').dataset.stats;
  if (!bytes && el('source').value === 'font') {
    status('Choose a TTF, OTF or WOFF file to begin.', 'empty');
    return;
  }
  status('Reading outlines and preparing geometry…', 'working');
  worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
  timer = setTimeout(() => {
    worker.terminate();
    status('Font processing exceeded15seconds; try simpler text or another font.', 'error');
  }, 15000);
  worker.onerror = (e) => {
    if (version !== generation) return;
    clearTimeout(timer);
    status(e.message, 'error');
    worker.terminate();
  };
  worker.onmessage = ({ data }) => {
    if (version !== generation) return;
    clearTimeout(timer);
    worker.terminate();
    if (data.error) {
      status(data.error, 'error');
      return;
    }
    mesh = data.vertices;
    try {
      gpu?.draw(mesh, Number(el('angle').value));
    } catch (e) {
      status(`GPU render failed: ${e.message}`, 'error');
      return;
    }
    const ctx = el('outline').getContext('2d');
    const points = data.contours.flat();
    if (points.length) {
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const low = [Math.min(...xs), Math.min(...ys)];
      const high = [Math.max(...xs), Math.max(...ys)];
      const scale = Math.min(
        850 / Math.max(high[0] - low[0], 0.01),
        220 / Math.max(high[1] - low[1], 0.01),
      );
      ctx.strokeStyle = '#8dd6ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of data.contours) {
        r.forEach((p, i) =>
          ctx[i ? 'lineTo' : 'moveTo'](25 + (p[0] - low[0]) * scale, 240 - (p[1] - low[1]) * scale),
        );
        ctx.closePath();
      }
      ctx.stroke();
    }
    const s = data.stats;
    el('status').dataset.stats = JSON.stringify(s);
    status(
      `${s.font} · ${s.sweep}/${s.frames} frames · ${s.contours} contours · ${s.parser} · ${s.glyphs} glyphs · ${s.holes} holes · ${s.triangles} triangles\nParse ${s.parseMs.toFixed(1)}ms · mesh ${s.meshMs.toFixed(1)}ms · ${(s.bytes / 1024).toFixed(1)}KiB GPU vertices\n${gpu ? `WebGPU ${gpu.name}` : gpuError}${s.missing.length ? ` · Missing glyphs: ${s.missing.join(' ')}` : ''}${!s.triangles ? ' · No drawable outlines' : ''}`,
      'ready',
    );
  };
  const copy = bytes?.slice(0);
  worker.postMessage(
    {
      bytes: copy,
      source: el('source').value,
      sweep: el('sweep').value,
      parser: el('parser').value,
      text: el('text').value,
      tolerance: Number(el('tolerance').value),
      depth: Number(el('depth').value),
    },
    copy ? [copy] : [],
  );
}
el('file').addEventListener('change', async () => {
  const file = el('file').files[0];
  if (!file) return;
  const version = ++generation;
  el('status').dataset.revision = String(version);
  worker?.terminate();
  clearTimeout(timer);
  bytes = undefined;
  mesh = new Float32Array();
  gpu?.draw(mesh);
  el('outline').getContext('2d').clearRect(0, 0, 900, 260);
  delete el('status').dataset.stats;
  status('Reading selected font…', 'working');
  try {
    if (file.size > 16 * 1024 * 1024) throw Error('Font exceeds16MiB limit');
    const b = await file.arrayBuffer();
    if (version !== generation) return;
    bytes = b;
    el('source').value = 'font';
    rebuild();
  } catch (e) {
    status(e.message, 'error');
  } finally {
    el('file').value = '';
  }
});
let debounce;
for (const id of ['text', 'parser', 'tolerance', 'depth', 'source', 'sweep'])
  el(id).addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(rebuild, 150);
  });
el('angle').addEventListener('input', () => gpu?.draw(mesh, Number(el('angle').value)));
function save(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
el('png').addEventListener('click', () => {
  if (gpu && mesh.length) {
    gpu.draw(mesh, Number(el('angle').value));
    el('gpu').toBlob((blob) => {
      if (blob) save('font-scene.png', blob);
    });
  }
});
el('json').addEventListener('click', () => {
  if (mesh.length)
    save(
      'font-mesh.json',
      new Blob(
        [
          JSON.stringify({
            format: 'triangle-list/position-normal',
            stride: 6,
            vertices: Array.from(mesh),
          }),
        ],
        { type: 'application/json' },
      ),
    );
});
window.addEventListener('pagehide', () => {
  worker?.terminate();
  clearTimeout(timer);
  gpu?.dispose();
});

status('Choose a TTF, OTF or WOFF file to begin.', 'empty');
