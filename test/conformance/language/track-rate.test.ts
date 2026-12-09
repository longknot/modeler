import { describe, expect, it } from 'vitest';

import { directiveNamed, firstRule, parseFail, parseOk } from '../../helpers.js';

describe('track rate and maxiter directives', () => {
  it('[LANG-R020] parses scene and rule fps', () => {
    const ast = parseOk('fps 24\nrule R fps 30 { VERTEX }');

    expect(directiveNamed(ast, 'fps').values[0]).toMatchObject({ kind: 'number', value: 24 });
    expect(firstRule(ast).fps).toBe(30);
    expect(parseFail('rule R { fps 30 }').code).toBe('LANG-E009');
    expect(parseFail('fps 0').code).toBe('LANG-E013');

    const refs = parseOk('param int rate = 30\nfps $rate\nrule R fps $rate { VERTEX }');
    expect(directiveNamed(refs, 'fps').values[0]).toMatchObject({ kind: 'paramref', name: 'rate' });
    expect(firstRule(refs).fpsParam).toBe('rate');
  });

  it('[LANG-R021] parses maxiter and rejects invalid values', () => {
    const ast = parseOk('maxiter 5000\nrule R { VERTEX }');

    expect(directiveNamed(ast, 'maxiter').values[0]).toMatchObject({ kind: 'number', value: 5000 });
    expect(parseFail('maxiter 0').code).toBe('LANG-E013');
    expect(parseFail('maxiter 1.5').code).toBe('LANG-E013');

    const refs = parseOk('param int limit = 5000\nmaxiter $limit\nrule R { VERTEX }');
    expect(directiveNamed(refs, 'maxiter').values[0]).toMatchObject({
      kind: 'paramref',
      name: 'limit',
    });
  });
});
