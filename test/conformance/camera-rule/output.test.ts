import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('evaluated camera output', () => {
  it('[CAM-R018] exposes the scene camera adjacent to commands', () => {
    const stream = streamOk(`
      camerarule CAM
      startshape S
      rule S { VERTEX }
      rule CAM { FRAME { z -10 } }
    `);

    expect(stream.commands).toHaveLength(1);
    expect(stream.camera).toEqual({ position: [0, 0, -10], orientation: [0, 0, 0, 1] });
  });
});
