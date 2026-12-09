import { describe, expect, it } from 'vitest';

import {
  DEFAULT_FAR,
  DEFAULT_FOV,
  DEFAULT_NEAR,
  cameraPoseFrame,
} from '../../../src/camera/index.js';
import { errorCode } from './helpers.js';

describe('camera rule errors', () => {
  it('[CAM-R014] rejects unknown camera rules and empty camera tracks', () => {
    expect(errorCode('camerarule MISSING\nstartshape S\nrule S { }')).toBe('EVAL-E009');

    expect(errorCode('camerarule CAM\nstartshape S\nrule S { }\nrule CAM { VERTEX }')).toBe(
      'CAM-E002',
    );
  });

  it('[CAM-R014] rejects degenerate orientations and non-finite positions', () => {
    try {
      cameraPoseFrame(
        { position: [0, 0, -10], orientation: [0, 0, 0, 0] },
        DEFAULT_FOV,
        1,
        DEFAULT_NEAR,
        DEFAULT_FAR,
      );
      throw new Error('expected a camera error');
    } catch (error) {
      expect(error).toMatchObject({ code: 'CAM-E002' });
    }
    try {
      cameraPoseFrame(
        { position: [Number.POSITIVE_INFINITY, 0, -10], orientation: [0, 0, 0, 1] },
        DEFAULT_FOV,
        1,
        DEFAULT_NEAR,
        DEFAULT_FAR,
      );
      throw new Error('expected a camera error');
    } catch (error) {
      expect(error).toMatchObject({ code: 'CAM-E002' });
    }
    expect(
      errorCode(
        `
      camerarule CAM
      startshape S
      fps 1
      rule S { }
      rule CAM { FRAME { x 1e308 } FRAME { x 1e308 } }
    `,
        1,
      ),
    ).toBe('CAM-E002');
  });
});
