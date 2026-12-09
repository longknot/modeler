import { describe, expect, it } from 'vitest';

import { evaluateSource } from './helpers.js';

const SOURCE = `
  camerarule CAM
  startshape S
  fps 10
  maxiter 20
  rule S { }
  rule CAM { FRAME { z -10 } FRAME { x 1 } }
`;

describe('animated scene camera', () => {
  it('[CAM-R017] samples the camera pose at the current t', () => {
    const atZero = evaluateSource(SOURCE, 0);
    const atHalf = evaluateSource(SOURCE, 0.05);
    const atEnd = evaluateSource(SOURCE, 1);
    expect(atZero.ok && atHalf.ok && atEnd.ok).toBe(true);
    if (!atZero.ok || !atHalf.ok || !atEnd.ok) return;

    expect(atZero.stream.camera?.position).toEqual([0, 0, -10]);
    expect(atHalf.stream.camera?.position).toEqual([0.5, 0, -10]);
    expect(atEnd.stream.camera?.position).toEqual([1, 0, -10]);
  });
});
