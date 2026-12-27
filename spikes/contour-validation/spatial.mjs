// The index only proposes pairs. The engine owns every intersection decision.
export const methods = ['all', 'sweepX', 'sweepY', 'bandsY', 'bandsX', 'auto'];
export const defaultCount = (n) => Math.max(1, Math.ceil(n / 4));
export const edgesOf = (rings) =>
  rings.flatMap((path) => path.map((a, i) => ({ a, b: path[(i + 1) % path.length] })));
const EPS = 1e-10;
const pairs = (n) => (n * (n - 1)) / 2;

export function bounds(edges, d) {
  const lo = new Float64Array(edges.length);
  const hi = new Float64Array(edges.length);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < edges.length; i++) {
    const { a, b } = edges[i];
    lo[i] = Math.min(a[d], b[d]) - EPS;
    hi[i] = Math.max(a[d], b[d]) + EPS;
    min = Math.min(min, lo[i]);
    max = Math.max(max, hi[i]);
  }
  return { lo, hi, min, max };
}

// APC-style difference array. Each edge contributes two events regardless
// of its length. Clamping also assigns the last endpoint to the final band.
export function plan({ lo, hi, min, max }, count) {
  const first = new Uint16Array(lo.length);
  const last = new Uint16Array(lo.length);
  const delta = new Int32Array(count + 1);
  const step = (max - min) / count;
  const band = (x) =>
    step > 0 && Number.isFinite(step) ? Math.min(count - 1, Math.floor((x - min) / step)) : 0;
  for (let i = 0; i < lo.length; i++) {
    first[i] = band(lo[i]);
    last[i] = band(hi[i]);
    delta[first[i]]++;
    delta[last[i] + 1]--;
  }
  let cost = 0;
  let refs = 0;
  let active = 0;
  for (let b = 0; b < count; b++) {
    active += delta[b];
    cost += pairs(active);
    delta[b] = refs;
    refs += active;
  }
  delta[count] = refs;
  return { cost, refs, offsets: delta, first, last };
}

function sweep(primary, secondary, visit) {
  const { lo, hi } = primary;
  const order = new Uint16Array(lo.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  order.sort((i, j) => lo[i] - lo[j] || i - j);
  const active = new Uint16Array(lo.length);
  let size = 0;
  let probes = 0;
  for (const i of order) {
    let keep = 0;
    for (let k = 0; k < size; k++) {
      const j = active[k];
      if (hi[j] < lo[i]) continue;
      active[keep++] = j;
      if (secondary.lo[i] <= secondary.hi[j] && secondary.lo[j] <= secondary.hi[i])
        visit(Math.min(i, j), Math.max(i, j));
    }
    probes += keep;
    active[keep] = i;
    size = keep + 1;
  }
  return probes;
}

function scan(index, primary, secondary, visit) {
  const { first, last, offsets, refs } = index;
  const ids = new Uint16Array(refs);
  const middle = offsets.slice();
  const tail = offsets.slice(1);
  // New arrivals at the front, continuing edges at the back. A pair
  // belongs to the first band they share, even for long coincident edges.
  for (let i = 0; i < first.length; i++) {
    ids[middle[first[i]]++] = i;
    for (let b = first[i] + 1; b <= last[i]; b++) ids[--tail[b]] = i;
  }
  let probes = 0;
  for (let b = 0; b < tail.length; b++) {
    const end = offsets[b + 1];
    for (let k = offsets[b]; k < middle[b]; k++) {
      const i = ids[k];
      probes += end - k - 1;
      for (let t = k + 1; t < end; t++) {
        const j = ids[t];
        if (
          secondary.lo[i] <= secondary.hi[j] &&
          secondary.lo[j] <= secondary.hi[i] &&
          primary.lo[i] <= primary.hi[j] &&
          primary.lo[j] <= primary.hi[i]
        )
          visit(Math.min(i, j), Math.max(i, j));
      }
    }
  }
  return probes;
}

export function enumerate(method, edges, visit, count = defaultCount(edges.length)) {
  const n = edges.length;
  if (n > 8192 || !Number.isInteger(count) || count < 1 || count > 8192)
    throw Error('Spike input out of range');
  const x = bounds(edges, 0);
  const y = bounds(edges, 1);
  const auto = method === 'auto';
  const sx = auto || method === 'bandsX' ? plan(x, count) : null;
  const sy = auto || method === 'bandsY' ? plan(y, count) : null;
  const alongX = auto ? sx.cost < sy.cost : method.endsWith('X');
  const primary = alongX ? x : y;
  const secondary = alongX ? y : x;
  const index = alongX ? sx : sy;
  // Bound stored references even on diagonal slats spanning most bands.
  const fallback = !!index && index.refs > 8 * n;
  const probes =
    index && !fallback ? scan(index, primary, secondary, visit) : sweep(primary, secondary, visit);
  return {
    axis: alongX ? 'X' : 'Y',
    probes,
    fallback,
    refs: index?.refs ?? 0,
    cost: index?.cost ?? 0,
  };
}

export function inspect(method, edges, count) {
  const total = pairs(edges.length);
  if (method === 'all') return { axis: '', probes: total, tests: total, refs: 0, fallback: false };
  let tests = 0;
  const stats = enumerate(
    method,
    edges,
    () => {
      tests++;
    },
    count,
  );
  return { ...stats, tests };
}
