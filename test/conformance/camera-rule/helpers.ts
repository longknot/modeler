import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { EvalResult } from '../../../src/evaluator/index.js';
import type { SceneDef } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

export function lowerSource(source: string): SceneDef {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.diagnostics[0]?.code}`);
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error(`lowering failed: ${lowered.diagnostics[0]?.code}`);
  return lowered.document.scene;
}

export function evaluateSource(source: string, t = 0): EvalResult {
  return evaluate(lowerSource(source), { seed: 0, t, rng: createMulberry32() });
}

export function streamOk(source: string, t = 0) {
  const result = evaluateSource(source, t);
  if (!result.ok) throw new Error(`evaluation failed: ${result.diagnostics[0]?.code}`);
  return result.stream;
}

export function errorCode(source: string, t = 0): string | undefined {
  const result = evaluateSource(source, t);
  if (result.ok) throw new Error('expected evaluation failure');
  return result.diagnostics[0]?.code;
}
