import { expect, it, vi } from 'vitest';
import { cameraFrame } from '../../../src/camera/index.js';
import { attachFirstPersonControls, createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { ManualScheduler, scene } from '../animation/retained-helpers.js';
import { TRIANGLE_SOURCE, fakeBackend } from '../api/helpers.js';

const deck = `${TRIANGLE_SOURCE}
param live float X = 0 [-10,10]
param live float Z = 0 [-10,10]
param live float Heading = 0 [-180,180]
param live float Pitch = 0 [-80,80]
param live float Y = 1 [0,2]`;
const source = `${deck}
camerarule PLAYER
lightrule L
rule L {LIGHT {x 5}}
rule PLAYER {x $X FRAME {y $Y z $Z ry $Heading rx $Pitch}}`;
it('[CAM-R042] moves the single camera in world space with static lights and no bones', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  const before = view.exportSTL();
  view.setLiveParams({ X: 2, Z: 3, Heading: 90 });
  const frame = backend.state.renders.at(-1);
  expect(frame?.cameraPosition).toEqual([2, 1, 3]);
  expect(frame?.viewProjection[3]).toBeCloseTo(1);
  expect(frame?.lights).toEqual(backend.state.renders[0]?.lights);
  expect(frame?.bones).toHaveLength(1);
  view.orbit(0.1, 0.2);
  view.seek(0);
  expect(backend.state.renders.at(-1)?.viewProjection).not.toEqual(frame?.viewProjection);
  view.resetCamera();
  expect(view.exportSTL()).toEqual(before);
  expect(backend.state.uploads).toHaveLength(1);
  for (const bad of [
    `${source}\ncameratarget T\nrule T {FRAME {}}`,
    source.replace('rule SCENE {', 'rule SCENE : PLAYER {'),
    source.replace('x $X FRAME', 'FRAME {} FRAME'),
  ]) {
    expect(view.compile(bad)).toMatchObject({ diagnostics: [{ code: 'PARAM-E005' }] });
  }
  view.dispose();
});
const lens = `${TRIANGLE_SOURCE}\nparam live float Lens = 70 [1,179]\nfov $Lens`;
it('[LANG-R035] lowers literal, bound and live vertical degrees and validates ranges', () => {
  expect(scene(lens.replace('live ', '')).settings.fov).toBe(70);
  expect(scene(lens).settings).toMatchObject({ fov: 70, fovParam: 'Lens' });
  expect(scene(`${lens}\nfov 1`).settings.fovParam).toBeUndefined();
  expect(scene(`${lens.replace('live ', '')}\nfov 179`).settings.fov).toBe(179);
  const json = serializeDocument({ irVersion: 1, scene: scene(lens) });
  expect(parseDocument(json).ok).toBe(true);
  expect(parseDocument(json.replace('"fov":70', '"fov":180')).ok).toBe(false);
  const view = createModeler({ backend: fakeBackend() });
  for (const bad of [lens.replace('1,179', '0,179'), `${lens}\nfov 180`])
    expect(view.compile(bad)).toMatchObject({ diagnostics: [{ code: 'LANG-E013' }] });
  view.dispose();
});
it('[API-R051] separates staged values and lens overrides from live projection and export', async () => {
  const backend = fakeBackend();
  const view = createModeler({ backend, params: { Lens: 60 } });
  expect(view.getLiveParams()).toEqual({});
  view.setFov(80);
  expect(view.getCamera().fov).toBeCloseTo((80 * Math.PI) / 180);
  expect(view.compile(lens).ok).toBe(true);
  expect(view.getCamera().fov).toBeCloseTo(Math.PI / 3);
  view.setParams({ Lens: 80 });
  expect(view.getLiveParams()).toEqual({ Lens: 60 });
  const progress = vi.fn();
  const off = view.onProgress(progress);
  const initialCalls = progress.mock.calls.length;
  const initialFrames = backend.state.renders.length;
  view.setFov(90);
  expect(backend.state.renders).toHaveLength(initialFrames + 1);
  expect(progress).toHaveBeenCalledTimes(initialCalls);
  off();
  view.setLiveParams({ Lens: 45 });
  expect(view.getCamera().fov).toBeCloseTo(Math.PI / 2);
  view.resetCamera();
  expect(view.getCamera().fov).toBeCloseTo(Math.PI / 4);
  await view.exportPNG(4, 2);
  expect(backend.state.renders.at(-2)?.viewProjection).toEqual(
    cameraFrame(view.getCamera(), 2).viewProjection,
  );
  expect(backend.state.uploads).toHaveLength(1);
  for (const f of [0, 180, Number.NaN])
    expect(() => view.setFov(f)).toThrow(expect.objectContaining({ code: 'API-E004' }));
  view.dispose();
  expect(() => view.setFov(60)).toThrow(expect.objectContaining({ code: 'API-E001' }));
  expect(() => view.getLiveParams()).toThrow(expect.objectContaining({ code: 'API-E001' }));
});
function harness() {
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend: fakeBackend() });
  expect(view.compile(source).ok).toBe(true);
  const doc = Object.assign(new EventTarget(), {
    pointerLockElement: null as HTMLCanvasElement | null,
    exitPointerLock: vi.fn(),
  });
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    style: { touchAction: 'auto' },
    getAttribute: () => null,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    focus: vi.fn(),
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    requestPointerLock: vi.fn(),
  });
  const element = canvas as unknown as HTMLCanvasElement;
  const send = (type: string, data = {}) =>
    canvas.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
  return { view, scheduler, canvas, element, doc, send };
}
it('[CAM-R043] integrates normalized steps, wall sliding, turn and external live edits', () => {
  const { view, scheduler, element, send } = harness();
  const onMove = vi.fn();
  const resolveMove = vi.fn(
    (from: readonly number[], to: readonly number[]) =>
      [from[0] ?? 0, to[1] ?? 0, to[2] ?? 0] as const,
  );
  const detach = attachFirstPersonControls(view, element, {
    scheduler,
    onMove,
    resolveMove,
    eyeHeight: 1.6,
  });
  send('keydown', { code: 'KeyW' });
  send('keydown', { code: 'KeyE' });
  send('keydown', { code: 'ShiftLeft' });
  scheduler.advance(1000);
  expect(resolveMove).toHaveBeenCalledTimes(5);
  expect(view.getLiveParams()).toMatchObject({ X: 0, Y: 1.6 });
  expect(view.getLiveParams().Z).toBeGreaterThan(0);
  expect(view.getLiveParams().Z).toBeLessThan(0.24);
  expect(onMove).toHaveBeenCalledOnce();
  view.setLiveParams({ Heading: -180 });
  send('keydown', { code: 'ArrowRight' });
  scheduler.advance(25);
  expect(view.getLiveParams().Heading).toBeGreaterThan(170);
  detach();
  view.dispose();
});
it('[CAM-R044] validates, focuses, drags, locks and cancels pending motion on blur or detach', () => {
  const { view, scheduler, canvas, element, send, doc } = harness();
  for (const options of [{ speed: -1 }, { bindings: { pitch: 'X' } }, { eyeHeight: 5 }])
    expect(() => attachFirstPersonControls(view, element, { scheduler, ...options })).toThrow(
      expect.objectContaining({ code: 'CAM-E001' }),
    );
  const detach = attachFirstPersonControls(view, element, { scheduler, pointerLock: true });
  send('pointerdown', { button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  expect(canvas.focus).toHaveBeenCalledOnce();
  expect(canvas.requestPointerLock).toHaveBeenCalledOnce();
  send('pointermove', { pointerId: 1, clientX: 100, clientY: 500 });
  scheduler.advance(10);
  expect(view.getLiveParams()).toMatchObject({ Heading: -18, Pitch: 80 });
  doc.pointerLockElement = element;
  doc.dispatchEvent(new Event('pointerlockchange'));
  doc.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: -100, movementY: 0 }));
  scheduler.advance(10);
  expect(view.getLiveParams().Heading).toBeCloseTo(0);
  send('keydown', { code: 'ArrowUp' });
  send('blur');
  scheduler.advance(20);
  expect(view.getLiveParams().Z).toBe(0);
  detach();
  detach();
  expect(canvas.style.touchAction).toBe('auto');
  expect(canvas.removeAttribute).toHaveBeenCalledWith('tabindex');
  send('keydown', { code: 'ArrowUp' });
  scheduler.advance(20);
  expect(view.getLiveParams().Z).toBe(0);
  view.dispose();
});

