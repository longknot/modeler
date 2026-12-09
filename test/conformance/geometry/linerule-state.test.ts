import { describe, expect, it } from 'vitest';

import { evaluateSource } from './linerule-helpers.js';

describe('line profile pass state', () => {
  it('[GEO-R021] uses selector state independent of geometry', () => {
    const source = `
      startshape START
      linerule PROFILE
      selector PICK sequential
      rule START {
        PICK { }
        PICK { }
        LINETO { z 1 }
      }
      rule PICK { VERTEX { x 1 } }
      rule PICK { VERTEX { x 2 } }
      rule PROFILE { PICK { } }
    `;
    const first = evaluateSource(source);
    const second = evaluateSource(source);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.stream.lineProfile?.points[0]?.position).toEqual([1, 0, 0]);
    expect(second.stream.lineProfile).toEqual(first.stream.lineProfile);
  });
});
