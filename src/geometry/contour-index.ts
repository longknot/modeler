// SPEC-1200. Keep this padding in sync with the on-segment coordinate test.
export const CONTOUR_EPSILON = 1e-10;

type Point = readonly [number, number];
type Edge = { readonly a: Point; readonly b: Point };
type Visitor = (i: number, j: number) => void;

interface Axis {
  low: Float64Array;
  high: Float64Array;
  start: Uint16Array;
  end: Uint16Array;
  offsets: Int32Array;
  cost: number;
  references: number;
}

// Edges and band IDs fit in 16 bits under SPEC-0300. Prefix sums can be
// larger (up to 8192 * 2048) before the storage guard is applied.
function get(array: Float64Array | Uint16Array | Int32Array, i: number): number {
  return array[i] as number;
}

function plan(edges: readonly Edge[], d: 0 | 1, count: number): Axis {
  const low = new Float64Array(edges.length);
  const high = new Float64Array(edges.length);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const [i, { a, b }] of edges.entries()) {
    const lo = Math.min(a[d], b[d]) - CONTOUR_EPSILON;
    const hi = Math.max(a[d], b[d]) + CONTOUR_EPSILON;
    low[i] = lo;
    high[i] = hi;
    min = Math.min(min, lo);
    max = Math.max(max, hi);
  }

  const width = (max - min) / count;
  const band = (x: number) =>
    width > 0 && Number.isFinite(width)
      ? Math.min(count - 1, Math.max(0, Math.floor((x - min) / width)))
      : 0;
  const start = new Uint16Array(edges.length);
  const end = new Uint16Array(edges.length);
  const offsets = new Int32Array(count + 1);
  // Two difference events per edge. Count before allocating the ID lists.
  for (let i = 0; i < edges.length; i++) {
    const first = band(get(low, i));
    const last = band(get(high, i));
    start[i] = first;
    end[i] = last;
    offsets[first] = get(offsets, first) + 1;
    offsets[last + 1] = get(offsets, last + 1) - 1;
  }
  let active = 0;
  let cost = 0;
  let references = 0;
  for (let b = 0; b < count; b++) {
    active += get(offsets, b);
    offsets[b] = references;
    references += active;
    cost += (active * (active - 1)) / 2;
  }
  offsets[count] = references;
  return { low, high, start, end, offsets, cost, references };
}

function overlaps(axis: Axis, i: number, j: number) {
  return get(axis.low, i) <= get(axis.high, j) && get(axis.low, j) <= get(axis.high, i);
}

function scan(axis: Axis, other: Axis, visit: Visitor) {
  const { start, end, offsets, references } = axis;
  const ids = new Uint16Array(references);
  const arrivals = offsets.slice(0, -1);
  const continuing = offsets.slice(1);
  // Fill each band from both ends. New edges precede all continuing edges.
  for (let i = 0; i < start.length; i++) {
    const first = get(start, i);
    const front = get(arrivals, first);
    ids[front] = i;
    arrivals[first] = front + 1;
    for (let b = first + 1; b <= get(end, i); b++) {
      const back = get(continuing, b) - 1;
      ids[back] = i;
      continuing[b] = back;
    }
  }
  // Comparing only arrivals with the remaining entries visits a pair
  // exactly in its first common band, including coincident starts.
  for (let b = 0; b < arrivals.length; b++) {
    const limit = get(offsets, b + 1);
    for (let k = get(offsets, b); k < get(arrivals, b); k++) {
      const i = get(ids, k);
      for (let t = k + 1; t < limit; t++) {
        const j = get(ids, t);
        if (overlaps(other, i, j) && overlaps(axis, i, j)) visit(Math.min(i, j), Math.max(i, j));
      }
    }
  }
}

function sweep(axis: Axis, other: Axis, visit: Visitor) {
  const order = new Uint16Array(axis.low.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  order.sort((i, j) => get(axis.low, i) - get(axis.low, j) || i - j);
  const active = new Uint16Array(order.length);
  let size = 0;
  for (const i of order) {
    const lo = get(axis.low, i);
    let next = 0;
    for (let k = 0; k < size; k++) {
      const j = get(active, k);
      if (get(axis.high, j) < lo) continue;
      active[next++] = j;
      if (overlaps(other, i, j)) visit(Math.min(i, j), Math.max(i, j));
    }
    active[next] = i;
    size = next + 1;
  }
}

/** Input has already passed the compound profile point limit. */
export function visitContourPairs(edges: readonly Edge[], visit: Visitor) {
  const n = edges.length;
  if (n < 32) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) visit(i, j);
    return 'direct';
  }
  const count = Math.ceil(n / 4);
  const x = plan(edges, 0, count);
  const y = plan(edges, 1, count);
  const useX = x.cost < y.cost;
  const axis = useX ? x : y;
  const other = useX ? y : x;
  if (axis.references > 8 * n) {
    sweep(axis, other, visit);
    return useX ? 'sweepX' : 'sweepY';
  }
  scan(axis, other, visit);
  return useX ? 'bandsX' : 'bandsY';
}
