import { afterEach, describe, expect, it, vi } from 'vitest';

import { cameraFrame, createDefaultCamera } from '../../../src/camera/index.js';
import { RenderError, createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from './helpers.js';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('public api PNG export', () => {
  it('[API-R015] captures at the requested size and returns a PNG Blob', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);

    const blob = await view.exportPNG(2, 2);
    expect(blob.type).toBe('image/png');
    expect(backend.state.captures).toEqual([[2, 2]]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 8))).toEqual(PNG_SIGNATURE);
    view.dispose();
  });

  it('[API-R015] rejects invalid dimensions with EXP-E002', async () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    await expect(view.exportPNG(0, 1)).rejects.toMatchObject({ code: 'EXP-E002' });
    view.dispose();
  });

  it('[API-R015] re-renders accepted retained geometry without re-uploading', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    backend.state.uploads.length = 0;
    backend.state.renders.length = 0;

    await view.exportPNG(2, 2);
    expect(backend.state.uploads).toHaveLength(0);
    expect(backend.state.renders).toHaveLength(2);
    const expected = cameraFrame(createDefaultCamera(), 1);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );
    expect(backend.state.renders[0]?.cameraPosition).toEqual([0, 0, 10]);
    view.dispose();
  });

  it('[API-R015] rejects capture failures and pixel-length mismatches with EXP-E004', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);

    backend.setCapture(() => new Uint8Array(0));
    await expect(view.exportPNG(2, 2)).rejects.toMatchObject({ code: 'EXP-E004' });

    backend.setCapture(() => {
      throw new Error('capture failed');
    });
    await expect(view.exportPNG(2, 2)).rejects.toMatchObject({ code: 'EXP-E004' });
    view.dispose();
  });

  it('[API-R015] rejects encoding failures with EXP-E004', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    vi.stubGlobal(
      'Blob',
      class {
        constructor() {
          throw new Error('encoding failed');
        }
      },
    );
    await expect(view.exportPNG(2, 2)).rejects.toMatchObject({ code: 'EXP-E004' });
    view.dispose();
  });

  it('[API-R015] propagates a backend RenderError synchronously', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    backend.setRenderError(new RenderError('RND-E003', 'boom'));
    expect(() => view.exportPNG(1, 1)).toThrowError(RenderError);
    view.dispose();
  });

  it('[API-R015] throws API-E004 without a compiled scene', () => {
    const view = createModeler({ backend: fakeBackend() });
    expectModelerError(() => view.exportPNG(1, 1), 'API-E004');
    view.dispose();
  });

  it('[API-R015] throws API-E004 when the backend is unavailable', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    backend.setAvailable(false);
    expectModelerError(() => view.exportPNG(1, 1), 'API-E004');
    view.dispose();
  });
});
