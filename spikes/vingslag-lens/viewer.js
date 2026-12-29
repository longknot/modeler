import { hdr, music, source } from 'flight-assets';
import { createModeler } from '../../src/index';
import { decodeRadianceHDR } from '../../src/scene/hdr';
import { makeCamera } from './renderer';

const el = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const audio = new Audio(`data:audio/mpeg;base64,${music}`);
audio.muted = true;
const settings = { mist: 1, blur: 11, compare: 0 };
function fail(message) {
  el('status').textContent = String(message);
  el('status').hidden = false;
  el('play').disabled = true;
  audio.pause();
}
async function start() {
  const env = decodeRadianceHDR(Uint8Array.from(atob(hdr), (s) => s.charCodeAt(0)));
  if (!env.ok) throw Error(JSON.stringify(env.diagnostics));
  const camera = await makeCamera(
    canvas,
    settings,
    { ...env.value, intensity: 1, rotation: 0 },
    fail,
  );
  const view = createModeler({ backend: camera });
  view.resize(canvas.width, canvas.height);
  const compiled = view.compile(source);
  if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  let playing = false;
  let time = 0;
  let compare = false;
  let raf = 0;
  function show(t) {
    time = t;
    // The source has adjacent poses at the edits. For the interactive
    // preview, hold the outgoing frame during each sub-frame gap.
    const cut = [192, 300, 503].find((key) => t * 24 > key - 1 && t * 24 < key);
    view.seek(cut ? (cut - 1) / 24 : t);
    el('time').textContent = `${t.toFixed(2)} / 32 s`;
    el('timeline').value = t;
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
    audio.pause();
    el('play').textContent = 'Play';
  }
  function tick() {
    if (!playing) return;
    show(Math.min(32, audio.currentTime));
    raf = requestAnimationFrame(tick);
  }
  audio.onended = () => {
    stop();
    show(32);
  };
  el('play').onclick = async () => {
    if (playing) return stop();
    if (time >= 32) show(0);
    audio.currentTime = time;
    playing = true;
    el('play').textContent = 'Pause';
    try {
      await audio.play();
      tick();
    } catch (error) {
      if (playing) fail(error);
    }
  };
  el('sound').onclick = () => {
    audio.muted = !audio.muted;
    el('sound').setAttribute('aria-pressed', String(!audio.muted));
  };
  el('timeline').oninput = (e) => {
    stop();
    show(Number(e.target.value));
  };
  function update() {
    settings.mist = Number(el('mist').value) / 100;
    settings.blur = Number(el('blur').value);
    settings.compare = compare ? Number(el('divide').value) / 100 : 0;
    el('density').value = `${el('mist').value}%`;
    el('radius').value = `${settings.blur} px`;
    el('line').style.left = `${el('divide').value}%`;
    camera.redraw();
  }
  el('compare').onclick = () => {
    compare = !compare;
    for (const id of ['line', 'legend', 'divide']) el(id).hidden = !compare;
    el('compare').setAttribute('aria-pressed', String(compare));
    update();
  };
  for (const id of ['divide', 'mist', 'blur']) el(id).oninput = update;
  el('reset').onclick = () => {
    for (const id of ['divide', 'mist', 'blur']) el(id).value = el(id).defaultValue;
    update();
  };
  el('status').hidden = true;
  el('play').disabled = false;
  window.addEventListener('pagehide', (e) => {
    stop();
    if (!e.persisted) view.dispose();
  });
  return { show, canvas, redraw: camera.redraw };
}
window.ready = start().catch((error) => {
  fail(error);
  throw error;
});
