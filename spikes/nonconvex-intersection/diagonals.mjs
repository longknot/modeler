import { cartesian, cycle, dot, normal, point } from '../folded-seam/fold.mjs';

// One planar cell at a time. Only a shared interior edge can be replaced.
// Both replacements must face forward before and after rounding. Failure
// to find a replacement leaves the final Float32 audit in charge.
export function stabilize(vertices, triangles) {
  if (triangles.length < 2) return 0;
  const rounded = new Map();
  function decode(i) {
    if (!rounded.has(i)) rounded.set(i, point(cartesian(vertices[i]).map(Math.fround)));
    return rounded.get(i);
  }
  const exact = (t) => normal(...t.map((i) => vertices[i]));
  const valid = (t, n) => dot(n, exact(t)) > 0n && dot(n, normal(...t.map(decode))) > 0n;
  let flips = 0;
  for (const t of triangles) {
    const n = exact(t);
    if (dot(n, normal(...t.map(decode))) > 0n) continue;
    for (const [a, b] of cycle(t)) {
      const other = triangles.find((u) => u.includes(b) && u[(u.indexOf(b) + 1) % 3] === a);
      if (!other) continue;
      const c = t[(t.indexOf(a) + 2) % 3];
      const d = other[(other.indexOf(b) + 2) % 3];
      const left = [c, a, d];
      const right = [d, b, c];
      if (!valid(left, n) || !valid(right, n)) continue;
      t.splice(0, 3, ...left);
      other.splice(0, 3, ...right);
      flips++;
      break;
    }
  }
  return flips;
}
