/** Shared by the parser, parameter binder and SceneDef v1 validator. */
export function validIntervals(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
