import { describe, expect, it } from 'vitest';

import { parseOk } from '../../helpers.js';

describe('AST spans', () => {
  it('[LANG-R002] records spans on AST nodes', () => {
    const ast = parseOk('rule R { FRAME { rz 90 } VERTEX }');
    const rule = ast.statements[0];
    if (rule?.kind !== 'rule') throw new Error('expected a rule');
    expect(rule.span.start).toBe(0);
    expect(rule.span.end).toBeGreaterThan(0);

    const frame = rule.body.items[0];
    if (frame?.kind !== 'command' || frame.body === null) {
      throw new Error('expected a FRAME command');
    }
    expect(frame.span.start).toBeGreaterThanOrEqual(rule.span.start);
    expect(frame.span.end).toBeLessThanOrEqual(rule.span.end);

    const transform = frame.body.items[0];
    if (transform?.kind !== 'transform') throw new Error('expected a transform');
    expect(transform.span.start).toBeGreaterThanOrEqual(frame.span.start);
    expect(transform.span.end).toBeLessThanOrEqual(frame.span.end);
  });
});
