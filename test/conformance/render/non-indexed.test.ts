import { describe, expect, it } from 'vitest';

import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from './helpers.js';

describe('non-indexed drawing', () => {
  it('[RND-R008] uploads only array buffers, never an element array buffer', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    const targets = gl.callsNamed('bindBuffer').map((call) => call.args[0]);
    expect(targets).not.toContain(gl.ELEMENT_ARRAY_BUFFER);
    expect(targets.every((target) => target === gl.ARRAY_BUFFER)).toBe(true);
    backend.dispose();
  });

  it('[RND-R008] draws with one non-indexed TRIANGLES call', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(6));
    backend.render(frame());

    expect(gl.draws).toEqual([{ mode: gl.TRIANGLES, first: 0, count: 6 }]);
    expect(gl.drawElementsCalls).toBe(0);
    backend.dispose();
  });

  it('[RND-R008] an empty geometry upload issues no draw call', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(0));
    backend.render(frame());
    expect(gl.draws).toHaveLength(0);
    backend.dispose();
  });
});
