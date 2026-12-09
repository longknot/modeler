import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function evaluateSource(source: string) {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error('parse failed');
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error('lowering failed');
  return evaluate(lowered.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
}

describe('line profile evaluation', () => {
  it('[EVAL-R016] collects a profile independently of geometry output', () => {
    const result = evaluateSource(`
      startshape START
      linerule PROFILE
      rule START { LINETO { z 1 } }
      rule PROFILE {
        VERTEX { x 1 }
        VERTEX { y 1 }
        CLOSE
        CAP
      }
    `);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stream.commands).toHaveLength(1);
    expect(result.stream.lineProfile).toMatchObject({
      closed: true,
      cap: true,
      points: [{ position: [1, 0, 0] }, { position: [0, 1, 0] }],
    });
  });

  it('[EVAL-R016] reports unknown rules, missing CLOSE, and non-finite profiles', () => {
    const unknown = evaluateSource(`
      startshape START
      linerule MISSING
      rule START { VERTEX }
    `);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.diagnostics[0]?.code).toBe('EVAL-E009');

    const cap = evaluateSource(`
      startshape START
      linerule PROFILE
      rule START { VERTEX }
      rule PROFILE { VERTEX { x 1 } CAP }
    `);
    expect(cap.ok).toBe(false);
    if (!cap.ok) expect(cap.diagnostics[0]?.code).toBe('GEO-E005');

    const nonFinite = evaluateSource(`
      startshape START
      linerule PROFILE
      rule START { VERTEX }
      rule PROFILE { FRAME { x 1e308 } FRAME { x 1e308 } VERTEX { x 1 } }
    `);
    expect(nonFinite.ok).toBe(false);
    if (!nonFinite.ok) expect(nonFinite.diagnostics[0]?.code).toBe('GEO-E005');
  });
});
