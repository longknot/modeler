import type { LowerDiagnostic, LowerOptions, LowerResult } from '../../../src/language/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { parseOk } from '../../helpers.js';

export function lowerOk(source: string, options: LowerOptions = {}) {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error(`parse failed: ${parsed.diagnostics[0]?.code}`);
  const result = lowerProgram(parsed.ast, source, options);
  if (!result.ok) {
    throw new Error(`lowering failed: ${result.diagnostics.map((d) => d.code).join(', ')}`);
  }
  return result;
}

export function lowerFail(source: string, options: LowerOptions = {}): LowerDiagnostic {
  const parsed = parse(source);
  if (!parsed.ok) {
    const diagnostic = parsed.diagnostics[0];
    if (diagnostic === undefined) throw new Error('expected a parse diagnostic');
    return { code: diagnostic.code, message: diagnostic.message, span: diagnostic.span };
  }
  const result: LowerResult = lowerProgram(parsed.ast, source, options);
  if (result.ok) throw new Error('expected lowering failure');
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error('expected a lowering diagnostic');
  return diagnostic;
}

export { parseOk };
