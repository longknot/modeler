import { describe, expect, it } from 'vitest';

import { evaluateSource, streamOk } from './helpers.js';

describe('camera pass state', () => {
  it('[CAM-R013] uses selector state independent of geometry', () => {
    const source = `
      camerarule CAM
      selector PICK sequential
      wrapmode clamp
      startshape S
      rule S { PICK{} PICK{} VERTEX }
      rule PICK { FRAME { z -10 } }
      rule PICK { FRAME { z -20 } }
      rule CAM { PICK{} }
    `;
    const first = evaluateSource(source);
    const second = evaluateSource(source);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(first.stream.camera?.position).toEqual([0, 0, -10]);
    expect(second.stream).toEqual(first.stream);
  });

  it('[CAM-R013] ignores geometry drawables in the camera pass', () => {
    const stream = streamOk(`
      camerarule CAM
      startshape S
      rule S { }
      rule CAM { LINETO { x 5 } FRAME { z -10 } }
    `);
    expect(stream.commands).toEqual([]);
    expect(stream.camera?.position).toEqual([0, 0, -10]);
  });
});
