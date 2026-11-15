import type { IrExpression } from '../ir/index.js';
import type { IsoDiagnostic } from './types.js';

const VARIABLES: ReadonlySet<string> = new Set(['x', 'y', 'z']);

const FUNCTION_ARITY: Readonly<Record<string, number>> = {
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  atan2: 2,
  exp: 1,
  log: 1,
  sqrt: 1,
  abs: 1,
  pow: 2,
  min: 2,
  max: 2,
  floor: 1,
  ceil: 1,
};

const BINARY_OPERATORS: ReadonlySet<string> = new Set(['+', '-', '*', '/', '%', '^']);

interface StructureTask {
  readonly node: unknown;
  readonly exit: boolean;
}

export function validateExpression(expression: unknown): IsoDiagnostic | null {
  return validateExpressionStructure(expression) ?? validateExpressionIdentifiers(expression);
}

/**
 * Structural validation only (`ISO-E001`). Nodes may be shared (DAGs are
 * structurally valid); a node that is its own ancestor is rejected to make the
 * traversal total.
 */
export function validateExpressionStructure(expression: unknown): IsoDiagnostic | null {
  const path = new WeakSet<object>();
  const stack: StructureTask[] = [{ node: expression, exit: false }];
  while (stack.length > 0) {
    const task = stack.pop();
    if (task === undefined) break;
    const node = task.node;
    if (task.exit) {
      path.delete(node as object);
      continue;
    }
    if (typeof node !== 'object' || node === null || Array.isArray(node)) {
      return diagnostic('ISO-E001', 'Malformed expression AST');
    }
    if (path.has(node)) {
      return diagnostic('ISO-E001', 'Malformed expression AST');
    }
    const record = node as Record<string, unknown>;
    let children: readonly unknown[];
    switch (record.kind) {
      case 'number':
        if (typeof record.value !== 'number' || !Number.isFinite(record.value)) {
          return diagnostic('ISO-E001', 'Malformed number literal in expression');
        }
        children = [];
        break;
      case 'variable':
        if (typeof record.name !== 'string') {
          return diagnostic('ISO-E001', 'Malformed variable in expression');
        }
        children = [];
        break;
      case 'unary':
        if (record.operator !== '+' && record.operator !== '-') {
          return diagnostic('ISO-E001', 'Malformed unary operator');
        }
        children = [record.operand];
        break;
      case 'binary':
        if (typeof record.operator !== 'string' || !BINARY_OPERATORS.has(record.operator)) {
          return diagnostic('ISO-E001', 'Malformed binary operator');
        }
        children = [record.left, record.right];
        break;
      case 'call': {
        if (typeof record.name !== 'string') {
          return diagnostic('ISO-E001', 'Malformed function call');
        }
        if (!Array.isArray(record.args)) {
          return diagnostic('ISO-E001', 'Malformed function call arguments');
        }
        const arity = Object.hasOwn(FUNCTION_ARITY, record.name)
          ? FUNCTION_ARITY[record.name]
          : undefined;
        if (arity !== undefined && record.args.length !== arity) {
          return diagnostic('ISO-E001', `Function "${record.name}" expects ${arity} argument(s)`);
        }
        children = record.args;
        break;
      }
      default:
        return diagnostic('ISO-E001', 'Malformed expression node');
    }
    path.add(node);
    stack.push({ node, exit: true });
    for (let index = children.length - 1; index >= 0; index--) {
      stack.push({ node: children[index], exit: false });
    }
  }
  return null;
}

/**
 * Identifier validation only (`ISO-E002`), in pre-order left-to-right order.
 * Callers must run {@link validateExpressionStructure} first.
 */
