import { type ModelerView, createModeler } from '../../../src/index.js';
import { type FakeBackend, TRIANGLE_SOURCE, fakeBackend } from '../api/helpers.js';

export interface CameraHarness {
  readonly backend: FakeBackend;
  readonly view: ModelerView;
}

export function createCameraHarness(): CameraHarness {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const result = view.compile(TRIANGLE_SOURCE);
  if (!result.ok) throw new Error('fixture failed to compile');
  return { backend, view };
}

interface ListenerRecord {
  readonly listener: (event: unknown) => void;
  readonly options: AddEventListenerOptions | boolean | undefined;
}

export interface FakeCanvas {
  readonly width: number;
  readonly height: number;
  clientWidth: number;
  clientHeight: number;
  readonly style: { touchAction: string };
  readonly captured: number[];
  readonly released: number[];
  readonly listeners: Map<string, ListenerRecord[]>;
  addEventListener(
    type: string,
    listener: (event: unknown) => void,
    options?: AddEventListenerOptions | boolean,
  ): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
  setPointerCapture(pointerId: number): void;
  releasePointerCapture(pointerId: number): void;
  dispatch(type: string, event: unknown): void;
  listenerCount(type: string): number;
}

export function fakeCanvas(width = 800, height = 600): FakeCanvas {
  const listeners = new Map<string, ListenerRecord[]>();
  const captured: number[] = [];
  const released: number[] = [];
  const canvas: FakeCanvas = {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    style: { touchAction: '' },
    captured,
    released,
    listeners,
    addEventListener(type, listener, options): void {
      const records = listeners.get(type) ?? [];
      records.push({ listener, options });
      listeners.set(type, records);
    },
    removeEventListener(type, listener): void {
      const records = listeners.get(type);
      if (records === undefined) return;
      listeners.set(
        type,
        records.filter((record) => record.listener !== listener),
      );
    },
    setPointerCapture(pointerId): void {
      captured.push(pointerId);
    },
    releasePointerCapture(pointerId): void {
      released.push(pointerId);
    },
    dispatch(type, event): void {
      for (const record of [...(listeners.get(type) ?? [])]) record.listener(event);
    },
    listenerCount(type): number {
      return listeners.get(type)?.length ?? 0;
    },
  };
  return canvas;
}

export function pointerEvent(
  overrides: Partial<{
    pointerId: number;
    clientX: number;
    clientY: number;
    button: number;
    isPrimary: boolean;
    preventDefault: () => void;
  }> = {},
): {
  pointerId: number;
  clientX: number;
  clientY: number;
  button: number;
  isPrimary: boolean;
  preventDefault: () => void;
} {
  return {
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    button: 0,
    isPrimary: true,
    preventDefault: () => undefined,
    ...overrides,
  };
}
