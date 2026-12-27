import { rounded, sign } from '../clipping/rational.js';
import type { Triangle, Tuple } from '../convex.js';
import {
  type Fraction,
  type FractionInputs,
  add,
  at,
  corners,
  cross,
  dot,
  offset,
} from './exact.js';

// Pair neighbours so that only the last few GCDs see large partial sums.
// A closed shell has multiple faces. A singleton shell total is already reduced.
function balanced(count: number, leaves: FractionInputs, term: (i: number) => Fraction): Fraction {
  function sum(start: number, end: number): Fraction {
    if (end === start + 1) return term(start);
    const mid = (start + end) >>> 1;
    // Only subtrees containing an addition are guaranteed to reduce
    // raw terms. With three leaves the left child is still a single term.
    const inputs = mid - start >= 2 && end - mid >= 2 ? 'reduced' : leaves;
    return add(sum(start, mid), sum(mid, end), inputs);
  }
  return count ? sum(0, count) : [0n, 1n];
}

export class Volume {
  private sum = 0;
  private correction = 0;
  private error = 0;
  private cached?: Fraction;

  private constructor(private readonly evaluate: () => Fraction) {}

  get exact(): Fraction {
    this.cached ??= this.evaluate();
    return this.cached;
  }

  get sign() {
    const value = this.sum + this.correction;
    return Number.isFinite(value) && Math.abs(value) > this.bound
      ? Math.sign(value)
      : sign(this.exact[0]);
  }

  private get bound() {
    // Neumaier's larger-first subtraction recovers the exact addition
    // residual (FastTwoSum). Charge for rounding the input, accumulating
    // residuals and the final addition. EPS * |rounded| + MIN bounds one
    // rounding including subnormals. Factor 4 covers downward rounding
    // of the positive error sum over at most 4096 terms at each level.
    return (
      4 * (this.error + Number.EPSILON * Math.abs(this.sum + this.correction) + Number.MIN_VALUE)
    );
  }

  private append(value: number, error = 0) {
    const s = this.sum;
    const t = s + value;
    this.correction += Math.abs(s) >= Math.abs(value) ? s - t + value : value - t + s;
    this.sum = t;
    this.error +=
      error + Number.EPSILON * (Math.abs(value) + Math.abs(this.correction)) + 2 * Number.MIN_VALUE;
  }

  static shell(vertices: Tuple[], faces: Triangle[]) {
    const origin = at(vertices, at(faces, 0)[0]);
    const weight = 6n * origin[3] ** 3n;
    function term(i: number): Fraction {
      const [a, b, c] = corners(vertices, at(faces, i));
      // Translate before rounding. Only the exact determinant ratio is
      // rounded, so coordinate cancellation needs no separate error model.
      return [
        dot(offset(a, origin), cross(offset(b, origin), offset(c, origin))),
        weight * a[3] * b[3] * c[3],
      ];
    }
    const result = new Volume(() => balanced(faces.length, 'raw', term));
    for (const i of faces.keys()) {
      const [n, d] = term(i);
      result.append(rounded(n, d));
    }
    return result;
  }

  static total(shells: Volume[]) {
    if (shells.length === 1) return at(shells, 0);
    const total = new Volume(() => balanced(shells.length, 'reduced', (i) => at(shells, i).exact));
    for (const shell of shells) total.append(shell.sum + shell.correction, shell.bound);
    return total;
  }

  reverse() {
    const reversed = new Volume(() => {
      const [n, d] = this.exact;
      return [-n, d];
    });
    reversed.append(-(this.sum + this.correction), this.bound);
    return reversed;
  }
}
