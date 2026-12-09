import type { EvalDiagnostic } from './types.js';

export class EvalFailure extends Error {
  readonly diagnostic: EvalDiagnostic;

  constructor(diagnostic: EvalDiagnostic) {
    super(diagnostic.message);
    this.name = 'EvalFailure';
    this.diagnostic = diagnostic;
  }
}

export function fail(code: string, message: string, rule?: string): never {
  throw new EvalFailure(rule === undefined ? { code, message } : { code, message, rule });
}
