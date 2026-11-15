import { describe, expect, it } from 'vitest';

import { ExportError, exportPNG, exportSTL } from '../../../src/export/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { geometry, imageData } from './helpers.js';

async function expectCode(run: () => Promise<unknown>, code: string): Promise<void> {
  let caught: unknown;
  try {
    await run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ExportError);
  expect((caught as ExportError).code).toBe(code);
}

function expectSyncCode(run: () => unknown, code: string): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ExportError);
  expect((caught as ExportError).code).toBe(code);
}

describe('export error codes', () => {
  it('[EXP-R007] rejects non-positive, fractional, and non-finite PNG dimensions', async () => {
    let captures = 0;
    const source = {
      capturePixels: async (width: number, height: number): Promise<Uint8Array> => {
        captures++;
        return imageData(width, height);
      },
    };

    await expectCode(() => exportPNG(source, 0, 1), 'EXP-E002');
    await expectCode(() => exportPNG(source, 1, -1), 'EXP-E002');
    await expectCode(() => exportPNG(source, 1.5, 1), 'EXP-E002');
    await expectCode(() => exportPNG(source, Number.NaN, 1), 'EXP-E002');
    await expectCode(() => exportPNG(source, 1, Number.POSITIVE_INFINITY), 'EXP-E002');
    await expectCode(() => exportPNG(source, 0x80000000, 1), 'EXP-E002');
    await expectCode(() => exportPNG(source, 0x100000000, 1), 'EXP-E002');
    expect(captures).toBe(0);
  });

  it('[EXP-R007] reports triangle-count overflow as EXP-E003', () => {
    const buffers = geometry([]);
    const positions = { length: 12 * 0x100000000 } as unknown as Float32Array;
    expectSyncCode(() => exportSTL({ ...buffers, positions } as GeometryBuffers), 'EXP-E003');
  });

  it('[EXP-R007] maps an unallocatable maximum-triangle STL to EXP-E003', () => {
    const buffers = geometry([]);
    const positions = { length: 12 * 0xffffffff } as unknown as Float32Array;
    expectSyncCode(() => exportSTL({ ...buffers, positions } as GeometryBuffers), 'EXP-E003');
  });

  it('[EXP-R007] rejects missing positions with EXP-E001', () => {
    expectSyncCode(() => exportSTL({} as GeometryBuffers), 'EXP-E001');
  });

  it('[EXP-R007] maps capture rejection to EXP-E004', async () => {
    const source = {
      capturePixels: async (): Promise<Uint8Array> => {
        throw new Error('capture exploded');
      },
    };
    await expectCode(() => exportPNG(source, 1, 1), 'EXP-E004');
  });

  it('[EXP-R007] maps a pixel-length mismatch to EXP-E004', async () => {
    const source = {
      capturePixels: async (): Promise<Uint8Array> => new Uint8Array(3),
    };
    await expectCode(() => exportPNG(source, 1, 1), 'EXP-E004');
  });

  it('[EXP-R007] rejects non-Uint8Array capture output with EXP-E004', async () => {
    const source = {
      capturePixels: async (): Promise<Uint8Array> => [0, 0, 0, 255] as unknown as Uint8Array,
    };
    await expectCode(() => exportPNG(source, 1, 1), 'EXP-E004');
  });

  it('[EXP-R007] maps an encoding failure to EXP-E004', async () => {
    const source = {
      capturePixels: async (): Promise<Uint8Array> => imageData(1, 1),
    };
    const original = globalThis.Blob;
    try {
      globalThis.Blob = class {
        constructor() {
          throw new Error('blob construction failed');
        }
      } as unknown as typeof Blob;
      await expectCode(() => exportPNG(source, 1, 1), 'EXP-E004');
    } finally {
      globalThis.Blob = original;
    }
  });
});
