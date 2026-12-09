import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { EvalResult } from '../../../src/evaluator/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function evaluateSource(source: string): EvalResult {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.diagnostics[0]?.code}`);
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error(`lowering failed: ${lowered.diagnostics[0]?.code}`);
  return evaluate(lowered.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
}

function stream(source: string) {
  const result = evaluateSource(source);
  if (!result.ok) throw new Error(`evaluation failed: ${result.diagnostics[0]?.code}`);
  return result.stream;
}

function errorCode(source: string): string | undefined {
  const result = evaluateSource(source);
  return result.ok ? undefined : result.diagnostics[0]?.code;
}

function paths(source: string): Array<number | undefined> {
  return stream(source)
    .commands.filter((command) => command.kind === 'segment')
    .map((command) => (command.kind === 'segment' ? command.path : undefined));
}

describe('multiple line profiles in the evaluator', () => {
  it('[EVAL-R018] evaluates default and named profiles once and selects segments', () => {
    const result = stream(`
      startshape START
      linerule DEFAULT
      rule START { MOVETO { z -1 } LINETO(ROUND) { z 1 } }
      rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
      rule ROUND { VERTEX { x 2 } VERTEX { y 2 } }
    `);
    expect(result.lineProfile?.points.map((point) => point.position)).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
    expect(result.lineProfiles?.ROUND?.points.map((point) => point.position)).toEqual([
      [2, 0, 0],
      [0, 2, 0],
    ]);
    const segment = result.commands.find((command) => command.kind === 'segment');
    expect(segment).toMatchObject({ kind: 'segment', profile: 'ROUND' });
  });

  it('[EVAL-R018] supports explicit-only profiles and normalizes default-equal selectors', () => {
    const explicitOnly = stream(`
      startshape START
      rule START { MOVETO { z -1 } LINETO(PROFILE) { z 1 } }
      rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } }
    `);
    expect(explicitOnly.lineProfile).toBeUndefined();
    expect(explicitOnly.lineProfiles?.PROFILE).toBeDefined();
    expect(explicitOnly.commands.find((command) => command.kind === 'segment')).toMatchObject({
      kind: 'segment',
      profile: 'PROFILE',
    });

    const normalized = stream(`
      startshape START
      linerule DEFAULT
      rule START { MOVETO { z -1 } LINETO(DEFAULT) { z 1 } }
      rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
    `);
    expect(normalized.lineProfile).toBeDefined();
    expect(normalized.lineProfiles).toBeUndefined();
    expect(normalized.commands.find((command) => command.kind === 'segment')).not.toHaveProperty(
      'profile',
    );
  });

  it('[EVAL-R018] rejects unknown named profiles and keeps auxiliary selectors inert', () => {
    expect(
      errorCode(`
        startshape START
        rule START { MOVETO { z -1 } LINETO(MISSING) { z 1 } }
      `),
    ).toBe('EVAL-E009');

    for (const source of [
      `
        startshape START
        linerule GOOD
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule GOOD { VERTEX { x 1 } VERTEX { y 1 } LINETO(MISSING) { z 1 } }
      `,
      `
        startshape START
        lightrule LIGHTS
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule LIGHTS { LIGHT { x 1 } LINETO(MISSING) { z 1 } }
      `,
      `
        startshape START
        camerarule CAMERA
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule CAMERA { FRAME { z -5 } LINETO(MISSING) { z 1 } }
      `,
      `
        startshape START
        camerarule CAMERA
        cameratarget TARGET
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule CAMERA { FRAME { z -5 } }
        rule TARGET { FRAME { x 1 } LINETO(MISSING) { z 1 } }
      `,
      `
        startshape START
        rule START : TRACK { VERTEX }
        rule TRACK { LINETO(MISSING) { z 1 } }
      `,
    ]) {
      const evaluated = stream(source);
      const baseline = stream(source.replace('LINETO(MISSING)', 'LINETO'));
      expect(evaluated.lineProfiles).toBeUndefined();
      expect(evaluated.commands).toEqual(baseline.commands);
    }
  });

  it('[EVAL-R018] resets pass-local state for each named profile', () => {
    const result = stream(`
      startshape START
      selector P sequential
      rule START { MOVETO { z -1 } LINETO(A) { z 1 } LINETO(B) { z 1 } }
      rule A { P {} }
      rule B { P {} }
      rule P { VERTEX { x 1 } }
      rule P { VERTEX { x 2 } }
    `);
    expect(result.lineProfiles?.A?.points[0]?.position[0]).toBe(1);
    expect(result.lineProfiles?.B?.points[0]?.position[0]).toBe(1);
  });

  it('[EVAL-R017] activates path ids for default and reachable explicit selectors only', () => {
    expect(
      paths(`
        startshape START
        linerule DEFAULT
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule DEFAULT { VERTEX { x 1 } VERTEX { y 1 } }
      `),
    ).toEqual([1]);

    expect(
      paths(`
        startshape START
        rule START { MOVETO { z -1 } LINETO(PROFILE) { z 1 } }
        rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } }
      `),
    ).toEqual([1]);

    expect(
      paths(`
        startshape START
        rule START { MOVETO { z -1 } LINETO { z 1 } }
        rule UNUSED { LINETO(PROFILE) { z 1 } }
        rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } }
      `),
    ).toEqual([undefined]);

    expect(
      paths(`
        startshape START
        rule START { MOVETO { z -1 } LINETO { z 1 } }
      `),
    ).toEqual([undefined]);
  });
});
