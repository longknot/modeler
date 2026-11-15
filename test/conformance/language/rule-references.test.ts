import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { lowerProgram } from '../../../src/language/index.js';
import { firstRule, parseFail, parseOk } from '../../helpers.js';

function commandNames(source: string): string[] {
  return firstRule(parseOk(source)).body.items.map((item) =>
    item.kind === 'command' ? item.name : item.kind,
  );
}

describe('rule references', () => {
  it('[LANG-R013] accepts rule references with and without nested shapes', () => {
    expect(commandNames('rule TREE { TREE { LINETO } }')).toEqual(['TREE']);
    expect(commandNames('rule Alpha { Beta } rule Beta { VERTEX }')).toEqual(['Beta']);
    expect(commandNames('rule R { TREE } rule TREE { VERTEX }')).toEqual(['TREE']);

    const ast = parseOk('rule TREE { TREE { LINETO } }');
    const tree = firstRule(ast);
    const reference = tree.body.items[0];
    expect(reference).toMatchObject({ kind: 'command', name: 'TREE' });
    if (reference?.kind === 'command') {
      expect(reference.body?.items[0]).toMatchObject({ kind: 'command', name: 'LINETO' });
    }
  });

  it('[LANG-R013] allows a rule reference after a rotation transform', () => {
    const rule = firstRule(parseOk('rule R { rz 90 TREE {} } rule TREE {}'));
    expect(rule.body.items[0]).toMatchObject({ kind: 'transform', key: 'rz', unit: null });
    expect(rule.body.items[1]).toMatchObject({ kind: 'command', name: 'TREE' });
  });

  it('[LANG-R014] rejects rule names that collide with drawables', () => {
    expect(parseFail('rule lineto {}').code).toBe('LANG-E015');
    expect(parseFail('rule LiNeTo {}').code).toBe('LANG-E015');
    expect(parseFail('rule DEBUG {}').code).toBe('LANG-E015');
  });

  it('[LANG-R014] keeps drawables case-insensitive and rule names case-sensitive', () => {
    const ast = parseOk('rule TREE { tree VERTEX } rule tree { VERTEX }');
    const rules = ast.statements.filter((statement) => statement.kind === 'rule');
    expect(rules.map((statement) => (statement.kind === 'rule' ? statement.name : ''))).toEqual([
      'TREE',
      'tree',
    ]);

    const tree = firstRule(ast);
    expect(tree.body.items[0]).toMatchObject({ kind: 'command', name: 'tree' });
    expect(tree.body.items[1]).toMatchObject({ kind: 'command', name: 'VERTEX' });
  });

  it('[LANG-R015] accepts unknown rule references for the evaluator', () => {
    const rule = firstRule(parseOk('rule R { missing }'));
    expect(rule.body.items[0]).toMatchObject({ kind: 'command', name: 'missing' });
  });

  it('[LANG-R013] compiles and evaluates a recursive tree fixture', () => {
    const source = [
      'startshape TREE',
      'selector TREE depth',
      'rule TREE 2 { x 1 TREE }',
      'rule TREE 0 { VERTEX }',
    ].join('\n');
    const parsed = parseOk(source);
    const lowered = lowerProgram(parsed, source);
    if (!lowered.ok) throw new Error(`expected lowering success: ${lowered.diagnostics[0]?.code}`);

    const result = evaluate(lowered.document.scene, {
      seed: 1,
      t: 0,
      rng: createMulberry32(),
    });
    if (!result.ok) throw new Error(`expected evaluation success: ${result.diagnostics[0]?.code}`);
    const vertices = result.stream.commands.filter((entry) => entry.kind === 'vertex');
    expect(vertices).toHaveLength(1);
    expect(vertices[0]).toMatchObject({ kind: 'vertex', frame: { position: [3, 0, 0] } });
  });
});
