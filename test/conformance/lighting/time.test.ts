import { describe, expect, it } from 'vitest';

import { evaluateSource } from './helpers.js';

const SOURCE = `
  lightrule L
  startshape S
  fps 10
  maxiter 20
  rule S { }
  rule L : PATH { LIGHT { R 1 } }
  rule PATH fps 10 { 2/2*{x 1} FRAME{} }
`;

describe('animated lights', () => {
  it('[LIGHT-R009] samples the light rule at the current t', () => {
    const atZero = evaluateSource(SOURCE, 0);
    const atHalf = evaluateSource(SOURCE, 0.05);
    const atEnd = evaluateSource(SOURCE, 1);
    expect(atZero.ok && atHalf.ok && atEnd.ok).toBe(true);
    if (!atZero.ok || !atHalf.ok || !atEnd.ok) return;

    expect(atZero.stream.lights?.[0]?.position).toEqual([0.5, 0, 0]);
    expect(atHalf.stream.lights?.[0]?.position).toEqual([0.75, 0, 0]);
    expect(atEnd.stream.lights?.[0]?.position).toEqual([1, 0, 0]);
  });
});
