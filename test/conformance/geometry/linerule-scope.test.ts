import { describe, expect, it } from 'vitest';

import { geometry } from './linerule-helpers.js';

const PROFILE = `
  rule PROFILE {
    VERTEX { x 1 }
    VERTEX { y 1 }
    VERTEX { x -1 }
    VERTEX { y -1 }
  }
`;

function scene(command: string): string {
  return `
    startshape START
    linerule PROFILE
    // ALINETO adds the local target to the previous endpoint; use z2 here
    // to retain the same nonzero segment tested for every profile selector.
    rule START { MOVETO { z -1 } ${command} { z ${command === 'ALINETO' ? 2 : 1} } }
    ${PROFILE}
  `;
}

describe('line profile scope', () => {
  it('[GEO-R020] profiles LINETO and ALINETO only', () => {
    expect(geometry(scene('LINETO')).positions).toHaveLength(18 * 4);
    expect(geometry(scene('ALINETO')).positions).toHaveLength(18 * 4);
    expect(geometry(scene('SLINETO')).positions).toHaveLength(6 * 4);
    expect(geometry(scene('BLENDTO')).positions).toHaveLength(48 * 4);
    expect(geometry(scene('AMOVETO')).positions).toHaveLength(6 * 4);
  });

  it('[GEO-R020] skips caps for paths containing deferred commands', () => {
    const source = `
      startshape START
      linerule PROFILE
      rule START { MOVETO { z -1 } SLINETO { z 1 } }
      rule PROFILE {
        VERTEX { x 1 }
        VERTEX { y 1 }
        VERTEX { x -1 }
        VERTEX { y -1 }
        CLOSE
        CAP
      }
    `;
    expect(geometry(source).positions).toHaveLength(6 * 4);
  });
});
