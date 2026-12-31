import type { AttachedView, Scheduler } from '../api/types.js';
import { clamp } from './math.js';
import { CameraError, type Vec3 } from './types.js';

export interface FirstPersonControlsOptions {
  readonly speed?: number;
  readonly turnSpeed?: number;
  readonly sprintMultiplier?: number;
  readonly acceleration?: number;
  readonly lookSensitivity?: number;
  readonly mouseLook?: boolean;
  readonly pointerLock?: boolean;
  readonly eyeHeight?: number;
  readonly keyboardTarget?: Window | HTMLElement;
  readonly scheduler?: Scheduler;
  readonly bindings?: Partial<Record<'x' | 'y' | 'z' | 'heading' | 'pitch', string>>;
  readonly resolveMove?: (from: Vec3, proposed: Vec3) => Vec3;
  readonly onMove?: (values: Readonly<Record<string, number>>) => void;
}

const keys = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
]);
function invalid(message: string): never {
  throw new CameraError('CAM-E001', message);
}
function wrap(degrees: number) {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

function windowScheduler(win: Window | null): Scheduler {
  if (!win) invalid('Expected a canvas window or scheduler');
  return {
    now: () => win.performance.now(),
    request: (cb) => win.requestAnimationFrame(cb),
    cancel: (id) => win.cancelAnimationFrame(id),
  };
}

/** Drive a compiled single-frame camera. Detach before replacing the scene or disposing the view. */
export function attachFirstPersonControls(
  view: AttachedView,
  canvas: HTMLCanvasElement,
  options: FirstPersonControlsOptions = {},
): () => void {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    options.scheduler === null ||
    (options.bindings !== undefined &&
      (!options.bindings ||
        typeof options.bindings !== 'object' ||
        Array.isArray(options.bindings)))
  )
    invalid('Invalid first-person controls configuration');
  const {
    speed = 2.5,
    turnSpeed = 90,
    sprintMultiplier = 1.8,
    acceleration = 16,
    lookSensitivity = 0.18,
    mouseLook = true,
    pointerLock = false,
    eyeHeight,
    keyboardTarget = canvas,
    resolveMove,
    onMove,
  } = options;
  const doc = canvas.ownerDocument;
  const scheduler = options.scheduler ?? windowScheduler(doc.defaultView);
  if (
    ![speed, turnSpeed, sprintMultiplier, acceleration, lookSensitivity].every(
      (n) => Number.isFinite(n) && n > 0,
    ) ||
    (eyeHeight !== undefined && !Number.isFinite(eyeHeight)) ||
    typeof mouseLook !== 'boolean' ||
    typeof pointerLock !== 'boolean' ||
    (resolveMove !== undefined && typeof resolveMove !== 'function') ||
    (onMove !== undefined && typeof onMove !== 'function') ||
    !scheduler ||
    typeof scheduler.request !== 'function' ||
    typeof scheduler.cancel !== 'function' ||
    typeof scheduler.now !== 'function' ||
    !keyboardTarget ||
    typeof keyboardTarget.addEventListener !== 'function' ||
    typeof keyboardTarget.removeEventListener !== 'function'
  )
    invalid('Invalid first-person controls configuration');
  const params = view.getParams();
  const used = new Set<string>();
  function bind(name: string) {
    const p = params.find((p) => p.name === name);
    if (!p?.live || p.type !== 'float' || p.min === null || p.max === null || used.has(name))
      invalid(`Expected distinct bounded live float "${name}"`);
    used.add(name);
    return { name, min: p.min, max: p.max };
  }
  const names = { x: 'X', y: 'Y', z: 'Z', heading: 'Heading', pitch: 'Pitch', ...options.bindings };
  const x = bind(names.x);
  const z = bind(names.z);
  const heading = bind(names.heading);
  const pitch = bind(names.pitch);
  const y =
    options.bindings?.y !== undefined || params.some((p) => p.name === names.y)
      ? bind(names.y)
      : undefined;
  const minPitch = Math.max(-89, pitch.min);
  const maxPitch = Math.min(89, pitch.max);
  if (heading.min > -180 || heading.max < 180 || minPitch > maxPitch)
    invalid('Invalid heading or pitch range');
  if (y && eyeHeight !== undefined) {
    if (eyeHeight < y.min || eyeHeight > y.max) invalid('Eye height outside range');
    view.setLiveParams({ [y.name]: eyeHeight });
  }

  const held = new Set<string>();
  let forward = 0;
  let right = 0;
  let turn = 0;
  let dx = 0;
  let dy = 0;
  let last = 0;
  let pending: number | undefined;
  let detached = false;
  let drag: { id: number; x: number; y: number } | undefined;
  function release() {
    const id = drag?.id;
    drag = undefined;
    if (id !== undefined && canvas.hasPointerCapture?.(id) !== false)
      canvas.releasePointerCapture?.(id);
  }
  function stop() {
    held.clear();
    forward = right = turn = dx = dy = 0;
    release();
    if (pending !== undefined) scheduler.cancel(pending);
    pending = undefined;
  }
  function wake() {
    if (pending !== undefined || detached) return;
    last = scheduler.now();
    pending = scheduler.request(tick);
  }
  function pressed(...codes: string[]) {
    return Number(codes.some((code) => held.has(code)));
  }
  function tick(now: number) {
    pending = undefined;
    if (detached) return;
    try {
      const dt = clamp((now - last) / 1000, 0, 0.075);
      last = now;
      const count = Math.max(1, Math.ceil(dt * 60));
      const step = dt / count;
      const k = 1 - Math.exp(-acceleration * step);
      const ease = (v: number, target: number) =>
        target === 0 && Math.abs(v) < 0.0001 ? 0 : v + (target - v) * k;
      const walk = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown');
      const strafe = pressed('KeyE') - pressed('KeyQ');
      const rotate = pressed('KeyA', 'ArrowLeft') - pressed('KeyD', 'ArrowRight');
      const rate =
        (speed * (pressed('ShiftLeft', 'ShiftRight') ? sprintMultiplier : 1)) /
        Math.max(1, Math.hypot(walk, strafe));
      const current = view.getLiveParams();
      const scalar = (name: string) => {
        const value = current[name];
        return typeof value === 'number' ? value : 0;
      };
      let position: Vec3 = [
        scalar(x.name),
        y ? scalar(y.name) : (eyeHeight ?? 1.6),
        scalar(z.name),
      ];
      let angle = scalar(heading.name) - dx * lookSensitivity;
      const tilt = clamp(scalar(pitch.name) + dy * lookSensitivity, minPitch, maxPitch);
      dx = dy = 0;
      for (let i = 0; i < count; i++) {
        forward = ease(forward, walk * rate);
        right = ease(right, strafe * rate);
        turn = ease(turn, rotate * turnSpeed);
        angle = wrap(angle + turn * step);
        if (!forward && !right) continue;
        const radians = (angle * Math.PI) / 180;
        const s = Math.sin(radians);
        const c = Math.cos(radians);
        const [a, b, d] = position;
        const proposed: Vec3 = [
          a + (s * forward - c * right) * step,
          b,
          d + (c * forward + s * right) * step,
        ];
        const next = resolveMove ? resolveMove(position, proposed) : proposed;
        if (
          !Array.isArray(next) ||
          next.length !== 3 ||
          ![next[0], next[1], next[2]].every(Number.isFinite)
        )
          invalid('Expected a finite collision result');
        position = [
          clamp(next[0], x.min, x.max),
          y ? clamp(next[1], y.min, y.max) : b,
          clamp(next[2], z.min, z.max),
        ];
      }
      const patch: Record<string, number> = {
        [x.name]: position[0],
        [z.name]: position[2],
        [heading.name]: angle,
        [pitch.name]: tilt,
      };
      if (y) patch[y.name] = position[1];
      if (Object.keys(patch).some((name) => current[name] !== patch[name])) {
        view.setLiveParams(patch);
        onMove?.(patch);
      }
      if (!detached && (forward || right || turn || walk || strafe || rotate))
        pending = scheduler.request(tick);
    } catch (error) {
      stop();
      throw error;
    }
  }
  function key(e: KeyboardEvent) {
    if (!keys.has(e.code)) return;
    if (e.type === 'keydown') {
      const target = e.target as HTMLElement | null;
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        target?.isContentEditable ||
        target?.closest?.('input,textarea,select')
      )
        return;
      held.add(e.code);
      wake();
    } else if (!held.delete(e.code)) return;
    e.preventDefault();
  }
  const priorTab = canvas.getAttribute('tabindex');
  const priorTouch = canvas.style.touchAction;
  if (priorTab === null) canvas.setAttribute('tabindex', '0');
  if (mouseLook) canvas.style.touchAction = 'none';
  let locked = false;
  function down(e: PointerEvent) {
    if (e.button !== 0 || e.isPrimary === false || drag) return;
    canvas.focus();
    if (!mouseLook || locked) return;
    e.preventDefault();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
    if (pointerLock && canvas.requestPointerLock) {
      // A refused or unsupported request leaves drag-look available.
      try {
        const request = canvas.requestPointerLock();
        request
          ?.then(() => {
            if (detached && doc.pointerLockElement === canvas) doc.exitPointerLock();
          })
          .catch(() => {});
      } catch {}
    }
  }
  const cleanup: (() => void)[] = [];
  function listen<K extends keyof HTMLElementEventMap>(
    target: EventTarget,
    type: K,
    handler: (e: HTMLElementEventMap[K]) => void,
  ) {
    target.addEventListener(type, handler as EventListener);
    cleanup.push(() => target.removeEventListener(type, handler as EventListener));
  }
  listen(keyboardTarget, 'keydown', key);
  listen(keyboardTarget, 'keyup', key);
  listen(canvas, 'blur', stop);
  if (keyboardTarget !== canvas && keyboardTarget !== doc.defaultView)
    listen(keyboardTarget, 'blur', stop);
  if (doc.defaultView) listen(doc.defaultView, 'blur', stop);
  listen(canvas, 'pointerdown', down);
  if (mouseLook) {
    listen(canvas, 'pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId || locked) return;
      dx += e.clientX - drag.x;
      dy += e.clientY - drag.y;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      wake();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      listen(canvas, type, (e) => {
        if (drag?.id === e.pointerId) release();
      });
  }
  function visibility() {
    if (doc.hidden) stop();
  }
  function lock() {
    if (locked && doc.pointerLockElement !== canvas) stop();
    locked = doc.pointerLockElement === canvas;
    if (locked) release();
  }
  if (mouseLook && pointerLock) {
    doc.addEventListener('pointerlockchange', lock);
    listen(doc, 'mousemove', (e) => {
      if (locked) {
        dx += e.movementX;
        dy += e.movementY;
        wake();
      }
    });
  }
  doc.addEventListener('visibilitychange', visibility);
  return () => {
    if (detached) return;
    detached = true;
    stop();
    for (const remove of cleanup) remove();
    doc.removeEventListener('visibilitychange', visibility);
    doc.removeEventListener('pointerlockchange', lock);
    if (locked && doc.pointerLockElement === canvas) doc.exitPointerLock();
    if (priorTab === null) canvas.removeAttribute('tabindex');
    if (mouseLook) canvas.style.touchAction = priorTouch;
  };
}
