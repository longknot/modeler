import { inflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { exportPNG } from '../../../src/export/index.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from '../render/helpers.js';
import { parsePng } from './helpers.js';

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe('offscreen PNG capture source', () => {
  it('[EXP-R006] encodes a requested-size capture independent of the visible viewport', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(100, 50, 1);
    backend.upload(geometryBuffers(6));
    backend.render(frame());
    gl.readPixelsImpl = (pixels, width, height) => {
      const rowBytes = width * 4;
      for (let row = 0; row < height; row++) {
        pixels.fill(row + 1, row * rowBytes, (row + 1) * rowBytes);
      }
    };

    const blob = await exportPNG(backend, 64, 32);
    const parsed = parsePng(await bytesOf(blob));

    expect(parsed.width).toBe(64);
    expect(parsed.height).toBe(32);

    const idat = Buffer.concat(
      parsed.chunks
        .filter((chunk) => chunk.type === 'IDAT')
        .map((chunk) => Buffer.from(chunk.data)),
    );
    const raw = new Uint8Array(inflateSync(idat));
    expect(raw[0]).toBe(0);
    expect(raw[1]).toBe(32);
    expect(raw[64 * 4 + 2]).toBe(31);
    expect(gl.readPixelsCalls).toHaveLength(1);
    expect(gl.readPixelsCalls[0]?.width).toBe(64);
    expect(gl.readPixelsCalls[0]?.height).toBe(32);
    expect(gl.viewports).toContainEqual([0, 0, 64, 32]);
    expect(gl.viewports.at(-1)).toEqual([0, 0, 100, 50]);
    expect(gl.deletedFramebuffers).toBe(1);
    expect(gl.deletedRenderbuffers).toBe(2);
    backend.dispose();
  });

  it('[EXP-R006] restores the state between captures at different sizes', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(320, 200, 1);
    backend.upload(geometryBuffers(3));
    backend.render(frame());
    gl.readPixelsImpl = (pixels) => pixels.fill(255);

    await exportPNG(backend, 16, 8);
    await exportPNG(backend, 48, 24);

    expect(gl.readPixelsCalls.map((call) => [call.width, call.height])).toEqual([
      [16, 8],
      [48, 24],
    ]);
    expect(gl.viewports.at(-1)).toEqual([0, 0, 320, 200]);
    expect(gl.deletedFramebuffers).toBe(2);
    expect(gl.deletedRenderbuffers).toBe(4);
    backend.dispose();
  });
});
