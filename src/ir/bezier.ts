/** The parser, parameter binder and serialized scene reader share this bound. */
export function validBezierSegments(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 256;
}
