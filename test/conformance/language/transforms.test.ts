import { describe, expect, it } from 'vitest';

import { firstRule, parseFail, parseOk } from '../../helpers.js';

describe('transforms', () => {
  it('[LANG-R007] parses keys, units, and array refs', () => {
    const ast = parseOk('rule R { FRAME { rz 90 x 2 R 0.5 rz 1 r s 2 } }\nuniform u[1] 1 2');
    const rule = firstRule(ast);
    const frame = rule.body.items[0];
    if (frame === undefined || frame.kind !== 'command' || frame.body === null) {
      throw new Error('expected a FRAME command with a body');
    }

    const transforms = frame.body.items;
    expect(transforms[0]).toMatchObject({ kind: 'transform', key: 'rz' });
    const degrees = transforms[0];
    if (degrees?.kind === 'transform') {
      expect(degrees.value).toBeCloseTo(Math.PI / 2);
    }

    expect(transforms[1]).toMatchObject({ kind: 'transform', key: 'x', value: 2 });
    expect(transforms[2]).toMatchObject({ kind: 'transform', key: 'R', value: 0.5 });

    const radians = transforms[3];
    if (radians?.kind === 'transform') {
      expect(radians.value).toBeCloseTo(1);
      expect(radians.unit).toBe('r');
    }

    expect(transforms[4]).toMatchObject({ kind: 'transform', key: 's', value: 2 });

    const uniform = ast.statements.find(
      (statement) => statement.kind === 'directive' && statement.name === 'uniform',
    );
    expect(uniform?.kind).toBe('directive');
    if (uniform?.kind === 'directive') {
      expect(uniform.values[0]).toMatchObject({ kind: 'arrayref', index: 1 });
    }
  });

  it('[LANG-R007] rejects unknown units and units on non-rotation keys', () => {
    expect(parseFail('rule R { rz 90 bogus }').code).toBe('LANG-E007');
    expect(parseFail('rule R { x 1 radians }').code).toBe('LANG-E009');
  });

  it('[LANG-R007] accepts signed uniform values', () => {
    const ast = parseOk('uniform u[0] -2 +3');
    const uniform = ast.statements[0];
    if (uniform?.kind !== 'directive') throw new Error('expected uniform');
    expect(uniform.values[1]).toMatchObject({ kind: 'number', value: -2 });
    expect(uniform.values[2]).toMatchObject({ kind: 'number', value: 3 });
  });
});
