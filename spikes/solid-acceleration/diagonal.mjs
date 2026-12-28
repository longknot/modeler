import { FaceIndex } from '../../src/geometry/solids/spatial.ts';

// The spike changes only the in-process triangle-pair filter. The library
// always uses both stages. A cutoff identifies a boundary self-check.
export function measure(mode, run) {
  const { pairs, query } = FaceIndex.prototype;
  if (mode === 'boxes') FaceIndex.prototype.pairs = query;
  else if (mode === 'boundary') {
    FaceIndex.prototype.pairs = function (face, before) {
      return before === undefined ? this.query(face) : pairs.call(this, face, before);
    };
  } else if (mode !== 'both') throw Error('Unknown refinement mode');
  try {
    return run();
  } finally {
    FaceIndex.prototype.pairs = pairs;
  }
}
