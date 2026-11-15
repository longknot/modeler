import { expect } from 'vitest';

import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { RenderBackend, RenderFrame } from '../../../src/render/index.js';

export const TRIANGLE_SOURCE = 'startshape SCENE\nrule SCENE { LINETO { x 1 } }';
export const EMPTY_GEOMETRY_SOURCE = 'startshape SCENE\nrule SCENE { }';

export interface FakeBackendState {
  readonly uploads: GeometryBuffers[];
  readonly renders: RenderFrame[];
  readonly captures: Array<readonly [number, number]>;
  readonly calls: string[];
  disposals: number;
  available: boolean;
}

export interface FakeBackendOptions {
  readonly available?: boolean;
  readonly renderError?: Error;
  readonly disposeError?: Error;
  readonly capture?: (width: number, height: number) => Uint8Array;
}

export type FakeBackend = RenderBackend & {
  readonly state: FakeBackendState;
  setAvailable(available: boolean): void;
  setRenderError(error: Error | undefined): void;
  setCapture(capture: ((width: number, height: number) => Uint8Array) | undefined): void;
};

export function fakeBackend(options: FakeBackendOptions = {}): FakeBackend {
  let renderError = options.renderError;
  let capture = options.capture;
  const state: FakeBackendState = {
    uploads: [],
    renders: [],
    captures: [],
    calls: [],
    disposals: 0,
    available: options.available ?? true,
  };

  return {
    state,
    setAvailable(available: boolean): void {
      state.available = available;
    },
    setRenderError(error: Error | undefined): void {
      renderError = error;
    },
    setCapture(next): void {
      capture = next;
    },
    resize(): void {
      state.calls.push('resize');
    },
    upload(buffers: GeometryBuffers): void {
      state.calls.push('upload');
      state.uploads.push(buffers);
    },
    render(frame: RenderFrame): void {
      state.calls.push('render');
      state.renders.push(frame);
      if (renderError !== undefined) throw renderError;
    },
    isAvailable(): boolean {
      return state.available;
    },
    async capturePixels(width: number, height: number): Promise<Uint8Array> {
      state.calls.push('capturePixels');
      state.captures.push([width, height]);
      if (capture !== undefined) return capture(width, height);
      const pixels = new Uint8Array(width * height * 4);
      for (let index = 3; index < pixels.length; index += 4) pixels[index] = 255;
      return pixels;
    },
    dispose(): void {
      state.calls.push('dispose');
      state.disposals += 1;
      if (options.disposeError !== undefined) throw options.disposeError;
    },
  };
}

export function expectModelerError(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect((error as { readonly code?: string }).code).toBe(code);
    return;
  }
  throw new Error(`expected ModelerError ${code}`);
}

export function identityValues(): readonly number[] {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
