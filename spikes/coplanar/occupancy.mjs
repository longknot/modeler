// Bit 0 means A is filled, bit 1 means B is filled. A source face
// points outwards, so its own material occupies the minus side.
export function sides(input, other) {
  const own = 1 << input;
  const opposite = 3 ^ own;
  if (other === 'same') return [3, 0];
  if (other === 'opposite') return [own, opposite];
  if (typeof other !== 'boolean') throw Error('unclassified fragment');
  return other ? [3, opposite] : [own, 0];
}

function filled(op, mask) {
  const a = mask & 1;
  const b = mask >> 1;
  switch (op) {
    case 'intersect':
      return a & b;
    case 'union':
      return a | b;
    case 'difference':
      return a & (1 - b);
    case 'xor':
      return a ^ b;
    default:
      throw Error('unknown solid operation');
  }
}

// A change from material to void retains the source normal.
export const selectSide = (op, [minus, plus]) => filled(op, minus) - filled(op, plus);
