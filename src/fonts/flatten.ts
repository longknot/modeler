export type Point = readonly [number, number];
export function flattenPath(
  cmds: readonly string[],
  crds: readonly number[],
  units: number,
  pen: number,
  tolerance: number,
): Point[][] {
  const contours: Point[][] = [];
  let ring: Point[] = [];
  let current: Point = [0, 0];
  let n = 0;
  let count = 0;
  const read = (): Point => {
    const x = crds[n++];
    const y = crds[n++];
    if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y))
      throw Error('Invalid font coordinates');
    return [x / units + pen, y / units];
  };
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
  const add = (p: Point) => {
    if (++count > 8192) throw Error('Glyph point limit8192');
    const last = ring.at(-1);
    if (!last || !same(last, p)) ring.push(p);
  };
  const close = () => {
    const first = ring[0];
    const last = ring.at(-1);
    if (first && last && ring.length > 1 && same(first, last)) ring.pop();
    if (ring.length >= 3) contours.push(ring);
    ring = [];
  };
  const curve = (points: Point[], depth = 0): void => {
    const a = points[0];
    const b = points.at(-1);
    if (!a || !b) throw Error('Invalid curve');
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const den = dx * dx + dy * dy;
    if (
      points.slice(1, -1).every((p) => {
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (den || 1)));
        return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= tolerance;
      })
    ) {
      add(b);
      return;
    }
    if (depth >= 12) throw Error('Curve subdivision limit12');
    const left: Point[] = [a];
    const right: Point[] = [b];
    let level = points;
    while (level.length > 1) {
      level = level.slice(1).map((p, i): Point => {
        const q = level[i];
        if (!q) throw Error('Curve');
        return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      });
      const first = level[0];
      const last = level.at(-1);
      if (!first || !last) throw Error('Curve');
      left.push(first);
      right.push(last);
    }
    curve(left, depth + 1);
    curve(right.reverse(), depth + 1);
  };
  for (const cmd of cmds) {
    switch (cmd) {
      case 'M':
        close();
        current = read();
        add(current);
        break;
      case 'L':
        current = read();
        add(current);
        break;
      case 'Q': {
        const control = read();
        const end = read();
        curve([current, control, end]);
        current = end;
        break;
      }
      case 'C': {
        const a = read();
        const b = read();
        const end = read();
        curve([current, a, b, end]);
        current = end;
        break;
      }
      case 'Z':
        close();
        break;
      default:
        throw Error('Unsupported font outline command');
    }
  }
  close();
  return contours;
}
