import { describe, expect, it } from 'vitest';

import { RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers, identity } from './helpers.js';

function expectCode(run: () => Promise<unknown>, code: string): Promise<void> {
  return run().then(
    () => {
      throw new Error(`expected ${code}, but capture resolved`);
    },
    (error: unknown) => {
      expect(error).toBeInstanceOf(RenderError);
      expect((error as RenderError).code).toBe(code);
    },
  );
}

describe('offscreen PNG capture', () => {
  it('[RND-R010] renders and reads back at the requested size, independent of the viewport', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(100, 50, 1);
    backend.upload(geometryBuffers(6));
    backend.render(frame());

    let boundDuringRead: object | null = null;
    gl.readPixelsImpl = (pixels, width, height) => {
      boundDuringRead = gl.boundFramebuffer;
      const rowBytes = width * 4;
      for (let row = 0; row < height; row++) {
        pixels.fill(row % 256, row * rowBytes, (row + 1) * rowBytes);
      }
    };

    const pixels = await backend.capturePixels(640, 480);

    expect(pixels.length).toBe(640 * 480 * 4);
    expect(boundDuringRead).not.toBeNull();
    expect((boundDuringRead as unknown as { readonly kind?: string }).kind).toBe('framebuffer');
    expect(gl.createdFramebuffers).toBe(1);
    expect(gl.deletedFramebuffers).toBe(1);
    expect(gl.createdRenderbuffers).toBe(2);
    expect(gl.deletedRenderbuffers).toBe(2);
    expect(gl.renderbufferStorageCalls).toEqual([
      { target: gl.RENDERBUFFER, format: gl.RGBA8, width: 640, height: 480 },
      {
        target: gl.RENDERBUFFER,
        format: gl.DEPTH_COMPONENT16,
        width: 640,
        height: 480,
      },
    ]);
    expect(gl.framebufferRenderbufferCalls.map((call) => call.attachment)).toEqual([
      gl.COLOR_ATTACHMENT0,
      gl.DEPTH_ATTACHMENT,
    ]);
    expect(gl.framebufferRenderbufferCalls.map((call) => call.target)).toEqual([
      gl.FRAMEBUFFER,
      gl.FRAMEBUFFER,
    ]);
    for (const call of gl.framebufferRenderbufferCalls) {
      expect(call.renderbufferTarget).toBe(gl.RENDERBUFFER);
      expect(call.renderbuffer).not.toBeNull();
    }
    expect(gl.drawFramebufferBindings[0]).toBeNull();
    expect((gl.drawFramebufferBindings.at(-1) as unknown as { readonly kind?: string }).kind).toBe(
      'framebuffer',
    );
    expect(gl.readPixelsCalls).toEqual([
      {
        x: 0,
        y: 0,
        width: 640,
        height: 480,
        format: gl.RGBA,
        type: gl.UNSIGNED_BYTE,
      },
    ]);
    expect(gl.viewports).toContainEqual([0, 0, 640, 480]);
    expect(gl.viewports.at(-1)).toEqual([0, 0, 100, 50]);
    expect(gl.draws).toHaveLength(2);
    expect(gl.boundFramebuffer).toBeNull();
  });

  it('[RND-R010] returns top-down rows by flipping the GL readback', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(6));
    backend.render(frame());

    const width = 2;
    const height = 3;
    gl.readPixelsImpl = (pixels, captureWidth, captureHeight) => {
      const rowBytes = captureWidth * 4;
      for (let row = 0; row < captureHeight; row++) {
        pixels.fill(row + 1, row * rowBytes, (row + 1) * rowBytes);
      }
    };

    const pixels = await backend.capturePixels(width, height);
    const rowBytes = width * 4;
    expect(pixels[0]).toBe(3);
    expect(pixels[rowBytes]).toBe(2);
    expect(pixels[rowBytes * 2]).toBe(1);
  });

  it('[RND-R010] restores a previously bound framebuffer', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(10, 10, 1);
    backend.upload(geometryBuffers(3));
    backend.render(frame());

    const previous = { kind: 'framebuffer', id: 999 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
    await backend.capturePixels(4, 4);
    expect(gl.boundFramebuffer).toBe(previous);
    expect(gl.viewports.at(-1)).toEqual([0, 0, 10, 10]);
  });

  it('[RND-R010] captures a deep snapshot of the last rendered frame', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(3));
    const value = frame({
      bones: [identity()],
      cameraPosition: [1, 2, 3],
      lights: [{ position: [4, 5, 6], color: [0.25, 0.5, 0.75] }],
    });
    backend.render(value);

    value.viewProjection[0] = 99;
    const bones = value.bones as unknown as Float32Array[];
    const bone = bones[0];
    if (bone !== undefined) bone[0] = 7;
    const camera = value.cameraPosition as unknown as number[];
    camera[0] = 50;
    const lightsIn = value.lights as unknown as Array<{ position: number[]; color: number[] }>;
    const light = lightsIn[0];
    if (light !== undefined) {
      light.position[0] = 60;
      light.color[0] = 0.9;
    }
    gl.readPixelsImpl = () => {};

    await backend.capturePixels(4, 4);

    expect(gl.uniformMatrices.at(-2)?.[0]).toBe(1);
    expect(gl.uniformMatrices.at(-1)?.[0]).toBe(1);
    const cameras = gl.uniforms.filter(
      (uniform) => Array.isArray(uniform.value) && uniform.value.length === 3,
    );
    expect(cameras.at(-1)?.value).toEqual([1, 2, 3]);
    const lights = gl.uniforms.filter((uniform) => uniform.value instanceof Float32Array);
    expect(Array.from((lights.at(-2)?.value as Float32Array).subarray(0, 3))).toEqual([4, 5, 6]);
    expect(Array.from((lights.at(-1)?.value as Float32Array).subarray(0, 3))).toEqual([
      0.25, 0.5, 0.75,
    ]);
  });

  it('[RND-R010] rejects invalid dimensions with RND-E005', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    await expectCode(() => backend.capturePixels(0, 10), 'RND-E005');
    await expectCode(() => backend.capturePixels(10, 1.5), 'RND-E005');
    expect(gl.createdFramebuffers).toBe(0);
  });

  it('[RND-R010] rejects oversized capture dimensions before allocating resources', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    await expectCode(() => backend.capturePixels(2 ** 40, 1), 'RND-E005');
    expect(gl.createdFramebuffers).toBe(0);
    expect(gl.deletedFramebuffers).toBe(0);
    expect(gl.deletedRenderbuffers).toBe(0);
  });

  it('[RND-R010] rejects capture on a lost context with RND-E005', async () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());
    canvas.dispatch('webglcontextlost');
    await expectCode(() => backend.capturePixels(4, 4), 'RND-E005');
    expect(gl.createdFramebuffers).toBe(0);
  });

  it('[RND-R010] rejects capture after disposal with RND-E005', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.dispose();
    await expectCode(() => backend.capturePixels(4, 4), 'RND-E005');
  });

  it('[RND-R010] rejects an incomplete framebuffer and still cleans up', async () => {
    const gl = new FakeGL();
    gl.framebufferStatus = 0;
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(12, 8, 1);
    await expectCode(() => backend.capturePixels(4, 4), 'RND-E005');
    expect(gl.deletedFramebuffers).toBe(1);
    expect(gl.deletedRenderbuffers).toBe(2);
    expect(gl.boundFramebuffer).toBeNull();
    expect(gl.viewports.at(-1)).toEqual([0, 0, 12, 8]);
  });

  it('[RND-R010] restores state and cleans up when readPixels throws', async () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.resize(7, 9, 1);
    gl.readPixelsImpl = () => {
      throw new Error('readPixels failed');
    };
    await expectCode(() => backend.capturePixels(4, 4), 'RND-E005');
    expect(gl.deletedFramebuffers).toBe(1);
    expect(gl.deletedRenderbuffers).toBe(2);
    expect(gl.boundFramebuffer).toBeNull();
    expect(gl.viewports.at(-1)).toEqual([0, 0, 7, 9]);
  });

  it('[RND-R010] deletes partially created resources when allocation fails', async () => {
    const gl = new FakeGL();
    let created = 0;
    gl.createRenderbuffer = (): object => {
      created++;
      if (created === 2) throw new Error('renderbuffer allocation failed');
      gl.createdRenderbuffers++;
      return { kind: 'renderbuffer', id: created };
    };
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    await expectCode(() => backend.capturePixels(4, 4), 'RND-E005');
    expect(gl.deletedFramebuffers).toBe(1);
    expect(gl.deletedRenderbuffers).toBe(1);
  });
});
