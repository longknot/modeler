import { describe, expect, it } from 'vitest';

import { BONE_CAP, RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers, identity } from './helpers.js';

function caughtCode(run: () => void): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    return error instanceof RenderError ? error.code : 'not-a-render-error';
  }
}

describe('bone indices and matrices', () => {
  it('[RND-R003] caps bones at 32', () => {
    expect(BONE_CAP).toBe(32);
  });

  it('[RND-R003] uploads bone indices as uint16 integer attributes', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    const bonePointers = gl.callsNamed('vertexAttribIPointer');
    expect(bonePointers).toHaveLength(1);
    expect(bonePointers[0]?.args).toEqual([4, 1, gl.UNSIGNED_SHORT, 0, 0]);
    backend.dispose();
  });

  it('[RND-R003] uploads a contiguous mat4[32] bone uniform', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    const matrix = Float32Array.from(identity());
    matrix[12] = 7;
    backend.render(frame({ bones: [matrix] }));

    const boneUpload = gl.uniformMatrices.find((value) => value.length === BONE_CAP * 16);
    expect(boneUpload).toBeDefined();
    expect(Array.from(boneUpload?.slice(0, 16) ?? [])).toEqual(Array.from(matrix));
    expect(boneUpload?.slice(16).every((value) => value === 0)).toBe(true);
    backend.dispose();
  });

  it('[RND-R003] rejects more than 32 bone matrices with RND-E004', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    const bones = Array.from({ length: BONE_CAP + 1 }, () => identity());
    expect(caughtCode(() => backend.render(frame({ bones })))).toBe('RND-E004');
    backend.dispose();
  });

  it('[RND-R003] rejects a non-mat4 bone with RND-E004', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    expect(caughtCode(() => backend.render(frame({ bones: [new Float32Array(15)] })))).toBe(
      'RND-E004',
    );
    backend.dispose();
  });

  it('[RND-R003] validates the bone frame even without uploaded geometry', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    const bones = Array.from({ length: BONE_CAP + 1 }, () => identity());
    expect(caughtCode(() => backend.render(frame({ bones })))).toBe('RND-E004');
    expect(gl.draws).toHaveLength(0);
    backend.dispose();
  });

  it('[RND-R003] accepts exactly 32 bone matrices', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    const bones = Array.from({ length: BONE_CAP }, () => identity());
    expect(() => backend.render(frame({ bones }))).not.toThrow();
    expect(gl.uniformMatrices.some((value) => value.length === BONE_CAP * 16)).toBe(true);
    backend.dispose();
  });

  it('[RND-R003] rejects an uploaded bone index of 32 with RND-E004', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    const buffers = geometryBuffers();
    const bones = Uint16Array.from(buffers.bones);
    bones[0] = BONE_CAP;
    expect(caughtCode(() => backend.upload({ ...buffers, bones }))).toBe('RND-E004');
    backend.dispose();
  });

  it('[RND-R003] a rejected upload leaves the previous geometry intact', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(3));
    backend.render(frame());
    const buffers = geometryBuffers(9);
    const bones = Uint16Array.from(buffers.bones);
    bones[0] = BONE_CAP;
    expect(caughtCode(() => backend.upload({ ...buffers, bones }))).toBe('RND-E004');

    backend.render(frame());
    expect(gl.draws.map((draw) => draw.count)).toEqual([3, 3]);
    backend.dispose();
  });
});
