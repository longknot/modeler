import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function stream(source: string) {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error('parse failed');
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error('lowering failed');
  const result = evaluate(lowered.document.scene, {
    seed: 0,
    t: 0,
    rng: createMulberry32(),
  });
  if (!result.ok) throw new Error(`evaluation failed: ${result.diagnostics[0]?.code}`);
  return result.stream;
}

describe('line profile path ids', () => {
  it('[EVAL-R017] assigns paths only with linerule', () => {
    const source = `
      startshape START
      linerule PROFILE
      rule START {
        MOVETO { z -1 } LINETO { z 1 }
        MOVETO { } LINETO { z 1 }
      }
      rule PROFILE { VERTEX { x 1 } VERTEX { y 1 } }
    `;
    const paths = stream(source)
      .commands.filter((command) => command.kind === 'segment')
      .map((command) => (command.kind === 'segment' ? command.path : undefined));
    expect(paths).toEqual([1, 2]);

    const plain = stream('startshape START\nrule START { MOVETO { z -1 } LINETO { z 1 } }');
    expect(plain.commands[0]).toMatchObject({ kind: 'segment' });
    if (plain.commands[0]?.kind === 'segment') expect(plain.commands[0].path).toBeUndefined();
  });
});