export function validateExpressionIdentifiers(expression: unknown): IsoDiagnostic | null {
  const stack: unknown[] = [expression];
  while (stack.length > 0) {
    const node = stack.pop();
    const record = node as Record<string, unknown>;
    switch (record.kind) {
      case 'variable':
        if (!VARIABLES.has(record.name as string)) {
          return diagnostic('ISO-E002', `Unknown identifier "${record.name as string}"`);
        }
        break;
      case 'unary':
        stack.push(record.operand);
        break;
      case 'binary':
        stack.push(record.right, record.left);
        break;
      case 'call': {
        if (!Object.hasOwn(FUNCTION_ARITY, record.name as string)) {
          return diagnostic('ISO-E002', `Unknown function "${record.name as string}"`);
        }
        const args = record.args as readonly unknown[];
        for (let index = args.length - 1; index >= 0; index--) {
          stack.push(args[index]);
        }
        break;
      }
      default:
        break;
    }
  }
  return null;
}

export function evaluateExpression(
  expression: IrExpression,
  x: number,
  y: number,
  z: number,
): number {
  const tasks: Array<{ node: IrExpression; reduce: boolean }> = [
    { node: expression, reduce: false },
  ];
  const values: number[] = [];
  while (tasks.length > 0) {
    const task = tasks.pop();
    if (task === undefined) break;
    const node = task.node;
    if (!task.reduce) {
      switch (node.kind) {
        case 'number':
          values.push(node.value);
          break;
        case 'variable':
          values.push(node.name === 'x' ? x : node.name === 'y' ? y : z);
          break;
        case 'unary':
          tasks.push({ node, reduce: true }, { node: node.operand, reduce: false });
          break;
        case 'binary':
          tasks.push(
            { node, reduce: true },
            { node: node.right, reduce: false },
            { node: node.left, reduce: false },
          );
          break;
        case 'call':
          tasks.push({ node, reduce: true });
          for (let index = node.args.length - 1; index >= 0; index--) {
            tasks.push({ node: node.args[index] as IrExpression, reduce: false });
          }
          break;
        default:
          values.push(Number.NaN);
      }
      continue;
    }
    switch (node.kind) {
      case 'unary': {
        const operand = values.pop() ?? Number.NaN;
        values.push(node.operator === '-' ? -operand : operand);
        break;
      }
      case 'binary': {
        const right = values.pop() ?? Number.NaN;
        const left = values.pop() ?? Number.NaN;
        values.push(applyBinary(node.operator, left, right));
        break;
      }
      case 'call': {
        const args: number[] = [];
        for (let index = 0; index < node.args.length; index++) {
          args.unshift(values.pop() ?? Number.NaN);
        }
        values.push(applyFunction(node.name, args));
        break;
      }
      default:
        break;
    }
  }
  return values[0] ?? Number.NaN;
}

function applyBinary(operator: string, left: number, right: number): number {
  switch (operator) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return left / right;
    case '%':
      return left % right;
    case '^':
      return left ** right;
    default:
      return Number.NaN;
  }
}

function applyFunction(name: string, args: readonly number[]): number {
  const a = args[0] ?? Number.NaN;
  const b = args[1] ?? Number.NaN;
  switch (name) {
    case 'sin':
      return Math.sin(a);
    case 'cos':
      return Math.cos(a);
    case 'tan':
      return Math.tan(a);
    case 'asin':
      return Math.asin(a);
    case 'acos':
      return Math.acos(a);
    case 'atan':
      return Math.atan(a);
    case 'atan2':
      return Math.atan2(a, b);
    case 'exp':
      return Math.exp(a);
    case 'log':
      return Math.log(a);
    case 'sqrt':
      return Math.sqrt(a);
    case 'abs':
      return Math.abs(a);
    case 'pow':
      return a ** b;
    case 'min':
      return Math.min(a, b);
    case 'max':
      return Math.max(a, b);
    case 'floor':
      return Math.floor(a);
    case 'ceil':
      return Math.ceil(a);
    default:
      return Number.NaN;
  }
}

function diagnostic(code: string, message: string): IsoDiagnostic {
  return { code, message };
}
