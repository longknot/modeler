import { expect, it } from 'vitest';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { fakeCanvas, frame, geometryBuffers } from './helpers.js';

it('[RND-R175] [API-R037] WebGL2 retains unchanged ordered parts and rolls back rejected replacements', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  const a = geometryBuffers();
  const b = geometryBuffers();
  const upload = backend.uploadParts?.bind(backend);
  expect(upload).toBeTypeOf('function');
  if (!upload) throw Error('missing partition support');
  upload([a, b]);
  const writes = canvas.gl.count('bufferData');
  backend.render(frame());
  expect(
    canvas.gl
      .callsNamed('drawArrays')
      .slice(-2)
      .map((call) => call.args[2]),
  ).toEqual([3, 3]);
  upload([b, a, b]);
  expect(canvas.gl.count('bufferData')).toBe(writes);
  const next = { ...b, positions: b.positions.slice() };
  next.positions[0] = 0.1;
  upload([a, next]);
  expect(canvas.gl.count('bufferData')).toBe(writes + 5);
  const invalid = { ...next, positions: next.positions.slice() };
  invalid.positions[0] = Number.NaN;
  expect(() => upload([a, invalid])).toThrow(expect.objectContaining({ code: 'RND-E008' }));
  const before = canvas.gl.count('drawArrays');
  backend.render(frame());
  expect(canvas.gl.count('drawArrays')).toBe(before + 2);
  // Reusing a part preserves the accepted snapshot, not subsequently mutated input.
  a.positions[0] = Number.NaN;
  upload([a, next]);
  backend.resize(96, 80, 2);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(backend.isAvailable()).toBe(true);
  expect([canvas.asCanvas().width, canvas.asCanvas().height]).toEqual([192, 160]);
  backend.render(frame());
  backend.dispose();
  expect(canvas.gl.deletedTextures).toBe(canvas.gl.createdTextures);
});
