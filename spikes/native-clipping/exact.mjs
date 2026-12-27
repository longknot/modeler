// Homogeneous points (x/w, y/w) measured in units of 2^exponent.
// Input doubles are dyadic, so a common integer grid represents them exactly.
const bits = new DataView(new ArrayBuffer(8));
function parts(v) {
  if (!Number.isFinite(v)) throw Error('Nonfinite coordinate');
  if (Number.isSafeInteger(v)) return [BigInt(v), 0];
  bits.setFloat64(0, Math.abs(v));
  const exponent = bits.getUint32(0) >>> 20;
  const mantissa = (bits.getBigUint64(0) & ((1n << 52n) - 1n)) + (exponent ? 1n << 52n : 0n);
  return [v < 0 ? -mantissa : mantissa, Math.max(1, exponent) - 1075];
}
const abs = (x) => (x < 0n ? -x : x);
export const sign = (x) => (x < 0n ? -1 : x > 0n ? 1 : 0);
export const cross = (x, y, u, v) => x * v - y * u;
export const cmp = (a, b) => sign(a.x * b.w - b.x * a.w) || sign(a.y * b.w - b.y * a.w);
export function orient(a, b, c) {
  return cross(
    b.x * a.w - a.x * b.w,
    b.y * a.w - a.y * b.w,
    c.x * a.w - a.x * c.w,
    c.y * a.w - a.y * c.w,
  );
}
export function mid(a, b) {
  return { x: a.x * b.w + b.x * a.w, y: a.y * b.w + b.y * a.w, w: 2n * a.w * b.w };
}
function gcd(a, b) {
  let x = abs(a);
  let y = abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}

// Round only at the API boundary, with ties to an even significand.
function rounded(value, w, exp) {
  if (value === 0n) return 0;
  let n = abs(value);
  let d = w;
  let power = n.toString(2).length - d.toString(2).length;
  if (n << BigInt(Math.max(-power, 0)) < d << BigInt(Math.max(power, 0))) power--;
  const unit = Math.max(power - 52, -1074 - exp);
  if (unit < 0) n <<= BigInt(-unit);
  else d <<= BigInt(unit);
  let q = n / d;
  const twice = 2n * (n % d);
  if (twice > d || (twice === d && q % 2n)) q++;
  return sign(value) * Number(q) * 2 ** (unit + exp);
}

export function coordinates(inputs) {
  let exp = 0;
  const values = new Map();
  for (const polygons of inputs)
    for (const poly of polygons)
      for (const ring of poly)
        for (const p of ring)
          for (const v of p) {
            if (values.has(v)) continue;
            const pair = parts(v);
            exp = Math.min(exp, pair[1]);
            values.set(v, pair);
          }
  for (const [v, [n, e]] of values) values.set(v, n << BigInt(e - exp));
  const nodes = new Map();
  function node(a, b, d = 1n, p = null) {
    let x = a;
    let y = b;
    let w = d;
    if (w !== 1n) {
      const g = gcd(gcd(x, y), w);
      x /= g;
      y /= g;
      w /= g;
    }
    const key = `${x},${y},${w}`;
    let v = nodes.get(key);
    if (!v) {
      v = { x, y, w, p, id: nodes.size, out: [] };
      nodes.set(key, v);
    }
    return v;
  }
  function input([x, y]) {
    return node(values.get(x), values.get(y), 1n, [x || 0, y || 0]);
  }
  function output(v) {
    if (!v.p) v.p = [rounded(v.x, v.w, exp), rounded(v.y, v.w, exp)];
    return v.p;
  }
  return { node, input, output, nodes };
}

export function split(e, f, node, add) {
  const x = f.a0.x - e.a0.x;
  const y = f.a0.y - e.a0.y;
  let den = cross(e.dx, e.dy, f.dx, f.dy);
  if (den === 0n) {
    if (cross(x, y, e.dx, e.dy) !== 0n) return;
    const insert = (edge, p) => {
      if (cmp(edge.a0, p) * cmp(edge.b0, p) < 0) add(edge, p);
    };
    insert(e, f.a0);
    insert(e, f.b0);
    insert(f, e.a0);
    insert(f, e.b0);
    return;
  }
  let t = cross(x, y, f.dx, f.dy);
  let u = cross(x, y, e.dx, e.dy);
  if (den < 0n) {
    den = -den;
    t = -t;
    u = -u;
  }
  if (t < 0n || t > den || u < 0n || u > den) return;
  // A shared endpoint already has a unique ID. Insert a T joint only
  // on the edge it actually subdivides.
  const p =
    t === 0n
      ? e.a0
      : t === den
        ? e.b0
        : u === 0n
          ? f.a0
          : u === den
            ? f.b0
            : node(e.a0.x * den + t * e.dx, e.a0.y * den + t * e.dy, den);
  if (t && t !== den) add(e, p);
  if (u && u !== den) add(f, p);
}
