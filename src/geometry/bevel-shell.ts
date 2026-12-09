import { frontItem } from './offset-front.js';
/** Conservative admission for an event bevel after final Float32 conversion.
 * Every geometric edge must have exactly two opposite directed incidences.
 * This catches skinny strips/cap edges that quantize inconsistently near events.
 */
export function validateBevelShell(positions: readonly number[], start: number): void {
  const vertices = new Map<string, number>();
  const edges = new Map<string, { count: number; balance: number }>();
  const vertex = (i: number): readonly [number, number, number] => [
    Math.fround(frontItem(positions, i)),
    Math.fround(frontItem(positions, i + 1)),
    Math.fround(frontItem(positions, i + 2)),
  ];
  const id = (p: readonly number[]): number => {
    const key = p.join(',');
    const known = vertices.get(key);
    if (known !== undefined) return known;
    const next = vertices.size;
    vertices.set(key, next);
    return next;
  };
  if ((positions.length - start) % 12 !== 0) throw Error('Incomplete bevel shell');
  for (let i = start; i < positions.length; i += 12) {
    const a = vertex(i);
    const b = vertex(i + 4);
    const c = vertex(i + 8);
    const ab = b.map((v, j) => v - frontItem(a, j));
    const ac = c.map((v, j) => v - frontItem(a, j));
    if (
      Math.hypot(
        frontItem(ab, 1) * frontItem(ac, 2) - frontItem(ab, 2) * frontItem(ac, 1),
        frontItem(ab, 2) * frontItem(ac, 0) - frontItem(ab, 0) * frontItem(ac, 2),
        frontItem(ab, 0) * frontItem(ac, 1) - frontItem(ab, 1) * frontItem(ac, 0),
      ) === 0
    )
      throw Error('Degenerate quantized bevel face');
    const ids = [id(a), id(b), id(c)];
    for (let j = 0; j < 3; j++) {
      const u = frontItem(ids, j);
      const v = frontItem(ids, (j + 1) % 3);
      const key = u < v ? `${u}:${v}` : `${v}:${u}`;
      const edge = edges.get(key) ?? { count: 0, balance: 0 };
      edge.count++;
      edge.balance += u < v ? 1 : -1;
      edges.set(key, edge);
    }
  }
  if (!edges.size || [...edges.values()].some((e) => e.count !== 2 || e.balance !== 0))
    throw Error('Ambiguous quantized bevel shell');
}
