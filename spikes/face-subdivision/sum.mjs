import { gcd } from '../../src/geometry/clipping/rational.ts';

// The accumulator a/b is reduced. With g = gcd(b,d), the numerator
// a*(d/g) + c*(b/g) is coprime to b/g. Any cancellation must divide d.
// This avoids a GCD of two enormous running totals on long seam loops.
export function addFraction([a, b], [c, d]) {
  const g = gcd(b, d);
  const u = b / g;
  const n = a * (d / g) + c * u;
  const h = gcd(n, d);
  return [n / h, u * (d / h)];
}
