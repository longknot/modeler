import { describe, expect, it } from 'vitest';

import { lowerProgram, parse } from '../../../src/language/index.js';
import { parseFail } from '../../helpers.js';
import { errorCode, lowerSource, streamOk } from './helpers.js';

describe('lightrule declaration', () => {
  it('[LIGHT-R001] accepts one lightrule and rejects duplicates', () => {
    const parsed = parse(`
      lightrule LIGHTS
      startshape SCENE
      rule SCENE { VERTEX }
      rule LIGHTS { LIGHT { R 1 G 0.5 B 0.25 } }
    `);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const lowered = lowerSource(`
      lightrule LIGHTS
      startshape SCENE
      rule SCENE { VERTEX }
      rule LIGHTS { LIGHT { R 1 G 0.5 B 0.25 } }
    `);
    expect(lowered.settings.lightRule).toBe('LIGHTS');

    expect(
      parseFail(`
        lightrule A
        lightrule B
        startshape S
        rule S { }
      `).code,
    ).toBe('LANG-E011');
  });

  it('[LIGHT-R001] rejects duplicate lightrule declarations across imports', () => {
    const main = 'lightrule MAIN\nimport "mod"\nstartshape S\nrule S { }';
    const parsed = parse(main);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = lowerProgram(parsed.ast, main, {
      resolver: {
        resolve: (spec) =>
          spec === 'mod' ? 'lightrule MODULE\nrule MODULE { LIGHT { R 1 } }' : undefined,
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('LANG-E011');
  });

  it('[LIGHT-R001] emits no lights without a lightrule and rejects an unknown lightrule', () => {
    expect(streamOk('startshape S\nrule S { VERTEX }').lights).toEqual([]);

    expect(errorCode('lightrule MISSING\nstartshape S\nrule S { VERTEX }')).toBe('EVAL-E009');
  });
});
