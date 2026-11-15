import { describe, expect, it } from 'vitest';

import { parseFail, parseOk } from '../../helpers.js';

describe('parameter, preset, and import syntax', () => {
  it('[LANG-R017] parses parameter and preset declarations', () => {
    const ast = parseOk(`
      param int protons = 2 [1, 10]
      param float speed = 1.5 [0, 5]
      param bool enabled = true
      param enum style = fast { fast, slow }
      preset quick { protons = 3, style = slow }
    `);

    const params = ast.statements.filter((statement) => statement.kind === 'param');
    expect(params).toHaveLength(4);
    expect(params[0]).toMatchObject({
      kind: 'param',
      name: 'protons',
      paramType: 'int',
      min: 1,
      max: 10,
      defaultValue: { kind: 'number', value: 2 },
    });
    expect(params[2]).toMatchObject({
      name: 'enabled',
      defaultValue: { kind: 'boolean', value: true },
    });
    expect(params[3]).toMatchObject({
      name: 'style',
      items: ['fast', 'slow'],
      defaultValue: { kind: 'identifier', value: 'fast' },
    });

    const preset = ast.statements.find((statement) => statement.kind === 'preset');
    expect(preset).toMatchObject({
      kind: 'preset',
      name: 'quick',
      assignments: [
        { name: 'protons', value: { kind: 'number', value: 3 } },
        { name: 'style', value: { kind: 'identifier', value: 'slow' } },
      ],
    });
  });

  it('[LANG-R017] parses imports and $name references', () => {
    const ast = parseOk(`
      import "shared/model"
      rule R $weight { x $size rx $angle d }
      duration $seconds
    `);

    expect(ast.statements[0]).toMatchObject({ kind: 'import', spec: 'shared/model' });
    const rule = ast.statements.find((statement) => statement.kind === 'rule');
    expect(rule).toMatchObject({ kind: 'rule', weightParam: 'weight' });
    if (rule?.kind === 'rule') {
      expect(rule.body.items[0]).toMatchObject({ kind: 'transform', param: 'size' });
      expect(rule.body.items[1]).toMatchObject({ kind: 'transform', param: 'angle', unit: 'd' });
    }
    const duration = ast.statements.find((statement) => statement.kind === 'directive');
    expect(duration).toMatchObject({
      name: 'duration',
      values: [{ kind: 'paramref', name: 'seconds' }],
    });
  });

  it('[LANG-R017] rejects $name outside numeric value positions', () => {
    expect(parseFail('isosurface S { xyz $a 1 2 }').code).toBe('LANG-E013');
    expect(parseFail('startshape $shape').code).toBe('LANG-E013');
    expect(parseFail('isosurface S { function { $a } }').code).toBe('EXPR-E001');
  });

  it('[LANG-R017] requires param and import declarations to stay on one line', () => {
    expect(parseFail('param int a = 1 extra').code).toBe('LANG-E014');
    expect(parseFail('param int a =\n1').code).toBe('LANG-E014');
    expect(parseFail('param int a = 1 [1,\n2]').code).toBe('LANG-E014');
    expect(parseFail('param enum a = x { x,\ny }').code).toBe('LANG-E014');
    expect(parseFail('import\n"a"').code).toBe('LANG-E014');
    expect(parseFail('import "a" 1').code).toBe('LANG-E014');
    expect(parseFail('import "a" "b"').code).toBe('LANG-E009');
  });

  it('[LANG-R017] treats following-line ranges and item lists as new top-level statements', () => {
    expect(parseFail('param int a = 1\n[1, 2]').code).toBe('LANG-E009');
    expect(parseFail('param enum a = x\n{ x }').code).toBe('LANG-E009');
  });

  it('[LANG-R017] rejects signed parameter references', () => {
    expect(parseFail('rule R { x -$size }').code).toBe('LANG-E014');
    expect(parseFail('rule R +$weight { VERTEX }').code).toBe('LANG-E014');
    expect(parseFail('duration -$seconds').code).toBe('LANG-E014');
  });
});
