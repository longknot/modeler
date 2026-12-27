import type { ProfileOperator } from '../../ir/types.js';
import { clipArrangement } from './arrangement.js';
import type { Pair } from './rational.js';
import { type Region, type Ring, at, membership } from './regions.js';
import { clipSimple } from './simple.js';

export type { Pair, Region, Ring };

function compare(a: Pair, b: Pair) {
  return a[0] - b[0] || a[1] - b[1];
}
function compareRing(a: Ring, b: Ring) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const order = compare(at(a, i), at(b, i));
    if (order) return order;
  }
  return a.length - b.length;
}
function canonical(ring: Ring) {
  let first = 0;
  let previous = at(ring, ring.length - 1);
  for (const [i, p] of ring.entries()) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]))
      throw Error('Nonfinite Boolean coordinate');
    if (!compare(previous, p)) throw Error('Boolean boundary collapses at binary64 output');
    if (compare(p, at(ring, first)) < 0) first = i;
    previous = p;
  }
  return ring.slice(first).concat(ring.slice(0, first));
}

// SPEC-1190. Operands are classified regions with fill on the left.
// Every ring is implicitly closed, including the output of a nested call.
export function clipRegions(op: ProfileOperator, inputs: Region[]): Region {
  if (inputs.length < 2) throw Error('Expected two or more profiles');
  let count = 0;
  let left = Number.NEGATIVE_INFINITY;
  let right = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  for (const region of inputs) {
    let x0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const poly of region)
      for (const ring of poly) {
        count += ring.length;
        if (op === 'intersect')
          for (const [x, y] of ring) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
      }
    if (op === 'intersect') {
      left = Math.max(left, x0);
      right = Math.min(right, x1);
      bottom = Math.max(bottom, y0);
      top = Math.min(top, y1);
      if (left >= right || bottom >= top) return [];
    }
  }
  const inside = membership(op, inputs.length);
  const simple = count <= 8192 ? clipSimple(inputs, inside) : null;
  const polygons = simple ?? clipArrangement(inputs, inside);
  return polygons
    .map((poly) => {
      const [shell, ...holes] = poly.map(canonical);
      if (!shell) throw Error('Missing exterior');
      return [shell, ...holes.sort(compareRing)];
    })
    .sort((a, b) => compareRing(at(a, 0), at(b, 0)));
}
