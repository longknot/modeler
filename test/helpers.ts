import type { Diagnostic, Directive, ExprNode, Program, Rule } from '../src/language/index.js';
import { evaluateExpression, parse, parseExpression } from '../src/language/index.js';

export function parseOk(source: string): Program {
  const result = parse(source);
  if (!result.ok) throw new Error(`expected parse ok: ${format(result.diagnostics)}`);
  return result.ast;
}

export function parseFail(source: string): Diagnostic {
  const result = parse(source);
  if (result.ok) throw new Error('expected parse failure');
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error('expected a diagnostic');
  return diagnostic;
}

export function exprOk(source: string): ExprNode {
  const result = parseExpression(source);
  if (!result.ok) throw new Error(`expected expression ok: ${format(result.diagnostics)}`);
  return result.ast;
}

export function exprFail(source: string): Diagnostic {
  const result = parseExpression(source);
  if (result.ok) throw new Error('expected expression failure');
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error('expected a diagnostic');
  return diagnostic;
}

export function evaluate(
  source: string,
  env: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 },
): number {
  return evaluateExpression(exprOk(source), env);
}

export function firstRule(ast: Program): Rule {
  const rule = ast.statements.find((statement) => statement.kind === 'rule');
  if (rule === undefined || rule.kind !== 'rule') {
    throw new Error('expected a rule');
  }
  return rule;
}

export function directiveNamed(ast: Program, name: string): Directive {
  const directive = ast.statements.find(
    (statement) => statement.kind === 'directive' && statement.name === name,
  );
  if (directive === undefined || directive.kind !== 'directive') {
    throw new Error(`expected directive ${name}`);
  }
  return directive;
}

function format(diagnostics: readonly Diagnostic[]): string {
  return diagnostics.map((d) => `${d.code}: ${d.message}`).join('; ');
}
