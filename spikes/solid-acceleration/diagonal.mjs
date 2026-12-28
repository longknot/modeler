import { rounded } from '../../src/geometry/clipping/rational.ts';
import { separated } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';

// Project exact homogeneous points before rounding. Monotone rounding and
// closed intervals allow extra candidates and retain touching endpoints.
export function diagonalBounds() {
  const vertices = new WeakMap();
  const boxes = new WeakMap();
  function project(p) {
    let result = vertices.get(p);
    if (!result) {
      const [x, y, z, w] = p;
      result = [x + y, x - y, x + z, x - z, y + z, y - z].map((v) => rounded(v, w));
      vertices.set(p, result);
    }
    return result;
  }
  return (face) => {
    let box = boxes.get(face);
    if (!box) {
      const [a, b, c] = face.t.map(project);
      box = { bounds: a.map((x, i) => [Math.min(x, b[i], c[i]), Math.max(x, b[i], c[i])]) };
      boxes.set(face, box);
    }
    return box;
  };
}

export function measure(filtered, run) {
  const original = FaceIndex.prototype.query;
  const bounds = diagonalBounds();
  // Only the self-intersection scan passes a triangle index cutoff.
  FaceIndex.prototype.query = filtered
    ? function query(box, before) {
        const ids = original.call(this, box, before);
        if (before === undefined || !ids.length) return ids;
        const test = bounds(box);
        return ids.filter((id) => !separated(test, bounds(this.faces[id])));
      }
    : original;

  try {
    return run();
  } finally {
    FaceIndex.prototype.query = original;
  }
}
