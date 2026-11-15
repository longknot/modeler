import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import type { IsosurfaceDef } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { command, ok, rule, scene, scriptedRng, transform } from '../evaluator/helpers.js';
import { axisRange, definition, functionProperty, variable } from './helpers.js';

const BLOB: IsosurfaceDef = definition('BLOB', [
  axisRange('xyz', -1, 1, 4),
  functionProperty(variable('x')),
]);

function run(rules: Parameters<typeof scene>[0], isosurfaces: readonly IsosurfaceDef[]) {
  return evaluate(scene(rules, { settings: { startshape: 'START', isosurfaces } }), {
    seed: 1,
    t: 0,
    rng: scriptedRng([0]),
  });
}

describe('evaluator isosurface commands', () => {
  it('[EVAL-R009] emits isosurface commands with body-transformed frames', () => {
    const result = ok(
      run(
        [
          rule(
            'START',
            1,
            command('BLOB', { kind: 'shape', items: [transform('x', 2)] }),
            command('VERTEX'),
          ),
        ],
        [BLOB],
      ),
    );
    expect(result.commands).toHaveLength(2);
    expect(result.commands[0]).toMatchObject({
      kind: 'isosurface',
      name: 'BLOB',
      frame: { position: [2, 0, 0] },
    });
    expect(result.commands[1]).toMatchObject({ kind: 'vertex', frame: { position: [0, 0, 0] } });
  });

  it('[EVAL-R009] resolves rule groups and drawables before isosurfaces', () => {
    const ruleShadow = ok(
      run(
        [rule('START', 1, command('BLOB')), rule('BLOB', 1, transform('x', 5), command('VERTEX'))],
        [definition('BLOB', [functionProperty(binaryX())])],
      ),
    );
    expect(ruleShadow.commands).toHaveLength(1);
    expect(ruleShadow.commands[0]).toMatchObject({
      kind: 'vertex',
      frame: { position: [5, 0, 0] },
    });

    const drawableShadow = ok(
      run(
        [rule('START', 1, command('VERTEX'))],
        [definition('VERTEX', [functionProperty(variable('x'))])],
      ),
    );
    expect(drawableShadow.commands[0]?.kind).toBe('isosurface');

    const unknown = run([rule('START', 1, command('MISSING'))], []);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.diagnostics[0]?.code).toBe('EVAL-E006');
  });

  it('[EVAL-R009] matches isosurface names exactly and uses the last duplicate', () => {
    const mismatch = run([rule('START', 1, command('blob'))], [BLOB]);
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.diagnostics[0]?.code).toBe('EVAL-E006');

    const exact = ok(
      run(
        [rule('START', 1, command('blob'))],
        [definition('blob', [functionProperty(variable('x'))])],
      ),
    );
    expect(exact.commands[0]).toMatchObject({ kind: 'isosurface', name: 'blob' });

    const duplicates = ok(
      run(
        [rule('START', 1, command('BLOB'))],
        [definition('BLOB', [functionProperty(variable('x'))]), BLOB],
      ),
    );
    expect(duplicates.commands).toHaveLength(1);
    expect(duplicates.commands[0]).toMatchObject({ kind: 'isosurface', name: 'BLOB' });
  });

  it('[EVAL-R009][IR-R015] preserves a declared name that shadows a built-in end to end', () => {
    const source = 'isosurface vertex { function { x } }\nstartshape S\nrule S { vertex }';
    const parsed = parse(source);
    if (!parsed.ok) throw new Error(`expected parse ok: ${parsed.diagnostics[0]?.code}`);
    const lowered = lowerProgram(parsed.ast, source);
    if (!lowered.ok) throw new Error(`expected lowering ok: ${lowered.diagnostics[0]?.code}`);
    const result = ok(evaluate(lowered.document.scene, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(result.commands).toHaveLength(1);
    expect(result.commands[0]).toMatchObject({ kind: 'isosurface', name: 'vertex' });
  });
});

function binaryX() {
  return variable('x');
}
