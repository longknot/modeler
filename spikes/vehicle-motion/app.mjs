import { createModeler } from '../../dist/modeler.es.js';
import { patch, vehicle } from './car.mjs';
import {
  DT,
  advance,
  clamp,
  course,
  dot,
  drive,
  gates,
  ground,
  len,
  recover,
  rotate,
  route,
  spawn,
} from './physics.mjs';
import { renderer } from './render.mjs';

const $ = (sel) => document.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
function time(t) {
  return `${pad(Math.floor(t / 60))}:${pad(Math.floor(t % 60))}.${pad(Math.floor(t * 100) % 100)}`;
}
const { sin, cos, atan2, PI } = Math;
function map(position, yaw, next) {
  const ctx = $('#map').getContext('2d');
  const [x, , z] = position;
  ctx.setTransform(2, 0, 0, 2, 230, 230);
  ctx.clearRect(-115, -115, 230, 230);
  ctx.fillStyle = '#201c27bb';
  ctx.strokeStyle = '#fff4cbbc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 113, 0, 2 * PI);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#f9cf991d';
  ctx.lineWidth = 1;
  for (let i = -100; i <= 100; i += 25) {
    ctx.beginPath();
    ctx.moveTo(i, -120);
    ctx.lineTo(i, 120);
    ctx.moveTo(-120, i);
    ctx.lineTo(120, i);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff4dc';
  ctx.font = 'bold 14px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -93);
  ctx.restore();
  const xp = (x) => (x - 85) * 0.6455;
  const yp = (z) => (z - 26) * 0.645;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [a, b] of route) ctx.lineTo(xp(a), yp(b));
  ctx.closePath();
  ctx.strokeStyle = '#fff6e3bc';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (let i = 0; i < gates.length; i++) {
    const [a, , b] = gates[i];
    ctx.beginPath();
    ctx.arc(xp(a), yp(b), i === next ? 7.5 : 3.65, 0, PI * 2);
    ctx.fillStyle = i <= next ? '#ffbf2e' : '#f9eee1';
    ctx.fill();
    if (i === next) {
      ctx.strokeStyle = '#392331';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const u = xp(x);
  const v = yp(z);
  const k = Math.min(1, 101 / Math.hypot(u, v));
  ctx.save();
  ctx.translate(u * k, v * k);
  ctx.rotate(yaw);
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(10, 11);
  ctx.lineTo(0, 6);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.strokeStyle = '#332031';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#ffcb3d';
  ctx.fill();
  ctx.restore();
}
function sound() {
  let ac;
  let osc;
  let volume;
  let enabled = false;
  $('#sound').onclick = () => {
    if (!ac) {
      ac = new AudioContext();
      osc = ac.createOscillator();
      osc.type = 'sawtooth';
      const filter = ac.createBiquadFilter();
      filter.frequency.value = 290;
      volume = ac.createGain();
      volume.gain.value = 0;
      osc.connect(filter).connect(volume).connect(ac.destination);
      osc.start();
    }
    ac.resume();
    enabled = !enabled;
    volume.gain.setTargetAtTime(enabled ? 0.055 : 0, ac.currentTime, 0.05);
    $('#sound').setAttribute('aria-pressed', String(enabled));
    $('#waves').setAttribute('d', enabled ? 'M16 9q3 3 0 6m3-9q6 6 0 12' : 'm16 10 5 5m0-5-5 5');
  };
  return (rpm, mute, gas) => {
    if (!ac || !enabled) return;
    osc.frequency.setTargetAtTime(31 + rpm * 96, ac.currentTime, 0.075);
    volume.gain.setTargetAtTime(mute ? 0 : gas ? 0.086 : 0.04, ac.currentTime, 0.05);
  };
}
function main() {
  const canvas = $('#scene');
  const backend = renderer(canvas);
  const view = createModeler({ backend });
  const result = view.compile(vehicle());
  if (!result.ok) throw Error(result.diagnostics[0].message);
  const dialog = $('dialog');
  const keys = new Set();
  const pointers = new Map();
  const audio = sound();
  const segments = Array.from({ length: 22 }, () =>
    $('#rev').appendChild(document.createElement('i')),
  );
  let s = spawn();
  let lap = course();
  let camera = 0;
  let heading = 0;
  let along = 0;
  let camY = s.p[1];
  let air = 0;
  let message = '';
  let until = 0;
  let dust = [];
  let clock = 0;
  let acc = 0;
  let id = 0;
  let gas = 0;
  let brake = false;
  const held = (k) => keys.has(k) || [...pointers.values()].includes(k);
  const notify = (label, seconds = 1.5) => {
    message = label;
    until = lap.time + seconds;
  };
  function draw() {
    const [x, y, z] = s.p;
    const forward = rotate(s.q, [0, 0, -1]);
    const yaw = atan2(forward[0], -forward[2]);
    const speed = Math.hypot(s.v[0], s.v[2]);
    const h = heading + (camera === 2 ? 0.77 : 0);
    const back = [8.85, 12, 8.2][camera];
    const lift = [2.84, 5.25, 2.3][camera];
    const ex = x - sin(h) * back;
    const ez = z + cos(h) * back;
    const ey = Math.max(camY + lift, ground(ex, ez) + 1.4, y + 1.12);
    const gap = Math.max(0, y - ground(x, z) - 0.82);
    const look = [
      x + sin(h) * 8,
      camY + [-0.1, -0.82, 0.21][camera] - Math.min(1.15, 0.22 * gap),
      z - cos(h) * 8,
    ];
    backend.camera([ex, ey, ez], look, s.p, yaw, brake || gas < 0, new Float32Array(dust.flat()));
    view.setLiveParams(patch(s));
    map(s.p, yaw, lap.next);
    const gate = gates[lap.next % gates.length];
    const dx = gate[0] - x;
    const dz = gate[2] - z;
    const dist = Math.hypot(dx, dz);
    let [u, v, d] = backend.project([gate[0], gate[1] + 5.5, gate[2]]);
    const marker = $('#waypoint');
    const off = d < 0.1 || Math.abs(u) > 0.91;
    if (d < 0.1) u = dx * cos(h) + dz * sin(h) > 0 ? 1 : -1;
    marker.style.left = `${50 + (innerWidth < 600 ? 38 : 44) * clamp(u / 0.88, -1, 1)}%`;
    marker.style.top = `${off ? 44 : clamp(50 - 50 * v, innerWidth <= 680 ? 24 : 20, 62)}%`;
    marker.querySelector('span').textContent = `${Math.round(dist)} M`;
    marker.querySelector('i').style.transform = `rotate(${off ? -90 * Math.sign(u) : 0}deg)`;
    marker.hidden = lap.finished;
    $('#score').innerHTML = `${pad(lap.next)} <em>/ ${gates.length}</em>`;
    $('#timer').textContent = time(lap.time);
    const km = Math.round(speed * 3.6);
    const gear = Math.min(5, 1 + Math.floor(km / 26));
    $('#speed').innerHTML = `<i>${(`00${km}`).slice(-3, -String(km).length)}</i>${km}`;
    $('#gear').textContent = km < 1 ? 'N' : dot(s.v, forward) < -0.2 ? 'R' : gear;
    const rpm = 0.17 + Math.min(0.83, (km - (gear - 1) * 26) / 32);
    segments.forEach((b, i) => {
      b.classList.toggle('on', i < 22 * rpm);
    });
    audio(rpm, dialog.open, gas);
    $('.keys').style.opacity = lap.started ? '0' : '1';
    $('#toast').textContent =
      lap.time < until
        ? message
        : air > 0.17
          ? `Airborne  ${air.toFixed(1)} s`
          : rotate(s.q, [0, 1, 0])[1] < 0.28
            ? 'Recover from pause menu'
            : '';
  }
  function tick() {
    gas = Number(held('w')) - Number(held('s'));
    brake = held(' ');
    if (!lap.started && !gas) return;
    drive(s, gas, Number(held('d')) - Number(held('a')), brake);
    air = s.contacts === 0 ? air + DT : 0;
    if (advance(lap, s.p, gas)) {
      if (lap.finished) {
        pause();
        return;
      }
      notify(`Checkpoint ${pad(lap.next)}`, 1);
    }
    const f = rotate(s.q, [0, 0, -1]);
    const delta = atan2(f[0], -f[2]) - heading;
    heading += atan2(sin(delta), cos(delta)) * (1 - Math.exp(-7 * DT));
    camY += (s.p[1] - camY) * (1 - Math.exp(-12 * DT));
    const speed = len(s.v);
    for (const p of dust) {
      p[1] += 0.011;
      p[3] += 0.018;
    }
    dust = dust.filter((p) => p[3] < 1);
    if (s.contacts && speed > 4 && ++along % 3 === 0) {
      for (const side of [-1, 1]) {
        const x = s.p[0] + side * cos(heading) * 1.02 - 1.6 * sin(heading);
        const z = s.p[2] + side * sin(heading) * 1.02 + 1.6 * cos(heading);
        dust.push([x, ground(x, z) + 0.13, z, 0]);
      }
    }
  }
  function frame(now) {
    id = 0;
    if (dialog.open) return;
    acc = Math.min(12 * DT, acc + Math.max(0, (now - clock) * 0.001));
    clock = now;
    while (acc >= DT && !dialog.open) {
      tick();
      acc -= DT;
    }
    draw();
    if (lap.started && !dialog.open) schedule();
  }
  function schedule() {
    if (!id && !dialog.open) {
      if (!lap.started) {
        clock = performance.now();
        acc = DT;
      }
      id = requestAnimationFrame(frame);
    }
  }
  function clear() {
    pointers.clear();
    keys.clear();
    for (const btn of document.querySelectorAll('.held')) btn.classList.remove('held');
  }
  function pause() {
    clear();
    if (dialog.open) return;
    cancelAnimationFrame(id);
    id = 0;
    audio(0, true, false);
    $('dialog h2').textContent = lap.finished ? 'LAP COMPLETE' : 'PAUSED';
    $('dialog p').textContent = lap.finished
      ? `All ${gates.length} checkpoints in ${time(lap.time)}`
      : `Follow the gold markers through all ${gates.length} checkpoints. Ease off the throttle before each bend. Hold the brake pedal or S to reverse.`;
    $('#resume').hidden = $('#recover').hidden = lap.finished;
    $('#restart').className = lap.finished ? 'primary' : '';
    dialog.showModal();
  }
  function resume() {
    clear();
    dialog.close();
    acc = 0;
    clock = performance.now();
    schedule();
  }
  function reset(full) {
    if (full) {
      lap = course();
      camera = 0;
      along = 0;
    }
    s = recover(lap);
    heading = gates[lap.next - 1]?.[3] ?? 0;
    camY = s.p[1];
    dust = [];
    until = 0;
    air = 0;
    gas = 0;
    brake = false;
    resume();
  }
  $('#resume').onclick = resume;
  $('#recover').onclick = () => reset(false);
  $('#restart').onclick = () => reset(true);
  $('#camera').onclick = () => {
    camera = (camera + 1) % 3;
    draw();
  };
  $('#pause').onclick = pause;
  dialog.oncancel = (e) => {
    e.preventDefault();
    if (!lap.finished) resume();
  };
  const alias = { ArrowUp: 'w', ArrowDown: 's', ArrowRight: 'd', ArrowLeft: 'a' };
  const key = (e) => alias[e.key] ?? e.key.toLowerCase();
  window.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || dialog.open) return;
    const k = key(e);
    if (!['w', 's', 'a', 'd', ' ', 'r', 'c', 'm', 'escape', 'p', 'f'].includes(k)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (k === 'escape' || k === 'p') pause();
    else if (k === 'r' || k === 'f') reset(k === 'r');
    else if (k === 'm') $('#sound').click();
    else if (k === 'c') $('#camera').click();
    else {
      keys.add(k);
      schedule();
    }
  };
  window.onkeyup = (e) => keys.delete(key(e));
  for (const btn of document.querySelectorAll('[data-key]')) {
    btn.onpointerdown = (e) => {
      btn.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, btn.dataset.key);
      btn.classList.add('held');
      schedule();
    };
    btn.onpointerup =
      btn.onpointercancel =
      btn.onlostpointercapture =
        (e) => {
          pointers.delete(e.pointerId);
          if (!held(btn.dataset.key)) btn.classList.remove('held');
        };
  }
  window.onblur = () => {
    clear();
    if (lap.started) pause();
  };
  document.onvisibilitychange = () => {
    if (document.hidden) window.onblur();
  };
  window.onresize = () => {
    const scale = Math.min(2, devicePixelRatio, 1800 / Math.max(innerWidth, innerHeight));
    canvas.width = Math.max(1, innerWidth * scale);
    canvas.height = Math.max(1, innerHeight * scale);
    draw();
  };
  window.onpagehide = (e) => {
    if (!e.persisted) {
      cancelAnimationFrame(id);
      view.dispose();
    }
  };
  window.onresize();
  $('main').dataset.ready = 'true';
}
try {
  main();
} catch (e) {
  $('#error').textContent = e.message;
  console.error(e);
}
