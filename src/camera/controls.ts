import type { AttachedView } from '../api/types.js';
import { MAX_DISTANCE, MIN_DISTANCE, clamp } from './math.js';
import { CameraError, type OrbitControlsOptions } from './types.js';

const DEFAULT_ORBIT_SENSITIVITY = Math.PI;
const DEFAULT_ZOOM_SENSITIVITY = 0.001;

interface CanvasLike {
  readonly addEventListener: (
    type: string,
    listener: (event: never) => void,
    options?: AddEventListenerOptions | boolean,
  ) => void;
  readonly removeEventListener: (type: string, listener: (event: never) => void) => void;
  readonly style?: { touchAction?: string };
  readonly clientWidth?: number;
  readonly clientHeight?: number;
  readonly width?: number;
  readonly height?: number;
  setPointerCapture?: (pointerId: number) => void;
  releasePointerCapture?: (pointerId: number) => void;
}

interface PointerLike {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly button?: number;
  readonly isPrimary?: boolean;
  preventDefault?: () => void;
}

interface WheelLike {
  readonly deltaY: number;
  preventDefault?: () => void;
}

interface NormalizedOptions {
  readonly invertY: boolean;
  readonly orbitSensitivity: number;
  readonly zoomSensitivity: number;
  readonly minDistance: number;
  readonly maxDistance: number;
}

export function attachOrbitControls(
  view: AttachedView,
  canvas: HTMLCanvasElement,
  options: OrbitControlsOptions = {},
): () => void {
  const target = validateCanvas(canvas);
  const settings = normalizeOptions(options);
  const previousTouchAction = target.style?.touchAction;
  if (target.style !== undefined) target.style.touchAction = 'none';

  let activePointer: number | null = null;
  let panning = false;
  let lastX = 0;
  let lastY = 0;
  let detached = false;

  const orbit = (event: PointerLike): void => {
    if (activePointer === null || event.pointerId !== activePointer) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    if (
      !Number.isFinite(event.clientX) ||
      !Number.isFinite(event.clientY) ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dy)
    )
      return;
    lastX = event.clientX;
    lastY = event.clientY;
    const width = extent(target.clientWidth, target.width);
    const height = extent(target.clientHeight, target.height);
    if (panning) {
      safeViewCall(() => view.pan(dx / width, dy / height));
      return;
    }
    const scale = settings.orbitSensitivity / Math.PI;
    safeViewCall(() =>
      view.orbit((dx / width) * scale, (dy / height) * scale * (settings.invertY ? -1 : 1)),
    );
  };

  const onPointerDown = (raw: PointerLike): void => {
    if (detached) return;
    if (raw.isPrimary === false) return;
    if (raw.button !== undefined && raw.button !== 0 && raw.button !== 2) return;
    if (!Number.isFinite(raw.clientX) || !Number.isFinite(raw.clientY)) return;
    if (activePointer !== null) return;
    activePointer = raw.pointerId;
    panning = raw.button === 2;
    lastX = raw.clientX;
    lastY = raw.clientY;
    if (Number.isFinite(raw.clientX) && Number.isFinite(raw.clientY)) {
      raw.preventDefault?.();
    }
    try {
      target.setPointerCapture?.(raw.pointerId);
    } catch {
      activePointer = null;
      return;
    }
  };

  const onPointerMove = (raw: PointerLike): void => {
    if (detached) return;
    orbit(raw);
  };

  const release = (raw: PointerLike): void => {
    if (activePointer === null || raw.pointerId !== activePointer) return;
    try {
      target.releasePointerCapture?.(raw.pointerId);
    } catch {
      activePointer = null;
      return;
    }
    activePointer = null;
  };

  const onWheel = (raw: WheelLike): void => {
    if (detached) return;
    raw.preventDefault?.();
    if (!Number.isFinite(raw.deltaY)) return;
    const camera = safeViewRead(() => view.getCamera());
    if (camera === null) return;
    const requested = camera.distance * Math.exp(raw.deltaY * settings.zoomSensitivity);
    const targetDistance = clamp(
      requested,
      Math.max(settings.minDistance, MIN_DISTANCE),
      Math.min(settings.maxDistance, MAX_DISTANCE),
    );
    const delta = Math.log(targetDistance / camera.distance);
    if (Number.isFinite(delta)) safeViewCall(() => view.zoom(delta));
  };

  const onPointerUp = (raw: PointerLike): void => {
    if (detached) return;
    release(raw);
  };

  const onContextMenu = (event: { preventDefault?: () => void }): void => event.preventDefault?.();
  target.addEventListener('contextmenu', onContextMenu as (event: never) => void);
  target.addEventListener('pointerdown', onPointerDown as (event: never) => void);
  target.addEventListener('pointermove', onPointerMove as (event: never) => void);
  target.addEventListener('pointerup', onPointerUp as (event: never) => void);
  target.addEventListener('pointercancel', onPointerUp as (event: never) => void);
  target.addEventListener('lostpointercapture', onPointerUp as (event: never) => void);
  target.addEventListener('wheel', onWheel as (event: never) => void, { passive: false });

  return (): void => {
    if (detached) return;
    detached = true;
    target.removeEventListener('contextmenu', onContextMenu as (event: never) => void);
    target.removeEventListener('pointerdown', onPointerDown as (event: never) => void);
    target.removeEventListener('pointermove', onPointerMove as (event: never) => void);
    target.removeEventListener('pointerup', onPointerUp as (event: never) => void);
    target.removeEventListener('pointercancel', onPointerUp as (event: never) => void);
    target.removeEventListener('lostpointercapture', onPointerUp as (event: never) => void);
    target.removeEventListener('wheel', onWheel as (event: never) => void);
    if (activePointer !== null) {
      try {
        target.releasePointerCapture?.(activePointer);
      } catch {
        activePointer = null;
      }
      activePointer = null;
    }
    if (target.style !== undefined) target.style.touchAction = previousTouchAction ?? '';
  };
}

function validateCanvas(canvas: unknown): CanvasLike {
  if (typeof canvas !== 'object' || canvas === null) {
    throw new CameraError('CAM-E001', 'attachOrbitControls requires a canvas element');
  }
  const value = canvas as Partial<CanvasLike>;
  if (
    typeof value.addEventListener !== 'function' ||
    typeof value.removeEventListener !== 'function'
  ) {
    throw new CameraError('CAM-E001', 'attachOrbitControls requires a canvas element');
  }
  return value as CanvasLike;
}

function normalizeOptions(options: OrbitControlsOptions): NormalizedOptions {
  const orbitSensitivity = positiveOr(options.orbitSensitivity, DEFAULT_ORBIT_SENSITIVITY);
  const zoomSensitivity = positiveOr(options.zoomSensitivity, DEFAULT_ZOOM_SENSITIVITY);
  const first = positiveOr(options.minDistance, MIN_DISTANCE);
  const second = positiveOr(options.maxDistance, MAX_DISTANCE);
  return {
    invertY: options.invertY === true,
    orbitSensitivity,
    zoomSensitivity,
    minDistance: Math.min(first, second),
    maxDistance: Math.max(first, second),
  };
}

function positiveOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function extent(css: number | undefined, backing: number | undefined): number {
  const value = css !== undefined && css > 0 ? css : backing;
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : 1;
}

function safeViewRead<T>(read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    if ((error as { readonly code?: unknown }).code === 'API-E001') return null;
    throw error;
  }
}

function safeViewCall(call: () => void): void {
  try {
    call();
  } catch (error) {
    if ((error as { readonly code?: unknown }).code === 'API-E001') return;
    throw error;
  }
}
