import type { FontResources } from '../fonts/types.js';
import type { CommandStream } from '../ir/index.js';

export interface Rng {
  reset(seed: number): void;
  next(): number;
}

export interface EvalLimits {
  readonly depth: number;
  readonly stack: number;
}

export interface EvalOptions {
  readonly fonts?: FontResources;
  readonly params?: Readonly<Record<string, number | boolean | string>>;
  readonly seed: number;
  readonly t: number;
  readonly rng: Rng;
  readonly limits?: Partial<EvalLimits>;
}

export interface EvalDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly rule?: string;
}

export type EvalResult =
  | { readonly ok: true; readonly stream: CommandStream; readonly diagnostics: readonly [] }
  | {
      readonly ok: false;
      readonly stream: null;
      readonly diagnostics: readonly EvalDiagnostic[];
    };

export const DEFAULT_LIMITS: EvalLimits = {
  depth: 10000,
  stack: 1000000,
};
