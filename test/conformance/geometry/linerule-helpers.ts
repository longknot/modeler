import { createMulberry32 } from '../../../src/api/rng.js';
import type { EvalResult } from '../../../src/evaluator/index.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

export function evaluateSource(source: string, t = 0): EvalResult {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.diagnostics[0]?.code}`);
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error(`lowering failed: ${lowered.diagnostics[0]?.code}`);
  return evaluate(lowered.document.scene, { seed: 0, t, rng: createMulberry32() });
}

export function stream(source: string, t = 0) {
  const result = evaluateSource(source, t);
  if (!result.ok) throw new Error(`evaluation failed: ${result.diagnostics[0]?.code}`);
  return result.stream;
}

export function geometry(source: string, t = 0): GeometryBuffers {
  const built = buildGeometry(stream(source, t));
  if (!built.ok) throw new Error(`geometry failed: ${built.diagnostics[0]?.code}`);
  return built.buffers;
}

export function geometryError(source: string): string | undefined {
  const result = evaluateSource(source);
  if (!result.ok) return result.diagnostics[0]?.code;
  const built = buildGeometry(result.stream);
  return built.ok ? undefined : built.diagnostics[0]?.code;
}
