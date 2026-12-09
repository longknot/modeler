import { describe, expect, it } from 'vitest';

import { evaluateSource } from './helpers.js';

const SOURCE = `
  lightrule L
  selector PICK sequential
  wrapmode clamp
  startshape S
  rule S { PICK{} PICK{} }
  rule PICK { LIGHT { R 1 } VERTEX }
  rule PICK { LIGHT { R 2 } VERTEX }
  rule L { PICK{} }
`;

describe('light pass determinism', () => {
  it('[LIGHT-R005] uses selector state independent of the geometry pass', () => {
    const first = evaluateSource(SOURCE);
    const second = evaluateSource(SOURCE);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(first.stream.lights).toEqual([{ position: [0, 0, 0], color: [1, 0, 0], radius: 1 }]);
    expect(second.stream).toEqual(first.stream);
  });

  it('[LIGHT-R005] does not change the geometry command stream', () => {
    const withLights = evaluateSource(SOURCE);
    const withoutLights = evaluateSource(SOURCE.replace('lightrule L', ''));
    expect(withLights.ok).toBe(true);
    expect(withoutLights.ok).toBe(true);
    if (!withLights.ok || !withoutLights.ok) return;

    expect(withLights.stream.commands).toEqual(withoutLights.stream.commands);
  });
});
