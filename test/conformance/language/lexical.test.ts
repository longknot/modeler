import { describe, expect, it } from 'vitest';

import { lex } from '../../../src/language/index.js';
import { directiveNamed, firstRule, parseOk } from '../../helpers.js';

describe('lexical forms', () => {
  it('[LANG-R010] supports comments, dotted identifiers, and numeric forms', () => {
    const ast = parseOk('// line\n/* block */\nstartshape foo.bar\nrule R { x 1.5 y .5 z 1e-3 }');
    const rule = firstRule(ast);
    const transforms = rule.body.items;

    expect(transforms[0]).toMatchObject({ kind: 'transform', key: 'x', value: 1.5 });
    expect(transforms[1]).toMatchObject({ kind: 'transform', key: 'y', value: 0.5 });
    expect(transforms[2]).toMatchObject({ kind: 'transform', key: 'z', value: 0.001 });

    expect(directiveNamed(ast, 'startshape').values[0]).toMatchObject({
      kind: 'identifier',
      value: 'foo.bar',
    });
  });

  it('[LANG-R010] emits numeric signs as separate punctuation tokens', () => {
    const { tokens } = lex('-1');
    expect(tokens[0]).toMatchObject({ kind: 'punctuation', text: '-' });
    expect(tokens[1]).toMatchObject({ kind: 'number', value: 1 });
  });
});