it('[CAM-R044] cancels on the configured keyboard target and rejects invalid host inputs before attachment', () => {
  const { element, canvas, scheduler, view } = harness();
  for (const bad of [null, { eyeHeight: null }, { bindings: null }, { scheduler: null }]) {
    expect(() => attachFirstPersonControls(view, element, bad as never)).toThrow(
      expect.objectContaining({ code: 'CAM-E001' }),
    );
  }
  expect(canvas.setAttribute).not.toHaveBeenCalled();
  const keyboardTarget = new EventTarget() as HTMLElement;
  const detach = attachFirstPersonControls(view, element, {
    keyboardTarget,
    scheduler,
    mouseLook: false,
  });
  keyboardTarget.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }));
  keyboardTarget.dispatchEvent(new Event('blur'));
  scheduler.advance(30);
  expect(view.getLiveParams().Z).toBe(0);
  detach();
  view.dispose();
});
it('[CAM-R043] discards a failed collision tick and supports remapped controls with fixed eye height', () => {
  const { element, scheduler, view, send } = harness();
  const fixed = source
    .replace('param live float Y = 1 [0,2]', '')
    .replace('y $Y', 'y 1.7')
    .replaceAll('Heading', 'Yaw');
  expect(view.compile(fixed).ok).toBe(true);
  const before = view.getLiveParams();
  let calls = 0;
  const detach = attachFirstPersonControls(view, element, {
    scheduler,
    eyeHeight: 1.7,
    bindings: { heading: 'Yaw' },
    resolveMove(from, to) {
      expect(from[1]).toBe(1.7);
      return ++calls === 2 ? [0, Number.NaN, 0] : to;
    },
  });
  send('keydown', { code: 'KeyW' });
  expect(() => scheduler.advance(60)).toThrow(expect.objectContaining({ code: 'CAM-E001' }));
  scheduler.advance(60);
  expect(view.getLiveParams()).toEqual(before);
  expect(calls).toBe(2);
  detach();
  view.dispose();
});
